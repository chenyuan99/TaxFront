# Filing requirement traceability pilot

Duvet reads the four requirements in [the accepted filing specification](../openspec/specs/tax-filing/spec.md). Comments beside an implementation or test cite the requirement heading and quote its normative sentence. Keep proposals and archived changes out of the report to avoid duplicate requirements.

The **OpenSpec traceability pilot** workflow validates the accepted spec and generates a fresh report. Missing implementation or test citations appear in the job summary for review. They are advisory. Invalid specs and report errors such as stale quotes fail their respective jobs. Download the **openspec-traceability** artifact and open `index.html` to inspect individual links.

To reproduce the checks locally, use OpenSpec 2.4.2 with Node 22.20+, Duvet 0.4.2 (`cargo install --locked --version '=0.4.2' duvet`) and Python 3.9+. Run from the repository root.

```sh
openspec validate tax-filing --strict
mkdir -p duvet-report && duvet report --ci=false
python3 .duvet/summary.py < duvet-report/snapshot.txt
```

Keep `--ci=false` even on CI. With snapshot output enabled, Duvet 0.4.2 in CI mode compares against an existing snapshot instead of checking citation roles. The pilot has no committed baseline. Both `duvet-report/` and the extracted requirements under `.duvet/requirements/` are generated locally and ignored.

| Requirement | Evidence to inspect |
| --- | --- |
| Profile-based federal form guidance | Saved-year and residency routing and its mounted component test |
| Countable presence days | Profile day-count calculation and its mounted threshold-boundary test |
| Document extraction and combined analysis | The extraction flow and combined callable, with separate tests for accepted fields and the client’s single request for both reports |
| Cross-form checklist | Evidence-based checks and regression covering matching-year source attribution |

A test citation identifies an assertion to review. Run the relevant frontend, Functions and extension tests separately. The snapshot records roles on the requirement text. Removing one of several tests citing the same sentence can leave it unchanged. Review the linked assertions against each WHEN/THEN scenario.

**Try the negative control** in a disposable checkout. Remove only the three Duvet comment lines above the saved-profile test in `frontend/src/components/TaxForms.test.tsx` and rerun the commands above. The summary should say “Profile-based federal form guidance — missing test”. The [pilot CI experiment](https://github.com/chenyuan99/TaxFront/actions/runs/47874151329) changed that requirement from `TEXT[!MUST,implementation,test]` to `TEXT[!MUST,implementation]`. To repeat it in Actions, run **OpenSpec traceability pilot** manually and enable the scratch experiment.
