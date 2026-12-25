/** Dashboard estimates use the same year range as the pinned tax core. */
export function isSupportedTaxYear(year: unknown): year is number {
  return typeof year === "number" && Number.isInteger(year) && year >= 2024 && year <= 2027;
}

/** Accept the legacy string year, but never a conflicting or undated record. */
export function matchesDocumentYear(doc: { taxYear?: unknown; tax_year?: unknown }, year: number): boolean {
  const values = [doc.taxYear, doc.tax_year].filter(value => value != null);
  return values.length > 0 && values.every(value => value === year || value === String(year));
}
