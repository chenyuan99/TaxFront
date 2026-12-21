"""Post-grade diagnostics for TY2025 Form 1040. Never emit values or model prose."""

from collections import Counter
from pathlib import Path

# Only these unscored amounts may provide evidence. Never inspect identity,
# account, signature or free-text fields. The prompt supplies exact labels.
_SUPPORT_TAGS = {
    "1z": "WagesSalariesAndTipsAmt",
    "2b": "TaxableInterestAmt", "3b": "OrdinaryDividendsAmt",
    "4b": "TaxableIRAAmt", "5b": "TotalTaxablePensionsAmt",
    "6b": "TaxableSocSecAmt", "7a": "CapitalGainLossAmt",
    "8": "TotalAdditionalIncomeAmt", "11b": "AdjustedGrossIncomeAmt",
    "13a": "QualifiedBusinessIncomeDedAmt", "13b": "TotalAdditionalDeductionsAmt",
    "14": "TotalDeductionsAmt", "17": "AdditionalTaxAmt",
    "18": "TotalTaxBeforeCrAndOthTaxesAmt", "20": "TotalNonrefundableCreditsAmt",
    "21": "TotalCreditsAmt", "22": "TaxLessCreditsAmt", "23": "TotalOtherTaxesAmt",
    "25a": "FormW2WithheldTaxAmt", "25b": "Form1099WithheldTaxAmt",
    "25c": "TaxWithheldOtherAmt",
}


def number(label):
    return label.split(":", 1)[0].removeprefix("Line ")


def support_fields():
    template = Path(__file__).parent / "prompts/benchmark/ty25-us.txt"
    labels = [line.split("|")[0].strip() for line in template.read_text().splitlines()
              if line.startswith("Line ")]
    return {label: _SUPPORT_TAGS[number(label)] for label in labels if number(label) in _SUPPORT_TAGS}


SUPPORT = support_fields()


def subtract(a, b):
    return a - b


def positive_difference(a, b):
    return max(0, a - b)


def add(*values):
    return sum(values)


# Check only identities printed on the form. Both sides are validated against
# the key before inferring propagation. Do not assume refund == overpayment.
EQUATIONS = {
    "9": (add, ("1z", "2b", "3b", "4b", "5b", "6b", "7a", "8")),
    "11a": (subtract, ("9", "10")),
    "11b": (add, ("11a",)),
    "14": (add, ("12e", "13a", "13b")),
    "15": (positive_difference, ("11b", "14")),
    "18": (add, ("16", "17")),
    "21": (add, ("19", "20")),
    "22": (positive_difference, ("18", "21")),
    "24": (add, ("22", "23")),
    "25d": (add, ("25a", "25b", "25c")),
    "33": (add, ("25d", "26", "32")),
    "34": (positive_difference, ("33", "24")),
    "37": (positive_difference, ("24", "33")),
}

# Review routes only. A final form cannot prove how a model read a PDF or
# interpreted a rule. Avoid blaming a rule when an upstream input is wrong.
SOURCE_LINES = {"1a", "25a", "25b", "25c", "26"}
RULE_CHECKS = {
    "12e": ("deduction_choice", ("11a",)),
    "16": ("tax_method", ("15",)),
    "19": ("credit_eligibility", ("11a", "18")),
    "27a": ("credit_eligibility", ("1a", "11a")),
    "28": ("credit_eligibility", ("19", "11a")),
    "29": ("credit_eligibility", ("11a",)),
}


def diagnose(line, actual, reference):
    """Return a finding for a mismatch, following only demonstrated dependencies."""
    value, status = actual[line]
    if status != "numeric":
        return {"category": "formatting", "evidence": status}
    if line in EQUATIONS:
        return check_equation(line, actual, reference)
    if line in SOURCE_LINES:
        return {"category": "extraction", "evidence": "check_source_amount", "review": True}
    if line in RULE_CHECKS:
        reason, inputs = RULE_CHECKS[line]
        if all(k in reference and actual[k] == (reference[k], "numeric") for k in inputs):
            return {"category": "reasoning", "evidence": reason, "review": True}
    return {"category": "unknown", "evidence": "insufficient_evidence"}


def usable_operand(parsed, expected):
    # Blank unused fields are allowed. Other zero fallbacks are never evidence.
    value, status = parsed
    return (status == "blank" and expected == 0) or (status == "numeric" and value == int(value))


def check_equation(line, actual, reference):
    operation, parents = EQUATIONS[line]
    if any(k not in reference for k in parents):
        return {"category": "unknown", "evidence": "missing_operands"}
    if operation(*(reference[k] for k in parents)) != reference[line]:
        return {"category": "unknown", "evidence": "reference_equation_mismatch"}

    if not all(usable_operand(actual[k], reference[k]) for k in parents):
        return {"category": "unknown", "evidence": "unusable_operand"}
    reported = actual[line][0]
    if reported != int(reported):
        return {"category": "unknown", "evidence": "fractional_amount"}
    if operation(*(int(actual[k][0]) for k in parents)) != reported:
        return {"category": "calculation", "evidence": "equation_violated"}
    upstream = [k for k in parents if actual[k][0] != reference[k]]
    return {"category": "propagated", "evidence": "equation_reconciles", "from": upstream}


def attribute(rows, parsed, expected):
    actual = {number(label): result for label, result in parsed.items()}
    reference = {number(label): value for label, value in expected.items()}
    findings = {}

    def trace(line):
        if line not in findings:
            finding = diagnose(line, actual, reference)
            findings[line] = finding
            if finding["category"] == "propagated":
                roots = {root for parent in finding["from"] for root in trace(parent)}
                finding["origins"] = sorted(roots)
        return findings[line].get("origins", [line])

    for row in rows:
        if not row["exact"]:
            key = number(row["line"])
            trace(key)
            row["attribution"] = findings[key]
    # Intermediate lines explain scored failures but never add to the 19 targets.
    scored = {number(row["line"]) for row in rows}
    return {k: v for k, v in findings.items() if k not in scored}


def summarize_attribution(runs):
    misses = Counter()
    origins = Counter()
    by_line = Counter()
    origins_by_line = Counter()
    for run in runs:
        findings = dict(run.get("support_findings", {}))
        for row in run["lines"]:
            if row["exact"]:
                continue
            finding = row["attribution"]
            misses[finding["category"]] += 1
            by_line[row["line"]] += 1
            findings[number(row["line"])] = finding
        for line, finding in findings.items():
            if finding["category"] != "propagated":
                origins[finding["category"]] += 1
                origins_by_line[line] += 1
    return {"mismatches": misses, "distinct_origins": origins,
            "by_line": by_line, "origins_by_line": origins_by_line}
