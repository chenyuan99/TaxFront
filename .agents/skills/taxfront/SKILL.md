---
name: taxfront
description: Use TaxFront for US ordinary federal, New Jersey and self-employment estimates, scenario comparisons, Accountant and Auditor reviews of estimates, or read-only income summaries and document inventories from the user's connected TaxFront account.
---

# TaxFront

Use the connected TaxFront MCP tools. For setup or an unavailable tool, see [connection instructions](references/connect.md). Never claim a calculation or account lookup succeeded without its result.

## Choose a workflow

- For one calculation or lookup, answer directly.
- For an Accountant draft, an Auditor check, or a combined review, follow [the review workflow](references/review.md). Run only the requested stages. For both, keep the draft, checks and reconciled result distinct.
- The current assistant performs these roles using Tax Core and optional authorized reads. Do not call TaxFront's cloud agents. When the same model handles both stages, identify the result as self-review.

## Choose the least access needed

- For hypothetical figures, use only the calculator tools. No account connection is necessary. If the user prefers offline computation, use the local stdio server. Explain that a remote calculator receives the numeric inputs.
- Read the connected account only when the user asks about their saved TaxFront data. Ask for the tax year if missing. Request only the needed tool. Never ask for a password, Firebase token, SSN, raw file, or account ID.
- Use `list_tax_documents` for form types and statuses. Use `get_tax_summary` for aggregate income and withholding. Neither tool can inspect individual files or prove a form is missing. Explain excluded, truncated, undated or unprocessed coverage. A null total is unavailable, never zero.
- When authorization expires, have the user reconnect through their client's sign-in flow. Do not try another user's account or another data source.

## Calculate with the engine

Use the requested tax year (2024–2027) and the user's stated filing status. Ask about missing material assumptions. Use whole US cents for every field ending in `Cents`. Account fields under `totalsUSD` are already dollars. Convert decimal strings exactly and display final amounts in USD.

| Question | Tool | Important distinction |
| --- | --- | --- |
| Standard deduction | `base_deduction` | Base only. Confirm eligibility separately. |
| Ordinary federal tax | `ordinary_tax` | Use federal taxable income after deductions. |
| New Jersey tax | `nj_income_tax` | Use NJ taxable income. |
| Schedule SE | `self_employment` | Use net profit and covered wages per person. |
| Federal estimate | `estimate_federal_return` | Confirm wages, other ordinary income, SE inputs, adjustments and deduction choice. Include payments only when provided. |
| Two federal estimates | `compare_tax_scenarios` | Supply complete baseline and proposed inputs. Report proposed minus baseline. |

For two taxable-income figures alone, call the applicable rate tool twice. Never equate gross receipts with net profit, extracted totals with taxable income, or withholding with liability. Confirm each mapping before reusing account figures. Keep optional payments absent if unknown. Use `confirmed_base_standard` only after the user confirms it applies.

Report the year, inputs that matter, estimate, and relevant limitations. For excluded credits, special rates or unsupported years, state what remains unresolved. Do not prepare a filing, upload documents, change the account or invoke hosted agents.
