import type { MessageKey } from "@/i18n/messages";

export type DemoMetric = {
  label: MessageKey;
  value: number;
  format: "money" | "number" | "percent";
  change: number;
  trend: "up" | "down" | "neutral";
};

export const demoDashboard = {
  metrics: [
    { label: "demoSalesToday", value: 48250, format: "money", change: 8.4, trend: "up" },
    { label: "demoOrdersToday", value: 38, format: "number", change: 4.2, trend: "up" },
    { label: "demoAverageOrder", value: 1269, format: "money", change: 2.1, trend: "up" },
    { label: "demoLowStockItems", value: 4, format: "number", change: 1, trend: "down" },
  ] satisfies DemoMetric[],
  sales: [32, 46, 39, 61, 55, 74, 66],
  activity: [
    { id: "activity-1", title: "demoActivitySale", detail: "ORD-2038", time: "demoTimeNow" },
    { id: "activity-2", title: "demoActivityStock", detail: "", detailLabel: "demoStockItemRice", time: "demoTime18m" },
    { id: "activity-3", title: "demoActivityCustomer", detail: "", detailLabel: "demoCustomerCode1", time: "demoTime45m" },
  ] satisfies { id: string; title: MessageKey; detail: string; detailLabel?: MessageKey; time: MessageKey }[],
  lowStock: [
    { id: "stock-1", name: "demoStockItemRice", amount: "3.5 kg", threshold: "10 kg" },
    { id: "stock-2", name: "demoStockItemTea", amount: "4 pack", threshold: "12 pack" },
    { id: "stock-3", name: "demoStockItemOil", amount: "2 L", threshold: "8 L" },
  ] satisfies { id: string; name: MessageKey; amount: string; threshold: string }[],
};

export const demoOrders = {
  metrics: [
    { label: "demoOrdersToday", value: 38, format: "number", change: 4.2, trend: "up" },
    { label: "demoOrderAwaiting", value: 6, format: "number", change: 2, trend: "neutral" },
    { label: "demoOrderProcessing", value: 9, format: "number", change: 1.8, trend: "up" },
    { label: "demoOrderValue", value: 48250, format: "money", change: 8.4, trend: "up" },
  ] satisfies DemoMetric[],
  entries: [
    { id: "ORD-2038", customer: "demoCustomerCode1", date: "Jan 01 · 2:14 PM", items: 3, channel: "online", total: 2450, status: "processing" },
    { id: "ORD-2037", customer: "demoCustomerCode2", date: "Jan 01 · 1:52 PM", items: 1, channel: "store", total: 780, status: "ready" },
    { id: "ORD-2036", customer: "demoCustomerCode3", date: "Jan 01 · 1:35 PM", items: 5, channel: "online", total: 5920, status: "awaiting" },
    { id: "ORD-2035", customer: "demoCustomerCode4", date: "Jan 01 · 1:08 PM", items: 2, channel: "store", total: 1320, status: "completed" },
    { id: "ORD-2034", customer: "demoCustomerCode5", date: "Jan 01 · 12:41 PM", items: 4, channel: "online", total: 3180, status: "completed" },
  ] satisfies { id: string; customer: MessageKey; date: string; items: number; channel: "online" | "store"; total: number; status: "awaiting" | "processing" | "ready" | "completed" }[],
};

export const demoCustomers = {
  metrics: [
    { label: "demoActiveCustomers", value: 1264, format: "number", change: 6.8, trend: "up" },
    { label: "demoRepeatRate", value: 42, format: "percent", change: 3.1, trend: "up" },
    { label: "demoAverageLifetimeValue", value: 8640, format: "money", change: 5.2, trend: "up" },
    { label: "demoNewCustomers", value: 27, format: "number", change: 2.4, trend: "up" },
  ] satisfies DemoMetric[],
  entries: [
    { id: "CUS-1048", name: "demoCustomerCode1", segment: "loyal", visits: 18, spent: 42650, lastVisit: "Jan 01, 2027" },
    { id: "CUS-1047", name: "demoCustomerCode2", segment: "regular", visits: 9, spent: 18340, lastVisit: "Dec 31, 2026" },
    { id: "CUS-1046", name: "demoCustomerCode3", segment: "new", visits: 2, spent: 2480, lastVisit: "Dec 30, 2026" },
    { id: "CUS-1045", name: "demoCustomerCode4", segment: "loyal", visits: 14, spent: 31900, lastVisit: "Dec 29, 2026" },
    { id: "CUS-1044", name: "demoCustomerCode5", segment: "regular", visits: 6, spent: 9750, lastVisit: "Dec 28, 2026" },
  ] satisfies { id: string; name: MessageKey; segment: "loyal" | "regular" | "new"; visits: number; spent: number; lastVisit: string }[],
  segments: [
    { label: "demoSegmentLoyal", count: 182, share: 14 },
    { label: "demoSegmentRegular", count: 496, share: 39 },
    { label: "demoSegmentNew", count: 586, share: 47 },
  ] satisfies { label: MessageKey; count: number; share: number }[],
};

export const demoPurchases = {
  metrics: [
    { label: "demoStockValue", value: 684500, format: "money", change: 2.6, trend: "up" },
    { label: "demoPurchaseOutstanding", value: 3, format: "number", change: 1, trend: "neutral" },
    { label: "demoSupplierPayables", value: 126800, format: "money", change: 4.5, trend: "down" },
    { label: "demoAverageLeadTime", value: 3.2, format: "number", change: 0.4, trend: "down" },
  ] satisfies DemoMetric[],
  entries: [
    { id: "PO-0086", supplier: "demoSupplierOne", ordered: "Dec 31, 2026", expected: "Jan 02, 2027", total: 46200, received: 72, status: "partial" },
    { id: "PO-0085", supplier: "demoSupplierTwo", ordered: "Dec 30, 2026", expected: "Jan 01, 2027", total: 31800, received: 0, status: "ordered" },
    { id: "PO-0084", supplier: "demoSupplierThree", ordered: "Dec 27, 2026", expected: "Dec 30, 2026", total: 18450, received: 100, status: "received" },
    { id: "PO-0083", supplier: "demoSupplierOne", ordered: "Dec 24, 2026", expected: "Dec 27, 2026", total: 53700, received: 100, status: "received" },
  ] satisfies { id: string; supplier: MessageKey; ordered: string; expected: string; total: number; received: number; status: "ordered" | "partial" | "received" }[],
  suppliers: [
    { name: "demoSupplierOne", contact: "demoSupplierCategoryFood", balance: 62400, status: "active" },
    { name: "demoSupplierTwo", contact: "demoSupplierCategoryHousehold", balance: 41800, status: "active" },
    { name: "demoSupplierThree", contact: "demoSupplierCategoryBeverages", balance: 22600, status: "review" },
  ] satisfies { name: MessageKey; contact: MessageKey; balance: number; status: "active" | "review" }[],
};

export const demoReports = {
  metrics: [
    { label: "demoRevenue", value: 1264800, format: "money", change: 12.6, trend: "up" },
    { label: "demoReportOrders", value: 942, format: "number", change: 8.2, trend: "up" },
    { label: "demoGrossMargin", value: 23.8, format: "percent", change: 1.4, trend: "up" },
    { label: "demoReportAverageOrder", value: 1343, format: "money", change: 3.7, trend: "up" },
  ] satisfies DemoMetric[],
  sales: [38, 52, 45, 70, 63, 84, 76],
  topProducts: [
    { label: "demoProductRice", sales: 184, revenue: 128800 },
    { label: "demoProductTea", sales: 136, revenue: 81600 },
    { label: "demoProductOil", sales: 98, revenue: 78400 },
    { label: "demoProductSoap", sales: 76, revenue: 30400 },
  ] satisfies { label: MessageKey; sales: number; revenue: number }[],
  tenders: [
    { label: "demoTenderCash", share: 54 },
    { label: "demoTenderMobile", share: 31 },
    { label: "demoTenderBank", share: 15 },
  ] satisfies { label: MessageKey; share: number }[],
};

export const demoStorefront = {
  products: [
    { name: "demoProductRice", price: 1250, badge: "demoPopular" },
    { name: "demoProductTea", price: 600, badge: "demoPopular" },
    { name: "demoProductOil", price: 980, badge: "demoNewItem" },
  ] satisfies { name: MessageKey; price: number; badge: MessageKey }[],
  checklist: [
    { label: "demoStorefrontProfile", complete: true },
    { label: "demoStorefrontCatalog", complete: true },
    { label: "demoStorefrontDelivery", complete: false },
    { label: "demoStorefrontDomain", complete: false },
  ] satisfies { label: MessageKey; complete: boolean }[],
};

export const demoBilling = {
  metrics: [
    { label: "demoMonthlyPlan", value: 1200, format: "money", change: 0, trend: "neutral" },
    { label: "demoNextInvoice", value: 1200, format: "money", change: 0, trend: "neutral" },
    { label: "demoInvoicesDue", value: 1, format: "number", change: 0, trend: "neutral" },
  ] satisfies DemoMetric[],
  invoices: [
    { id: "INV-2027-0012", period: "Jan 2027", issued: "Jan 01, 2027", due: "Jan 08, 2027", amount: 1200, status: "due" },
    { id: "INV-2026-0011", period: "Dec 2026", issued: "Dec 01, 2026", due: "Dec 08, 2026", amount: 1200, status: "paid" },
    { id: "INV-2026-0010", period: "Nov 2026", issued: "Nov 01, 2026", due: "Nov 08, 2026", amount: 1200, status: "paid" },
  ] satisfies { id: string; period: string; issued: string; due: string; amount: number; status: "due" | "paid" }[],
};

export const demoSettings = [
  {
    title: "demoProfileSettings",
    fields: [
      { label: "demoPublicShopName", value: "demoConfiguredFromAppName" },
      { label: "demoShopCategory", value: "demoCategoryGrocery" },
      { label: "demoCurrency", value: "demoCurrencyValue" },
      { label: "demoTimezone", value: "demoTimezoneValue" },
    ],
  },
  {
    title: "demoOperationsSettings",
    fields: [
      { label: "demoDefaultLanguage", value: "demoLanguageBanglaEnglish" },
      { label: "demoTaxSetting", value: "demoTaxInclusive" },
      { label: "demoReceiptSetting", value: "demoReceiptSettingValue" },
      { label: "demoLowStockSetting", value: "demoLowStockSettingValue" },
    ],
  },
] satisfies { title: MessageKey; fields: { label: MessageKey; value: MessageKey | "demoConfiguredFromAppName" }[] }[];
