import "server-only";

import { PlatformRole, UserStatus } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/client";

export const TENDER_METHOD_KEYS = [
  "CASH",
  "MFS_MANUAL",
  "BANK_TRANSFER_MANUAL",
  "CARD_EXTERNAL",
  "OTHER",
] as const;

export type PaymentMethodKey = (typeof TENDER_METHOD_KEYS)[number];

export type PaymentSettings = {
  methods: Record<PaymentMethodKey, boolean>;
  instructions: string;
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  methods: {
    CASH: true,
    MFS_MANUAL: true,
    BANK_TRANSFER_MANUAL: true,
    CARD_EXTERNAL: true,
    OTHER: false,
  },
  instructions: "",
};

export const DEFAULT_SYSTEM_SETTINGS = {
  systemName: "General Shop",
  description:
    "A modern retail operations platform for independent shops in Bangladesh.",
  currency: "BDT",
  defaultTaxRateBps: 0,
  timezone: "Asia/Dhaka",
  defaultLocale: "en",
  supportEmail: "",
  supportPhone: "",
};

export function normalizePaymentSettings(value: unknown): PaymentSettings {
  const source =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const methodsSource =
    typeof source.methods === "object" &&
    source.methods !== null &&
    !Array.isArray(source.methods)
      ? (source.methods as Record<string, unknown>)
      : {};
  const methods = Object.fromEntries(
    TENDER_METHOD_KEYS.map((key) => [
      key,
      typeof methodsSource[key] === "boolean"
        ? (methodsSource[key] as boolean)
        : DEFAULT_PAYMENT_SETTINGS.methods[key],
    ]),
  ) as Record<PaymentMethodKey, boolean>;
  if (!Object.values(methods).some(Boolean)) {
    methods.CASH = true;
  }
  return {
    methods,
    instructions:
      typeof source.instructions === "string" ? source.instructions : "",
  };
}

export async function getSystemSetting() {
  const record = await getPrismaClient().systemSetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
  return {
    systemName: record.systemName,
    description: record.description ?? DEFAULT_SYSTEM_SETTINGS.description,
    currency: record.currency,
    defaultTaxRateBps: record.defaultTaxRateBps,
    timezone: record.timezone,
    defaultLocale: record.defaultLocale,
    supportEmail: record.supportEmail ?? "",
    supportPhone: record.supportPhone ?? "",
    paymentSettings: normalizePaymentSettings(record.paymentSettings),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function needsSystemSetup() {
  const superAdmins = await getPrismaClient().user.count({
    where: {
      status: UserStatus.ACTIVE,
      platformRoleGrants: {
        some: { role: PlatformRole.SUPER_ADMIN, revokedAt: null },
      },
    },
  });
  return superAdmins === 0;
}

export function paymentMethodEnabled(settings: PaymentSettings, method: string) {
  if (!TENDER_METHOD_KEYS.includes(method as PaymentMethodKey)) return true;
  return settings.methods[method as PaymentMethodKey] !== false;
}
