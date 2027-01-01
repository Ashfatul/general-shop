import "server-only";

import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import { normalizeEmailAddress } from "@/server/auth/email";

export const STOREFRONT_DAYS = [
  "sat",
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
] as const;

export type StorefrontDay = (typeof STOREFRONT_DAYS)[number];

export const STOREFRONT_THEME_TOKENS = ["default", "emerald", "amber"] as const;

export type StorefrontThemeToken = (typeof STOREFRONT_THEME_TOKENS)[number];

export type StorefrontHours = Record<
  StorefrontDay,
  { open: string; close: string } | null
>;

export type StorefrontContact = {
  phone: string | null;
  email: string | null;
  address: string | null;
};

export type StorefrontPolicies = {
  returns: string | null;
  delivery: string | null;
  privacy: string | null;
};

export type StorefrontSocialLink = {
  label: string;
  url: string;
};

export type StorefrontContent = {
  displayName: string;
  story: string | null;
  contact: StorefrontContact;
  hours: StorefrontHours;
  policies: StorefrontPolicies;
  socialLinks: StorefrontSocialLink[];
  themeToken: StorefrontThemeToken;
  catalogVisible: boolean;
};

export type StorefrontFieldError = { field: string; message: string };

export function emptyStorefrontHours(): StorefrontHours {
  return {
    sat: null,
    sun: null,
    mon: null,
    tue: null,
    wed: null,
    thu: null,
    fri: null,
  };
}

export function defaultStorefrontContent({
  name,
  contactPhone,
  address,
}: {
  name: string;
  contactPhone?: string | null;
  address?: string | null;
}): StorefrontContent {
  const displayName = name.trim().slice(0, 100);
  const phone = normalizeBangladeshMobile(contactPhone ?? "") ?? null;
  const trimmedAddress = address?.trim();
  return {
    displayName: displayName.length >= 2 ? displayName : "My store",
    story: null,
    contact: {
      phone,
      email: null,
      address:
        trimmedAddress && trimmedAddress.length <= 300 ? trimmedAddress : null,
    },
    hours: emptyStorefrontHours(),
    policies: { returns: null, delivery: null, privacy: null },
    socialLinks: [],
    themeToken: "default",
    catalogVisible: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStorefrontDay(value: string): value is StorefrontDay {
  return (STOREFRONT_DAYS as readonly string[]).includes(value);
}

function isThemeToken(value: unknown): value is StorefrontThemeToken {
  return (
    typeof value === "string" &&
    (STOREFRONT_THEME_TOKENS as readonly string[]).includes(value)
  );
}

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isTimeRange(open: string, close: string) {
  return TIME_PATTERN.test(open) && TIME_PATTERN.test(close) && open < close;
}

function readOptionalText(
  value: unknown,
  maxLength: number,
): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : null;
}

function readSocialLink(value: unknown): StorefrontSocialLink | null {
  if (!isRecord(value) || typeof value.label !== "string" || typeof value.url !== "string") {
    return null;
  }
  const label = value.label.trim();
  const rawUrl = value.url.trim();
  if (label.length < 1 || label.length > 40 || rawUrl.length > 500) {
    return null;
  }
  if (!isAllowedSocialUrl(rawUrl)) {
    return null;
  }
  return { label, url: rawUrl };
}

function isAllowedSocialUrl(value: string) {
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function readHours(value: unknown): StorefrontHours {
  const result = emptyStorefrontHours();
  if (!isRecord(value)) {
    return result;
  }
  for (const day of STOREFRONT_DAYS) {
    const entry = value[day];
    if (!isRecord(entry)) {
      continue;
    }
    const { open, close } = entry;
    if (
      typeof open === "string" &&
      typeof close === "string" &&
      isTimeRange(open, close)
    ) {
      result[day] = { open, close };
    }
  }
  return result;
}

function readPolicies(value: unknown): StorefrontPolicies {
  const record = isRecord(value) ? value : {};
  return {
    returns: readOptionalText(record.returns, 1000),
    delivery: readOptionalText(record.delivery, 1000),
    privacy: readOptionalText(record.privacy, 1000),
  };
}

function readContact(
  value: unknown,
  defaults: StorefrontContact,
): StorefrontContact {
  const record = isRecord(value) ? value : {};
  return {
    phone:
      record.phone === undefined
        ? defaults.phone
        : typeof record.phone === "string"
          ? normalizeBangladeshMobile(record.phone)
          : null,
    email:
      typeof record.email === "string"
        ? normalizeEmailAddress(record.email)
        : null,
    address:
      record.address === undefined
        ? defaults.address
        : typeof record.address === "string"
          ? readOptionalText(record.address, 300)
          : null,
  };
}

export function readStorefrontContent(
  value: unknown,
  defaults: StorefrontContent,
): StorefrontContent {
  const record = isRecord(value) ? value : {};
  const displayName =
    typeof record.displayName === "string"
      ? record.displayName.trim()
      : "";
  const links = Array.isArray(record.socialLinks)
    ? record.socialLinks
        .slice(0, 5)
        .map(readSocialLink)
        .filter((link): link is StorefrontSocialLink => link !== null)
    : [];
  return {
    displayName:
      displayName.length >= 2 && displayName.length <= 100
        ? displayName
        : defaults.displayName,
    story: readOptionalText(record.story, 2000),
    contact: readContact(record.contact, defaults.contact),
    hours: readHours(record.hours),
    policies: readPolicies(record.policies),
    socialLinks: links,
    themeToken: isThemeToken(record.themeToken)
      ? record.themeToken
      : "default",
    catalogVisible:
      typeof record.catalogVisible === "boolean"
        ? record.catalogVisible
        : defaults.catalogVisible,
  };
}

export function parseStorefrontPatch(
  body: Record<string, unknown>,
  current: StorefrontContent,
):
  | { content: StorefrontContent; draftVersion: number }
  | { fieldErrors: StorefrontFieldError[] } {
  const allowedFields = new Set([
    "draftVersion",
    "displayName",
    "story",
    "contact",
    "hours",
    "policies",
    "socialLinks",
    "themeToken",
    "catalogVisible",
  ]);
  const fieldErrors: StorefrontFieldError[] = [];

  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const draftVersion = body.draftVersion;
  if (
    typeof draftVersion !== "number" ||
    !Number.isSafeInteger(draftVersion) ||
    draftVersion < 0 ||
    draftVersion > 1_000_000_000
  ) {
    fieldErrors.push({
      field: "draftVersion",
      message: "Refresh the storefront profile and try again.",
    });
  }

  const content: StorefrontContent = {
    ...current,
    contact: { ...current.contact },
    hours: { ...current.hours },
    policies: { ...current.policies },
    socialLinks: current.socialLinks.map((link) => ({ ...link })),
  };

  if (body.displayName !== undefined) {
    if (typeof body.displayName !== "string") {
      fieldErrors.push({
        field: "displayName",
        message: "Enter a storefront display name from 2 to 100 characters.",
      });
    } else {
      const displayName = body.displayName.trim();
      if (displayName.length < 2 || displayName.length > 100) {
        fieldErrors.push({
          field: "displayName",
          message: "Enter a storefront display name from 2 to 100 characters.",
        });
      } else {
        content.displayName = displayName;
      }
    }
  }

  if (body.story !== undefined) {
    if (body.story === null) {
      content.story = null;
    } else if (typeof body.story !== "string") {
      fieldErrors.push({
        field: "story",
        message: "Enter a story of at most 2000 characters.",
      });
    } else {
      const story = body.story.trim();
      if (story.length > 2000) {
        fieldErrors.push({
          field: "story",
          message: "Enter a story of at most 2000 characters.",
        });
      } else {
        content.story = story.length > 0 ? story : null;
      }
    }
  }

  if (body.themeToken !== undefined) {
    if (!isThemeToken(body.themeToken)) {
      fieldErrors.push({
        field: "themeToken",
        message: "Choose a supported storefront theme.",
      });
    } else {
      content.themeToken = body.themeToken;
    }
  }

  if (body.catalogVisible !== undefined) {
    if (typeof body.catalogVisible !== "boolean") {
      fieldErrors.push({
        field: "catalogVisible",
        message: "Choose whether the public catalog is visible.",
      });
    } else {
      content.catalogVisible = body.catalogVisible;
    }
  }

  if (body.contact !== undefined) {
    if (!isRecord(body.contact)) {
      fieldErrors.push({
        field: "contact",
        message: "Enter contact details as an object.",
      });
    } else {
      for (const key of Object.keys(body.contact)) {
        if (key !== "phone" && key !== "email" && key !== "address") {
          fieldErrors.push({
            field: `contact.${key}`,
            message: "This contact field is not supported.",
          });
        }
      }

      if (body.contact.phone !== undefined) {
        if (body.contact.phone === null || body.contact.phone === "") {
          content.contact.phone = null;
        } else if (typeof body.contact.phone !== "string") {
          fieldErrors.push({
            field: "contact.phone",
            message: "Enter a valid Bangladesh mobile number.",
          });
        } else {
          const phone = normalizeBangladeshMobile(body.contact.phone);
          if (!phone) {
            fieldErrors.push({
              field: "contact.phone",
              message: "Enter a valid Bangladesh mobile number.",
            });
          } else {
            content.contact.phone = phone;
          }
        }
      }

      if (body.contact.email !== undefined) {
        if (body.contact.email === null || body.contact.email === "") {
          content.contact.email = null;
        } else if (typeof body.contact.email !== "string") {
          fieldErrors.push({
            field: "contact.email",
            message: "Enter a valid email address.",
          });
        } else {
          const email = normalizeEmailAddress(body.contact.email);
          if (!email) {
            fieldErrors.push({
              field: "contact.email",
              message: "Enter a valid email address.",
            });
          } else {
            content.contact.email = email;
          }
        }
      }

      if (body.contact.address !== undefined) {
        if (body.contact.address === null || body.contact.address === "") {
          content.contact.address = null;
        } else if (typeof body.contact.address !== "string") {
          fieldErrors.push({
            field: "contact.address",
            message: "Enter an address of at most 300 characters.",
          });
        } else {
          const address = body.contact.address.trim();
          if (address.length > 300) {
            fieldErrors.push({
              field: "contact.address",
              message: "Enter an address of at most 300 characters.",
            });
          } else {
            content.contact.address = address.length > 0 ? address : null;
          }
        }
      }
    }
  }

  if (body.hours !== undefined) {
    if (!isRecord(body.hours)) {
      fieldErrors.push({
        field: "hours",
        message: "Enter business hours as an object.",
      });
    } else {
      for (const key of Object.keys(body.hours)) {
        if (!isStorefrontDay(key)) {
          fieldErrors.push({
            field: `hours.${key}`,
            message: "This day is not supported.",
          });
          continue;
        }
        const entry = body.hours[key];
        if (entry === null) {
          content.hours[key] = null;
          continue;
        }
        if (!isRecord(entry)) {
          fieldErrors.push({
            field: `hours.${key}`,
            message: "Choose an opening and closing time or mark the day closed.",
          });
          continue;
        }
        for (const field of Object.keys(entry)) {
          if (field !== "open" && field !== "close") {
            fieldErrors.push({
              field: `hours.${key}.${field}`,
              message: "This hours field is not supported.",
            });
          }
        }
        if (typeof entry.open !== "string" || typeof entry.close !== "string") {
          fieldErrors.push({
            field: `hours.${key}`,
            message: "Choose an opening and closing time or mark the day closed.",
          });
          continue;
        }
        if (!isTimeRange(entry.open.trim(), entry.close.trim())) {
          fieldErrors.push({
            field: `hours.${key}.close`,
            message: "Use a closing time after the opening time (HH:MM).",
          });
          continue;
        }
        content.hours[key] = {
          open: entry.open.trim(),
          close: entry.close.trim(),
        };
      }
    }
  }

  if (body.policies !== undefined) {
    if (!isRecord(body.policies)) {
      fieldErrors.push({
        field: "policies",
        message: "Enter policies as an object.",
      });
    } else {
      for (const key of Object.keys(body.policies)) {
        if (key !== "returns" && key !== "delivery" && key !== "privacy") {
          fieldErrors.push({
            field: `policies.${key}`,
            message: "This policy field is not supported.",
          });
        }
      }
      for (const field of ["returns", "delivery", "privacy"] as const) {
        if (body.policies[field] === undefined) {
          continue;
        }
        const value = body.policies[field];
        if (value === null) {
          content.policies[field] = null;
        } else if (typeof value !== "string") {
          fieldErrors.push({
            field: `policies.${field}`,
            message: "Enter a policy of at most 1000 characters.",
          });
        } else {
          const text = value.trim();
          if (text.length > 1000) {
            fieldErrors.push({
              field: `policies.${field}`,
              message: "Enter a policy of at most 1000 characters.",
            });
          } else {
            content.policies[field] = text.length > 0 ? text : null;
          }
        }
      }
    }
  }

  if (body.socialLinks !== undefined) {
    if (!Array.isArray(body.socialLinks) || body.socialLinks.length > 5) {
      fieldErrors.push({
        field: "socialLinks",
        message: "Add up to five social or contact links.",
      });
    } else {
      const links: StorefrontSocialLink[] = [];
      body.socialLinks.forEach((entry, index) => {
        if (!isRecord(entry)) {
          fieldErrors.push({
            field: `socialLinks[${index}]`,
            message: "Enter a link label and URL.",
          });
          return;
        }
        for (const key of Object.keys(entry)) {
          if (key !== "label" && key !== "url") {
            fieldErrors.push({
              field: `socialLinks[${index}].${key}`,
              message: "This link field is not supported.",
            });
          }
        }
        const label = typeof entry.label === "string" ? entry.label.trim() : "";
        const url = typeof entry.url === "string" ? entry.url.trim() : "";
        if (label.length < 1 || label.length > 40) {
          fieldErrors.push({
            field: `socialLinks[${index}].label`,
            message: "Enter a link label from 1 to 40 characters.",
          });
        }
        if (url.length > 500 || !isAllowedSocialUrl(url)) {
          fieldErrors.push({
            field: `socialLinks[${index}].url`,
            message: "Enter an http or https link.",
          });
        }
        if (
          label.length >= 1 &&
          label.length <= 40 &&
          url.length <= 500 &&
          isAllowedSocialUrl(url)
        ) {
          links.push({ label, url });
        }
      });
      content.socialLinks = links;
    }
  }

  if (fieldErrors.length > 0 || typeof draftVersion !== "number") {
    return { fieldErrors };
  }

  return { content, draftVersion };
}
