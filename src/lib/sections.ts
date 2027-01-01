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

export const demoSectionIds = [
  "orders",
  "customers",
  "purchases",
  "reports",
  "storefront",
  "billing",
  "settings",
] as const;

export type DemoSectionId = (typeof demoSectionIds)[number];

export function isSectionId(value: string): value is SectionId {
  return sectionIds.some((section) => section === value);
}

export function isDemoSection(value: SectionId): value is DemoSectionId {
  return demoSectionIds.some((section) => section === value);
}
