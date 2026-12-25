"""Translate verified TY24 questionnaires to the TaxFront federal estimate API."""

import sys
from decimal import Decimal, ROUND_HALF_UP

from fixtures import ADAPTER, check_adapter

check_adapter()
sys.path.insert(0, str(ADAPTER))
from taxcalcbench_pe import corpus, finances, households, lines, scoring  # noqa: E402

STATUS = {"SINGLE": "single", "JOINT": "married_filing_jointly",
          "HEAD_OF_HOUSEHOLD": "head_of_household"}
ORDINARY = (
    "taxable_interest_income", "unemployment_compensation", "taxable_ira_distributions",
    "taxable_pension_income", "ak_permanent_fund_dividend", "non_qualified_dividend_income",
    "qualified_dividend_income",
)
ENGINE_LINES = ("9", "10", "11", "12", "15", "16")


def cents(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def project(household):
    """Keep unsupported components out of scores, including downstream effects."""
    unit = household["tax_unit"]
    filers = [p for p in household["people"] if not p["is_tax_unit_dependent"]]

    def total(*keys):
        return sum(person.get(key, 0) for person in filers for key in keys)

    def any_amount(*keys):
        return any(person.get(key) for person in filers for key in keys)

    blocked = {}

    def exclude(numbers, reason):
        for number in numbers:
            blocked.setdefault(number, reason)

    profits = [(p, p.get("self_employment_income", 0) + p.get("sstb_self_employment_income", 0))
               for p in filers]
    owners = [p for p, profit in profits if profit]
    if len(owners) > 1:
        # The combined net still contributes to total income, but wage bases are individual.
        exclude(("10", "11", "15", "16"), "Multiple Schedule SE earners")
    if any_amount("social_security", "short_term_capital_gains", "long_term_capital_gains"):
        exclude(("9", "11", "15", "16"), "Social Security or Schedule D worksheet")
    if any_amount("self_employed_health_insurance_premiums", "student_loan_interest",
                  "educator_expense"):
        exclude(("10", "11", "15", "16"), "Adjustment eligibility or limits")
    if unit.get("head_is_dependent_elsewhere") or unit.get("spouse_is_dependent_elsewhere"):
        exclude(("12", "15", "16"), "Dependent standard deduction")
    if any(profit > 0 for _, profit in profits):
        exclude(("15", "16"), "Potential qualified business income deduction")
    if any_amount("qualified_dividend_income"):
        exclude(("16",), "Preferential dividend rates")

    return {
        "year": household["year"],
        "filingStatus": STATUS[unit["filing_status"]],
        "wagesCents": cents(total("employment_income") - total("traditional_401k_contributions_desired")),
        "otherOrdinaryIncomeCents": cents(total(*ORDINARY)),
        "netProfitCents": cents(sum(profit for _, profit in profits)),
        "coveredWagesCents": cents(owners[0].get("taxable_earnings_for_social_security", 0))
        if len(owners) == 1 else 0,
        "otherAdjustmentsCents": cents(total("early_withdrawal_penalty")),
        "additionalUnits": sum(int(p["age"] >= 65) + int(p["is_blind"]) for p in filers),
    }, blocked


def prepare(raw):
    household = households.build_household(raw)
    family_limits = households.limitations(raw)
    financial_limits = finances.add_finances(raw, household)
    inputs, blocked = project(household)
    data = finances._values(raw["input"]["return_data"])
    if data.get("will_itemize"):
        blocked.update(dict.fromkeys(("12", "15", "16"), "Itemized deduction"))
    limits = {}
    for line in lines.LINES:
        number = line.number
        reasons = [r for r in family_limits if households.affected_by_limitation(number, r)]
        reasons.extend(r for r in financial_limits if finances.affected_by_limitation(number, r))
        limits[number] = reasons
    return inputs, blocked, limits
