import React from "react";
import "@/lib/print/registerPrintBranding";
import { ContactsHostBridge } from "@/providers/ContactsHostProvider";
import { HasanatHostBridge } from "@/providers/HasanatHostProvider";
import { FacultyHostBridge } from "@/providers/FacultyHostProvider";
import { FinanceHostBridge } from "@/providers/FinanceHostProvider";
import { StudentsHostBridge } from "@/providers/StudentsHostProvider";
import { SessionsHostBridge } from "@/providers/SessionsHostProvider";
import { EnrollmentsHostBridge } from "@/providers/EnrollmentsHostProvider";
import { MessagingHostBridge } from "@/providers/MessagingHostProvider";
import { AttendanceHostBridge } from "@/providers/AttendanceHostProvider";
import { TasksHostBridge } from "@/providers/TasksHostProvider";
import { IamHostBridge } from "@/providers/IamHostProvider";
import { NotificationsHostBridge } from "@/providers/NotificationsHostProvider";
import { WorkshopsHostBridge } from "@/providers/WorkshopsHostProvider";
import { QuestionBankHostBridge } from "@/providers/QuestionBankHostProvider";
import { ObligationsHostBridge } from "@/providers/ObligationsHostProvider";
import { ExaminationsHostBridge } from "@/providers/ExaminationsHostProvider";
import { AccountingHostBridge } from "@/providers/AccountingHostProvider";

/**
 * Composes the vertical-module host bridges inside the lazy authenticated shell
 * (`AppLayout`) so every module route has its host configured without bloating
 * the public entry bundle.
 *
 * The analytics host is intentionally NOT mounted here: it binds the dashboard
 * widget registry, report adapters and chart primitives, which are only needed
 * by the Home dashboard and by Reports tabs. `AnalyticsHostScope` mounts it at
 * those call sites instead, keeping the report/chart graph off every other page.
 */
export function TenantModuleHostBridges({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <ContactsHostBridge>
      <HasanatHostBridge>
        <FacultyHostBridge>
          <FinanceHostBridge>
            <StudentsHostBridge>
              <SessionsHostBridge>
                <EnrollmentsHostBridge>
                  <MessagingHostBridge>
                    <AttendanceHostBridge>
                      <TasksHostBridge>
                        <IamHostBridge>
                          <NotificationsHostBridge>
                            <WorkshopsHostBridge>
                              <QuestionBankHostBridge>
                                <ObligationsHostBridge>
                                  <ExaminationsHostBridge>
                                    <AccountingHostBridge>{children}</AccountingHostBridge>
                                  </ExaminationsHostBridge>
                                </ObligationsHostBridge>
                              </QuestionBankHostBridge>
                            </WorkshopsHostBridge>
                          </NotificationsHostBridge>
                        </IamHostBridge>
                      </TasksHostBridge>
                    </AttendanceHostBridge>
                  </MessagingHostBridge>
                </EnrollmentsHostBridge>
              </SessionsHostBridge>
            </StudentsHostBridge>
          </FinanceHostBridge>
        </FacultyHostBridge>
      </HasanatHostBridge>
    </ContactsHostBridge>
  );
}
