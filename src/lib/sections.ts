export const sectionIds = [
  "sell",
  "orders",
  "products",
  "inventory",
  "customers",
  "purchases",
  "reports",
  "storefront",
  "billing",
  "settings",
] as const;

export type SectionId = (typeof sectionIds)[number];

export function isSectionId(value: string): value is SectionId {
  return sectionIds.some((section) => section === value);
}
