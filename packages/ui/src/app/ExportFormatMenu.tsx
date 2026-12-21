import type { ReactElement } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button, type ButtonProps } from "../button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu";

/** One file format offered by an export menu. */
export interface ExportFormatOption {
  /** `xlsx` shows a spreadsheet icon; anything else a text-file icon. */
  id: string;
  label: string;
  onSelect: () => void | Promise<void>;
}

export interface ExportFormatMenuProps {
  label: string;
  formats: readonly ExportFormatOption[];
  /** Export in flight — disables the trigger and shows a spinner. */
  isPending?: boolean;
  variant?: ButtonProps["variant"];
  className?: string;
}

/** Export button that opens a menu of file formats (Excel, CSV). */
export function ExportFormatMenu({
  label,
  formats,
  isPending = false,
  variant = "ghost",
  className,
}: ExportFormatMenuProps): ReactElement {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={variant}
          icon={Download}
          disabled={isPending}
          loading={isPending}
          aria-busy={isPending}
          className={className}
        >
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {formats.map((format) => {
          const Icon = format.id === "xlsx" ? FileSpreadsheet : FileText;
          return (
            <DropdownMenuItem
              key={format.id}
              onClick={() => {
                void format.onSelect();
              }}
            >
              <Icon className="w-4 h-4 me-2 text-muted-foreground" aria-hidden />
              <span>{format.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
