import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "@mms/fe-core/i18n";

/** Chart-header link to the module whose records the chart plots; keyboard reachable, unlike the plot. */
export function ChartRecordsLink({ to }: { to: string }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 text-xs font-bold text-primary hover:underline"
    >
      {t("dashboard.widgets.viewAll")}
      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
    </Link>
  );
}
