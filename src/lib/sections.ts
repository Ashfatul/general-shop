export const sectionIds = [
  "sell",
  "orders",
  "products",
  "inventory",
  "customers",
  "purchases",
  "reports",
  "settings",
] as const;

export type SectionId = (typeof sectionIds)[number];

export function isSectionId(value: string): value is SectionId {
  return sectionIds.some((section) => section === value);
}
