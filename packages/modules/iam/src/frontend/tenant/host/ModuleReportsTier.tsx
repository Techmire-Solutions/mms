import React from "react";
import { getIamHost } from "../host.js";

export function ModuleReportsTier(props: { category: string }): React.JSX.Element {
  const Component = getIamHost().ModuleReportsTier;
  return <Component {...props} />;
}

export default ModuleReportsTier;
