export type ExportColumn<T> = {
  header: string;
  value: (row: T) => string | number | null | undefined;
};

export type ExportSheet<T> = {
  name: string;
  columns: ExportColumn<T>[];
  rows: T[];
};

function sanitizeFilename(filename: string) {
  return filename.replace(/[\\/:*?"<>|]+/g, "-").trim();
}

export type AnyExportSheet = {
  name: string;
  columns: ExportColumn<never>[];
  rows: unknown[];
};

export async function exportExcel(
  filename: string,
  inputSheets: AnyExportSheet[],
  singleSheetName = "Data",
) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const list: AnyExportSheet[] =
    inputSheets.length > 0
      ? inputSheets
      : [{ name: singleSheetName, columns: [], rows: [] }];
  for (const sheet of list) {
    const header = sheet.columns.map((column) => column.header);
    const body = sheet.rows.map((row) =>
      sheet.columns.map((column) => {
        const value = column.value(row as never);
        return value === null || value === undefined ? "" : value;
      }),
    );
    const worksheet = XLSX.utils.aoa_to_sheet([header, ...body]);
    const colWidths = sheet.columns.map((column, index) => {
      const longest = Math.max(
        column.header.length,
        ...body.map((line) => String(line[index] ?? "").length),
        10,
      );
      return { wch: Math.min(48, longest + 2) };
    });
    worksheet["!cols"] = colWidths;
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name.slice(0, 31) || singleSheetName);
  }
  XLSX.writeFile(workbook, `${sanitizeFilename(filename)}.xlsx`);
}

export async function exportExcelSmart<T>(
  filename: string,
  columns: ExportColumn<T>[],
  rows: T[],
  sheetName = "Data",
) {
  await exportExcel(filename, [
    {
      name: sheetName,
      columns: columns as ExportColumn<never>[],
      rows: rows as unknown[],
    },
  ]);
}

export async function exportPdf<T>({
  filename,
  title,
  subtitle,
  columns,
  rows,
}: {
  filename: string;
  title: string;
  subtitle?: string;
  columns: ExportColumn<T>[];
  rows: T[];
}) {
  const { jsPDF } = await import("jspdf");
  const autoTableModule = await import("jspdf-autotable");
  const autoTable = autoTableModule.default;
  const landscape = columns.length > 6;
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  doc.setFontSize(16);
  doc.setTextColor(20, 40, 30);
  doc.text(title, 36, 40);
  doc.setFontSize(9);
  doc.setTextColor(100, 115, 105);
  if (subtitle) doc.text(subtitle, 36, 56);
  doc.text(
    `Generated ${new Date().toLocaleString()} · ${rows.length} record(s)`,
    36,
    subtitle ? 69 : 56,
  );
  autoTable(doc, {
    startY: subtitle ? 82 : 70,
    head: [columns.map((column) => column.header)],
    body: rows.map((row) =>
      columns.map((column) => {
        const value = column.value(row);
        return value === null || value === undefined ? "" : String(value);
      }),
    ),
    styles: { fontSize: 8, cellPadding: 4, textColor: [30, 42, 35] },
    headStyles: { fillColor: [23, 107, 82], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 248, 246] },
    margin: { left: 36, right: 36, bottom: 40 },
    didDrawPage: (data) => {
      doc.setFontSize(8);
      doc.setTextColor(130, 142, 134);
      doc.text("General Shop · Operations Platform", 36, doc.internal.pageSize.getHeight() - 22);
      doc.text(
        `Page ${data.pageNumber}`,
        width - 42,
        doc.internal.pageSize.getHeight() - 22,
      );
    },
  });
  doc.save(`${sanitizeFilename(filename)}.pdf`);
}

export async function importSpreadsheetFile(file: File) {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [] as Record<string, string>[];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key.trim(), String(value).trim()]),
    ),
  );
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${sanitizeFilename(filename)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function pickColumn(record: Record<string, string>, keys: string[]) {
  for (const key of keys) {
    const match = Object.keys(record).find(
      (candidate) =>
        candidate.toLowerCase().replace(/[^a-z0-9]/g, "") ===
        key.toLowerCase().replace(/[^a-z0-9]/g, ""),
    );
    if (match && record[match]) return record[match];
  }
  return "";
}
