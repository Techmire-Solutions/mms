import { and, eq } from "drizzle-orm";
import type { Contact } from "@mms/contracts";
import {
  contactSocials,
  contactEducations,
  contactExperiences,
  contactSkills,
} from "@mms/db/schema";
import { type TenantTransaction } from "@mms/db/context";
import { assignUniqueChildIds } from "./contactChildIds.js";
import { requireDbDate } from "./dbDate.js";

type Transaction = TenantTransaction;

export async function syncContactProfessionalChildrenTx(
  tx: Transaction,
  subdomain: string,
  contactId: string,
  contact: Contact,
): Promise<void> {
  // `undefined` = not provided by this write: keep the stored rows (R4-02/R4-04).
  if (contact.socials !== undefined) {
    await tx
      .delete(contactSocials)
      .where(
        and(
          eq(contactSocials.workspaceSubdomain, subdomain),
          eq(contactSocials.contactId, contactId),
        ),
      );
    if (contact.socials.length > 0) {
      await tx.insert(contactSocials).values(
        contact.socials.map((s, idx) => ({
          id: `soc-${idx + 1}`,
          workspaceSubdomain: subdomain,
          contactId,
          platform: s.platform,
          url: s.url,
          sortOrder: idx,
        })),
      );
    }
  }

  if (contact.education !== undefined) {
    await tx
      .delete(contactEducations)
      .where(
        and(
          eq(contactEducations.workspaceSubdomain, subdomain),
          eq(contactEducations.contactId, contactId),
        ),
      );
    if (contact.education.length > 0) {
      const ids = assignUniqueChildIds(contact.education, (i) => `edu-${i + 1}`);
      await tx.insert(contactEducations).values(
        contact.education.map((e, idx) => ({
          id: ids[idx],
          workspaceSubdomain: subdomain,
          contactId,
          degree: e.degree ?? null,
          institution: e.institution,
          fieldOfStudy: e.fieldOfStudy ?? null,
          year: e.year ?? null,
          grade: e.grade ?? null,
          label: e.label ?? null,
          sortOrder: e.sortOrder ?? idx,
        })),
      );
    }
  }

  if (contact.experience !== undefined) {
    await tx
      .delete(contactExperiences)
      .where(
        and(
          eq(contactExperiences.workspaceSubdomain, subdomain),
          eq(contactExperiences.contactId, contactId),
        ),
      );
    if (contact.experience.length > 0) {
      const ids = assignUniqueChildIds(contact.experience, (i) => `exp-${i + 1}`);
      await tx.insert(contactExperiences).values(
        contact.experience.map((exp, idx) => ({
          id: ids[idx],
          workspaceSubdomain: subdomain,
          contactId,
          title: exp.title,
          organization: exp.organization,
          employmentType: exp.employmentType ?? null,
          location: exp.location ?? null,
          startDate: requireDbDate(exp.startDate, "startDate"),
          endDate: requireDbDate(exp.endDate, "endDate"),
          isCurrent: exp.isCurrent ?? false,
          description: exp.description ?? null,
          sortOrder: exp.sortOrder ?? idx,
        })),
      );
    }
  }

  if (contact.skills !== undefined) {
    await tx
      .delete(contactSkills)
      .where(
        and(
          eq(contactSkills.workspaceSubdomain, subdomain),
          eq(contactSkills.contactId, contactId),
        ),
      );
    if (contact.skills.length > 0) {
      const ids = assignUniqueChildIds(contact.skills, (i) => `skl-${i + 1}`);
      await tx.insert(contactSkills).values(
        contact.skills.map((s, idx) => ({
          id: ids[idx],
          workspaceSubdomain: subdomain,
          contactId,
          name: s.name,
          category: s.category ?? null,
          proficiency: s.proficiency ?? null,
          yearsOfExperience: s.yearsOfExperience ?? null,
          isCertified: s.isCertified ?? false,
          issuer: s.issuer ?? null,
          description: s.description ?? null,
          sortOrder: s.sortOrder ?? idx,
        })),
      );
    }
  }
}

export async function bulkInsertContactProfessionalChildrenTx(
  tx: Transaction,
  subdomain: string,
  rawContacts: Contact[],
): Promise<void> {
  const allSocials = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    return (c.socials ?? []).map((s, idx) => ({
      id: `soc-${contactId}-${idx + 1}`,
      workspaceSubdomain: subdomain,
      contactId,
      platform: s.platform,
      url: s.url,
      sortOrder: idx,
    }));
  });
  if (allSocials.length > 0) await tx.insert(contactSocials).values(allSocials);

  const allEducations = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    const rows = c.education ?? [];
    const ids = assignUniqueChildIds(rows, (i) => `edu-${contactId}-${i + 1}`);
    return rows.map((e, idx) => ({
      id: ids[idx],
      workspaceSubdomain: subdomain,
      contactId,
      degree: e.degree ?? null,
      institution: e.institution,
      fieldOfStudy: e.fieldOfStudy ?? null,
      year: e.year ?? null,
      grade: e.grade ?? null,
      label: e.label ?? null,
      sortOrder: e.sortOrder ?? idx,
    }));
  });
  if (allEducations.length > 0) await tx.insert(contactEducations).values(allEducations);

  const allExperiences = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    const rows = c.experience ?? [];
    const ids = assignUniqueChildIds(rows, (i) => `exp-${contactId}-${i + 1}`);
    return rows.map((exp, idx) => ({
      id: ids[idx],
      workspaceSubdomain: subdomain,
      contactId,
      title: exp.title,
      organization: exp.organization,
      employmentType: exp.employmentType ?? null,
      location: exp.location ?? null,
      startDate: requireDbDate(exp.startDate, "startDate"),
      endDate: requireDbDate(exp.endDate, "endDate"),
      isCurrent: exp.isCurrent ?? false,
      description: exp.description ?? null,
      sortOrder: exp.sortOrder ?? idx,
    }));
  });
  if (allExperiences.length > 0) await tx.insert(contactExperiences).values(allExperiences);

  const allSkills = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    const rows = c.skills ?? [];
    const ids = assignUniqueChildIds(rows, (i) => `skl-${contactId}-${i + 1}`);
    return rows.map((s, idx) => ({
      id: ids[idx],
      workspaceSubdomain: subdomain,
      contactId,
      name: s.name,
      category: s.category ?? null,
      proficiency: s.proficiency ?? null,
      yearsOfExperience: s.yearsOfExperience ?? null,
      isCertified: s.isCertified ?? false,
      issuer: s.issuer ?? null,
      description: s.description ?? null,
      sortOrder: s.sortOrder ?? idx,
    }));
  });
  if (allSkills.length > 0) await tx.insert(contactSkills).values(allSkills);
}
