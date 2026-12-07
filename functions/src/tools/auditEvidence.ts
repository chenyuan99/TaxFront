import { FIELD_ALIASES } from "../semantic/taxFields";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasMoney(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string") return false;
  const amount = value.trim();
  return /^-?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(amount)
    && Number.isFinite(Number(amount.replace(/[$,]/g, "")));
}

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function missingW2Evidence(data: Record<string, unknown>): string[] {
  const fields = [
    { field: "wages", aliases: FIELD_ALIASES.wages, valid: hasMoney },
    { field: "federal_tax_withheld", aliases: FIELD_ALIASES.federalWithheld, valid: hasMoney },
    { field: "employer_ein", aliases: FIELD_ALIASES.employerEin, valid: hasText },
  ];
  // First non-null alias wins, matching income and withholding aggregation.
  return fields.filter(({ aliases, valid }) =>
    !valid(aliases.map(alias => data[alias]).find(value => value != null))
  ).map(({ field }) => field);
}

/** Separate Schedule B threshold tests; not a complete filing determination. */
export function scheduleBThreshold(interest: number, ordinaryDividends: number): boolean {
  return interest > 1500 || ordinaryDividends > 1500;
}

const SEVERITY_WEIGHTS = { HIGH: 30, MEDIUM: 15, LOW: 5, INFO: 0 } as const;
type Severity = keyof typeof SEVERITY_WEIGHTS;

function isSeverity(value: unknown): value is Severity {
  return value === "HIGH" || value === "MEDIUM" || value === "LOW" || value === "INFO";
}

function readSeverityList(value: unknown): Severity[] | null {
  if (!Array.isArray(value)) return null;
  const result: Severity[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isSeverity(item.severity)) return null;
    result.push(item.severity);
  }
  return result;
}

function readGroupSeverities(group: unknown): Severity[] | null {
  if (!isRecord(group) || (group.status !== undefined && group.status !== "ok")) return null;
  if (group.triggers === undefined && group.findings === undefined) return null;
  const triggers = readSeverityList(group.triggers === undefined ? [] : group.triggers);
  const findings = readSeverityList(group.findings === undefined ? [] : group.findings);
  return triggers === null || findings === null ? null : [...triggers, ...findings];
}

/** Accept explicit findings/triggers arrays or an array of tool result objects. */
export function readReviewSeverities(value: unknown): Severity[] | null {
  const groups = Array.isArray(value) ? value : [value];
  const result: Severity[] = [];
  for (const group of groups) {
    const severities = readGroupSeverities(group);
    if (severities === null) return null;
    for (const severity of severities) result.push(severity);
  }
  return result;
}

export function scoreReviewSeverities(severities: Severity[]) {
  const score = severities.reduce((sum, severity) => sum + SEVERITY_WEIGHTS[severity], 0);
  let tier: string, recommendation: string;
  if (score === 0) { tier = "LOW"; recommendation = "No weighted review items in the supplied findings. This does not establish return completeness or compliance."; }
  else if (score <= 20) { tier = "LOW"; recommendation = "Review the supplied documentation items."; }
  else if (score <= 50) { tier = "MODERATE"; recommendation = "Review medium-priority items and organize supporting documentation."; }
  else if (score <= 90) { tier = "ELEVATED"; recommendation = "Prioritize the supplied review items; consider assistance from a tax professional."; }
  else { tier = "HIGH"; recommendation = "Prioritize high-priority documentation items and consider professional tax review."; }
  return {
    riskScore: score,
    riskTier: tier,
    triggerSummary: {
      highSeverity: severities.filter(severity => severity === "HIGH").length,
      mediumSeverity: severities.filter(severity => severity === "MEDIUM").length,
      lowSeverity: severities.filter(severity => severity === "LOW" || severity === "INFO").length,
      total: severities.length,
    },
    recommendation,
    disclaimer: "TaxFront review-priority heuristic for supplied findings only. Not an IRS DIF score, audit probability, or compliance determination.",
  };
}
