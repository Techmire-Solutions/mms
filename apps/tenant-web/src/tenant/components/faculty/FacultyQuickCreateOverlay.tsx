import React from "react";
import { FacultyHostBridge } from "@/providers/FacultyHostProvider";
import { FacultyQuickCreateModal } from "@mms/mod-faculty/frontend/tenant/components/FacultyQuickCreateModal";
import type { SessionsFacultyQuickCreateProps } from "@mms/mod-sessions/frontend/tenant/host";

/**
 * The class form lives on a Sessions route, where the Faculty host is not normally mounted.
 * This lazy overlay supplies the Faculty host only for the nested add-Faculty form.
 */
export function FacultyQuickCreateOverlay(
  props: SessionsFacultyQuickCreateProps,
): React.JSX.Element {
  return (
    <FacultyHostBridge>
      <FacultyQuickCreateModal {...props} />
    </FacultyHostBridge>
  );
}
