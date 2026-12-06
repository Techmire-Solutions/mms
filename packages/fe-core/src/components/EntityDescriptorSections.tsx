import React from "react";
import { DetailSectionCard } from "./DetailSectionCard";
import { DetailAttributeRow, type DetailAttributeRowVariant } from "./DetailAttributeRow";
import type { EntityDescriptor } from "./entityRegistryTypes";

export interface EntityDescriptorSectionsProps<T> {
  entity: T;
  entityType?: string;
  descriptor?: EntityDescriptor<T>;
  /** Optional registry resolver; keeps the component free of app-local registries. */
  resolveDescriptor?: (entityType: string) => EntityDescriptor<T> | undefined;
  attributeVariant?: DetailAttributeRowVariant;
}

/**
 * Renders descriptor-driven detail sections inside a Drawer body.
 * SSOT for platform inspect drawers and any registry-backed detail body.
 */
export function EntityDescriptorSections<T>({
  entity,
  entityType,
  descriptor,
  resolveDescriptor,
  attributeVariant = "card",
}: EntityDescriptorSectionsProps<T>): React.JSX.Element | null {
  const effectiveDescriptor =
    descriptor ?? (entityType && resolveDescriptor ? resolveDescriptor(entityType) : undefined);

  if (!effectiveDescriptor) return null;

  return (
    <div className="space-y-6">
      {effectiveDescriptor.getDrawerSections().map((section) => (
        <DetailSectionCard
          key={section.id}
          title={section.title}
          className="divide-y divide-border/50 p-0"
        >
          {section.fields.map((field) => {
            const val = effectiveDescriptor.renderFieldValue(field.key, entity);
            return (
              <DetailAttributeRow
                key={field.key}
                label={field.label}
                value={val}
                icon={field.icon}
                variant={attributeVariant}
              />
            );
          })}
        </DetailSectionCard>
      ))}
    </div>
  );
}
