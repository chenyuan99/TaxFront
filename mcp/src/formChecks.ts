import type { FilingStatus, TaxCore } from "@taxfront/core";
import { estimatePreferentialIncomeTax } from "../../frontend/src/services/preferentialIncome";

type TableYear = 2024 | 2025;
type TaxMethod = { kind: "ordinary_table" } | {
  kind: "qualified_dividends_and_capital_gain";
  qualifiedDividendsCents: number;
  scheduleDLine15Cents: number;
  scheduleDLine16Cents: number;
};

// IRS 1040 Tax Tables (2024) and Publication 1040 (2025). Rows are lower-inclusive.
// The first three rows are $0–4, $5–14 and $15–24. The rate is applied to
// each row's midpoint and rounded once to the nearest dollar.
function tableMidpoint(dollars: bigint) {
  if (dollars < 5n) return 250n;
  if (dollars < 15n) return 1000n;
  if (dollars < 25n) return 2000n;
  const width = dollars < 3000n ? 25n : 50n;
  return (dollars / width * width) * 100n + width * 50n;
}

const wholeDollar = (cents: bigint) => (cents + 50n) / 100n * 100n;

export function federalLine16(core: TaxCore, year: TableYear, status: FilingStatus,
  taxableIncomeCents: number, method: TaxMethod) {
  const tableTax = (income: bigint) => {
    const midpoint = tableMidpoint(income / 100n);
    return wholeDollar(core.ordinaryTaxCents(year, status, midpoint));
  };
  const income = BigInt(taxableIncomeCents);
  const scope = { taxYear: year, method: method.kind,
    limitation: "Before credits. Excludes special tax computations, Schedule D Tax Worksheet and other line 16 additions." };
  if (method.kind === "ordinary_table") return { ...scope, taxCents: tableTax(income) };

  // Qualified Dividends and Capital Gain Tax Worksheet, lines 3, 5 and 22–25.
  const eligible = Math.max(0, Math.min(method.scheduleDLine15Cents, method.scheduleDLine16Cents));
  const result = estimatePreferentialIncomeTax(year, status, income,
    BigInt(method.qualifiedDividendsCents), BigInt(eligible), tableTax);
  // Below $100,000 only the 0% and 15% preferential bands can apply.
  return { ...scope, ...result, taxCents: wholeDollar(result.taxCents) };
}

// 2025 NY IT-201-I, line 40, tables 1 and 2. Caps include the upper endpoint.
// Table 2 adds the same increment for each extra person, including beyond seven.
const householdBands = [
  // Federal AGI cap, single, table 2 first person, each additional person (USD).
  [5000, 75, 90, 15], [6000, 60, 75, 15], [7000, 50, 65, 15],
  [20000, 45, 60, 15], [22000, 40, 60, 10], [25000, 40, 50, 10],
  [28000, 20, 40, 5], [32000, 0, 20, 5],
] as const;

export function nyHouseholdCredit(status: Exclude<FilingStatus, "married_filing_separately">,
  federalAgiCents: number, itemC: boolean, dependents: number) {
  const single = status === "single";
  const people = dependents + (status === "married_filing_jointly" ? 2 : 1);
  const band = householdBands.find(([cap]) => federalAgiCents <= cap * 100);
  let credit = 0;
  if (!itemC && band) {
    const [, singleCredit, first, extra] = band;
    credit = single ? singleCredit : first + extra * (people - 1);
  }
  return { taxYear: 2025, table: single ? 1 : 2, ...(!single && { householdCount: people }),
    creditCents: credit * 100, limitation: "IT-201 line 40 only. Sum lines 40–42 on line 43 before flooring line 44 at zero." };
}

// IT-201-I (2025), New York State Tax Table, line 39. The table uses
// $50 row midpoints after the first three rows. Bases are in cents.
// The joint column retains $976.25 at $23,600 (e.g. the first row
// there is $978). The separate rate schedule rounds this base to $976.
const singleBands = [[13900, 60000, 550], [11700, 48400, 525], [8500, 34000, 450]] as const;
const jointBands = [[27900, 120200, 550], [23600, 97625, 525], [17150, 68600, 450]] as const;
const stateBands = {
  single: singleBands,
  married_filing_separately: singleBands,
  married_filing_jointly: jointBands,
  qualifying_surviving_spouse: jointBands,
  head_of_household: [[20900, 90100, 550], [17650, 73000, 525], [12800, 51200, 450]],
} as const;

export function nyTableTax(status: FilingStatus, taxableIncomeCents: number) {
  const dollars = taxableIncomeCents / 100;
  if (dollars < 13) return 0;
  if (dollars < 25) return 100;
  if (dollars < 50) return 200;
  const midpoint = Math.floor(dollars / 50) * 50 + 25;
  const [start, baseCents, basisPoints] = stateBands[status].find(([floor]) => midpoint >= floor) ?? [0, 0, 400];
  const taxUnits = baseCents * 100 + (midpoint - start) * basisPoints;
  return Math.floor((taxUnits + 5000) / 10000) * 100;
}
