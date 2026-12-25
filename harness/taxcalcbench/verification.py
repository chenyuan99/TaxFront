"""Local TY25 comparisons. Neither the reference XML nor the draft enters this module."""

import json
import math
import os
import re
import subprocess
from time import monotonic

import accountant as bench

STATUS = {
    "single": "single",
    "head_of_household": "head_of_household",
    "married_jointly": "married_filing_jointly",
    "married_separately": "married_filing_separately",
    "qualifying_widower": "qualifying_surviving_spouse",
}
LABELS = {label: label.split(":")[0][5:] for label in bench.FIELDS
          if label.startswith(("Line 12e:", "Line 15:", "Line 16:"))}
MONEY = re.compile(r"\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.00?)?", re.ASCII)
MAX_DOLLARS = (2**53 - 1) // 100


def proposal_lines(text):
    amounts = {}
    for row in text.splitlines():
        parts = [p.strip() for p in row.split("|")]
        key = LABELS.get(parts[0])
        if key is None:
            continue
        if key in amounts or len(parts) != 3 or not MONEY.fullmatch(parts[-1]):
            raise ValueError("Invalid or ambiguous line")
        amount = int(parts[-1].removeprefix("$").replace(",", "").split(".")[0])
        if amount > MAX_DOLLARS:
            raise ValueError("Unsupported amount")
        amounts[key] = amount
    if amounts.keys() != {"12e", "15", "16"}:
        raise ValueError("Missing line")
    return amounts


def calculate(status, taxable_income):
    # Only two allowlisted inputs cross this boundary. No credentials or model.
    result = subprocess.run(["node", str(bench.HARNESS / "paired.cjs"), "--calculate"],
                            input=json.dumps({"filingStatus": status, "taxableIncome": taxable_income}),
                            env={"PATH": os.environ["PATH"]}, capture_output=True,
                            text=True, check=True, timeout=30)
    output = json.loads(result.stdout)
    if not isinstance(output, dict) or output.get("taxYear") != 2025:
        raise ValueError("Wrong calculator response")
    values = [output["base"], output["estimate"]]
    if any(type(v) not in (float, int) or not 0 <= v <= MAX_DOLLARS for v in values):
        raise ValueError("Invalid calculator response")
    return [math.floor(v + 0.5) for v in values]


def verify(source, review, stage):
    start = monotonic()
    check = {"status": "invalid_input"}
    stage["verification"] = check
    try:
        questionnaire = json.loads(source.get("source", source)["remainingDataJson"])
        status = STATUS[questionnaire["input"]["return_data"]["irs1040"]["filing_status"]["value"]]
        lines = proposal_lines(review)
        check["status"] = "calculator_error"
        base, ordinary = calculate(status, lines["15"])
        check.update(status="completed", baseMatches=lines["12e"] == base,
                     ordinaryMatches=lines["16"] == ordinary)
        # Amounts are transient evidence for reconciliation, never report fields.
        return {"taxYear": 2025, "baseDeduction": base, "ordinaryTax": ordinary,
                "baseMatches": check["baseMatches"], "ordinaryMatches": check["ordinaryMatches"]}
    except (KeyError, ValueError, TypeError, OSError, subprocess.SubprocessError):
        stage["failure"] = "verification_" + check["status"]
        return None
    finally:
        check["latencyMs"] = round((monotonic() - start) * 1000)
        stage["latencyMs"] += check["latencyMs"]
