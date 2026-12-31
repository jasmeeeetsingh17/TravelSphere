/** Quotes a value for CSV. A leading = + - or @ is neutralised so a spreadsheet can't run it as a formula. */
export const csvCell = (value: unknown) => {
    const text = String(value ?? "");
    return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
