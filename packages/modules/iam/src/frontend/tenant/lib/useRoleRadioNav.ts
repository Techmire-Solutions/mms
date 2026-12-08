import { useCallback, useMemo } from "react";

/** Direction accepted by the WAI-ARIA radio-group arrow contract. */
export type RoleNavDirection = "next" | "prev";

export interface RoleRadioNav {
  /** Only the checked option (or the first when none is checked) is in the tab order. */
  isTabbable: (id: string, index: number) => boolean;
  /** Moves the selection and the focus together (radio-group contract). */
  onArrowNavigate: (index: number, direction: RoleNavDirection) => void;
}

/**
 * Shared keyboard contract for every workspace-role picker.
 *
 * The Users module renders role options as cards (`RoleCard`) in three surfaces
 * (add wizard, invite, edit). Keeping one implementation stops them drifting into
 * `aria-pressed` button groups that disagree on arrow-key behaviour.
 *
 * @param scopeId Value of the picker's `data-role-scope` attribute, used to keep
 *   the focus query inside this picker when several are mounted.
 */
export function useRoleRadioNav(
  roles: readonly { id: string }[],
  selectedId: string | undefined,
  onSelect: (id: string) => void,
  scopeId: string,
): RoleRadioNav {
  const ids = useMemo(() => roles.map((role) => role.id), [roles]);
  const hasSelection = Boolean(selectedId && ids.includes(selectedId));

  const isTabbable = useCallback(
    (id: string, index: number) => selectedId === id || (!hasSelection && index === 0),
    [hasSelection, selectedId],
  );

  const onArrowNavigate = useCallback(
    (index: number, direction: RoleNavDirection) => {
      if (ids.length === 0) return;
      const nextIndex = (index + (direction === "next" ? 1 : -1) + ids.length) % ids.length;
      const nextId = ids[nextIndex];
      if (!nextId) return;
      onSelect(nextId);
      // Focus follows selection so keyboard users never lose their place.
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(
            `[data-role-scope="${scopeId}"] [role="radio"][data-role-id="${nextId}"]`,
          )
          ?.focus();
      });
    },
    [ids, onSelect, scopeId],
  );

  return { isTabbable, onArrowNavigate };
}
