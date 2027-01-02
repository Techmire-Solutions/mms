import { randomUUID } from "node:crypto";
import type { Contact, User } from "@mms/contracts";
import { withTenant, withTenantRead } from "@mms/db/context";
import { admissionsRepository as repo } from "../repository/admissionsRepositoryAdapter.js";
import type { ApplicationJoinedRow } from "../repository/admissionsRepository.js";
import { runWithTenant } from "@mms/be-core/http";
import { todayInTimeZone } from "@mms/be-core/http";
import { upsertContact } from "../deps.js";
import { matchApplicationFamily } from "./admissionsFamilyMatch.js";
import { createGuardianContact, guardianRelationships } from "./admissionsGuardianLink.js";
import { createStudent } from "../deps.js";
import { recordModernAuditEvent } from "@mms/be-core/audit";
import { ConflictError } from "@mms/be-core/http/errors";
import { canTransitionApplication } from "@mms/contracts";
import { bulkEnrollStudentsIntoClass } from "./enrollmentBulkEnroll.js";

export interface ApproveOptions {
  /** Reviewer; null for auto-approval of links that skip review. */
  actorUserId: string | null;
  user?: User;
  sectionId?: string | null;
  existingStudentId?: string | null;
}

export interface ApproveOutcome {
  updated: number;
  failures: Array<{ id: string; message: string }>;
}

/**
 * Creates the applicant's contact and student (Contacts own the person identity), plus the
 * guardian contact the application names. The guardian is linked both as a relationship on the
 * student's contact and through `students.guardian_contact_id`; a guardian that could not be
 * given a contact falls back to the `guardian_name` text column, so the name is never dropped.
 * The phone and email on the form are the guardian's. A value that is already saved stays with its
 * owner (they are unique per workspace) and is only noted on the applicant.
 */
async function createStudentFromApplication(
  app: ApplicationJoinedRow,
  today: string,
  user: User | undefined,
): Promise<string> {
  const [firstName, ...rest] = app.fullName.trim().split(/\s+/);
  const family = await matchApplicationFamily(app);
  const guardianContactId =
    family.guardianContactId ?? (await createGuardianContact(app.guardianName, user, family));
  const notes = [
    ...(app.previousMadrasa ? [`Previous madrasa: ${app.previousMadrasa}`] : []),
    ...family.notes,
  ];
  const contact: Contact = {
    id: randomUUID(),
    name: app.fullName.trim(),
    firstName: firstName ?? app.fullName,
    lastName: rest.join(" ") || undefined,
    gender: app.gender,
    dob: app.dateOfBirth,
    // Without a guardian contact to hold them, the phone and email stay on the student.
    phone: guardianContactId ? undefined : family.phone,
    email: guardianContactId ? undefined : family.email,
    address: app.address ?? undefined,
    notes: notes.join("\n") || undefined,
    relationshipContacts: guardianRelationships(guardianContactId, app.guardianName),
  };
  // The public form cannot ask for every field a workspace requires on contacts; the reviewer's
  // approval stands and Contacts lists the missing values as an incomplete profile.
  const saved = await upsertContact(contact, {
    ...(user ? { user } : {}),
    allowMissingRequired: true,
  });
  const created = await createStudent(
    {
      contactId: String(saved.contact.id),
      status: "active",
      enrollmentDate: today,
      registeredDate: today,
      guardianContactId,
      guardianName: guardianContactId ? null : app.guardianName.trim() || null,
    },
    user ? { user } : {},
  );
  return String(created.record.id);
}

/**
 * Approval = student (existing match or new contact + student) + enrollment through the regular
 * enrollment use case (fees, section placement, session membership), then the application is
 * marked approved. Each application is processed independently; failures are reported, not thrown.
 */
export async function approveApplications(
  subdomain: string,
  ids: string[],
  options: ApproveOptions,
): Promise<ApproveOutcome> {
  const outcome: ApproveOutcome = { updated: 0, failures: [] };
  const today = todayInTimeZone(await repo.findWorkspaceTimezone(subdomain));
  const apps = await withTenantRead(subdomain, (tx) =>
    repo.findApplicationsByIdsTx(tx, subdomain, ids),
  );
  for (const app of apps) {
    // An offer that outlived its window must not be approved: the seat was re-offered by the
    // sweep and approving would silently take it from the next applicant.
    if (app.waitlistOfferExpiresAt && app.waitlistOfferExpiresAt.getTime() <= Date.now()) {
      outcome.failures.push({
        id: app.id,
        message: "The waitlist offer expired — refresh the application before approving",
      });
      continue;
    }
    if (!canTransitionApplication(app.status, "approved")) {
      outcome.failures.push({
        id: app.id,
        message:
          app.status === "approved"
            ? "This application is already approved"
            : `An application in "${app.status}" cannot be approved`,
      });
      continue;
    }
    try {
      // One transaction per application: student/contact creation, enrollment, application
      // link and audit either all commit or all roll back. The nested use cases join this
      // transaction (withTenant is re-entrant), so a failure leaves no half-approved state.
      await runWithTenant(subdomain, async () => {
        await withTenant(subdomain, async (tx) => {
          const studentId =
            options.existingStudentId ??
            app.studentId ??
            (await createStudentFromApplication(app, today, options.user));
          // Already enrolled in the target session: link the existing row instead of asking
          // the bulk path for a seat it cannot grant (that would look like "class full").
          const alreadyEnrolled = await repo.findActivelyEnrolledStudentIds(
            subdomain,
            app.sessionId,
            [studentId],
          );
          if (alreadyEnrolled.size === 0) {
            const result = await bulkEnrollStudentsIntoClass(subdomain, {
              studentIds: [studentId],
              sessionId: app.sessionId,
              classId: app.classId,
              sectionId: options.sectionId ?? app.preferredSectionId ?? undefined,
              mode: "add",
              // The reviewer has made the decision and the public submission already passed
              // the eligibility rule; re-blocking here would strand an approved applicant
              // when the class's age/gender was edited after submission.
              ignoreEligibility: true,
            });
            // Zero enrolled = the class/section is full. Marking the application approved
            // would show a place the student does not have; leave it reviewable instead.
            if (result.succeeded === 0)
              throw new ConflictError(
                "The class is full — raise its capacity or waitlist the applicant before approving",
              );
          }
          const enrollmentId = await repo.findLatestEnrollmentId(
            subdomain,
            studentId,
            app.classId,
            app.sessionId,
          );
          await repo.updateApplicationTx(tx, subdomain, app.id, {
            status: "approved",
            studentId,
            enrollmentId,
            reviewedBy: options.actorUserId ?? "system",
          });
          await recordModernAuditEvent(tx, {
            workspaceSubdomain: subdomain,
            tableName: "registration_applications",
            recordId: app.id,
            actionType: "UPDATE",
            realUserId: options.actorUserId ?? undefined,
            newState: { status: "approved", studentId, enrollmentId },
          });
        });
      });
      outcome.updated += 1;
    } catch (error) {
      outcome.failures.push({
        id: app.id,
        message: error instanceof Error ? error.message : "Approval failed",
      });
    }
  }
  for (const id of ids) {
    if (!apps.some((app) => app.id === id))
      outcome.failures.push({ id, message: "Application not found" });
  }
  return outcome;
}
