import {
  Prisma,
  SaleStatus,
  TenderMethod,
  TenderStatus,
} from "@/generated/prisma/client";

export const saleSelect = {
  id: true,
  receiptNumber: true,
  status: true,
  currency: true,
  subtotalMinor: true,
  discountMinor: true,
  taxMinor: true,
  totalMinor: true,
  businessDate: true,
  createdAt: true,
  lines: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      productName: true,
      variantLabel: true,
      sku: true,
      unit: true,
      quantity: true,
      unitPriceMinor: true,
      costMinor: true,
      taxRateBps: true,
      taxMinor: true,
      lineTotalMinor: true,
    },
  },
  tenders: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      method: true,
      status: true,
      amountMinor: true,
      reference: true,
    },
  },
} as const satisfies Prisma.SaleSelect;

export function serializeSale<T extends {
  id: string;
  receiptNumber: string;
  status: SaleStatus;
  currency: string;
  subtotalMinor: bigint;
  discountMinor: bigint;
  taxMinor: bigint;
  totalMinor: bigint;
  businessDate: string;
  createdAt: Date;
  lines: {
    id: string;
    productName: string;
    variantLabel: string;
    sku: string | null;
    unit: string;
    quantity: Prisma.Decimal;
    unitPriceMinor: bigint;
    costMinor: bigint;
    taxRateBps: number;
    taxMinor: bigint;
    lineTotalMinor: bigint;
  }[];
  tenders: {
    id: string;
    method: TenderMethod;
    status: TenderStatus;
    amountMinor: bigint;
    reference: string | null;
  }[];
}>(sale: T) {
  return {
    ...sale,
    subtotalMinor: sale.subtotalMinor.toString(),
    discountMinor: sale.discountMinor.toString(),
    taxMinor: sale.taxMinor.toString(),
    totalMinor: sale.totalMinor.toString(),
    lines: sale.lines.map((line) => ({
      ...line,
      quantity: line.quantity.toString(),
      unitPriceMinor: line.unitPriceMinor.toString(),
      costMinor: line.costMinor.toString(),
      taxMinor: line.taxMinor.toString(),
      lineTotalMinor: line.lineTotalMinor.toString(),
    })),
    tenders: sale.tenders.map((tender) => ({
      ...tender,
      amountMinor: tender.amountMinor.toString(),
    })),
  };
}
