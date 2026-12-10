import React from "react";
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
 * Test-only exhaustive composition of every module host bridge.
 *
 * Production mounts a single bridge per route (`ModuleHostScope`), which is the
 * whole point of the split. Tests still need every bridge mounted at once to
 * prove each one delegates to the real app hooks, and to render pages from every
 * module under production mode. Never import this from application code.
 */
export function AllModuleHostBridges({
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
