# Filing requirement traceability pilot

Duvet reads the four requirements in [the accepted filing specification](../openspec/specs/tax-filing/spec.md). Comments beside an implementation or test cite the requirement heading and quote its normative sentence. Keep proposals and archived changes out of the report to avoid duplicate requirements.

The **OpenSpec traceability pilot** workflow validates the accepted spec and generates a fresh report. Missing implementation or test citations appear in the job summary for review. They are advisory. Invalid specs and report errors such as stale quotes fail their respective jobs. Download the **openspec-traceability** artifact and open `index.html` to inspect individual links.

Use OpenSpec 2.4.2 with Node 22.20+, Duvet 0.4.2 (`cargo install --locked --version '=0.4.2' duvet`), Python 3.11+, Bash, curl and shasum. Run from a clean checkout at the repository root. Start with fresh output directories for each report because old extraction files can survive deleted obligations.

```sh
openspec validate tax-filing --strict
bash .duvet/requirements.sh --test
mkdir -p duvet-report && duvet report --ci=false
python3 .duvet/summary.py < duvet-report/snapshot.txt
```

Keep `--ci=false` even on CI. With snapshot output enabled, Duvet 0.4.2 in CI mode compares against an existing snapshot instead of checking citation roles. The pilot has no snapshot gate. Both `duvet-report/` and the extracted requirements under `.duvet/requirements/` are generated locally and ignored.

## Review extraction separately

For [OpenSpec issue 2200](https://github.com/Fission-AI/OpenSpec/issues/2200), use uppercase SHALL or MUST in the body of each mandatory requirement. Preserve prohibitions, recommendations and permissions. Keep obligations individually testable and review compound sentences manually.

`requirements.sh` checks the registered filing spec using fresh temporary Duvet extraction. Wording and inventory differences produce advisory diagnostics and a CI warning with details in the job summary. Tool, download, digest and malformed input errors fail the step. Adding `--test` also runs disposable controls for matching lowercase quotes and a replacement obligation with the same heading, strength and count.

Review [requirements.jsonl](requirements.jsonl) changes explicitly. Each row records the path and fragment, exact heading, Duvet level and whitespace-normalized quote. To compare a candidate, run

```sh
candidate=$(mktemp)
bash .duvet/requirements.sh --print-inventory > "$candidate" &&
  diff -u .duvet/requirements.jsonl "$candidate"
```

Inspect diagnostics first. Output can be partial on failure. Never redirect into the tracked file or regenerate it automatically. Explain additions, removals, retargeting and strength changes in the PR, edit only reviewed rows and recheck both citation roles.

The [shared checker](https://github.com/chenyuan99/openspec-duvet-skill/blob/8d91799584ea847c46107ff2f5a0abec659eb6f9/skills/openspec-duvet/scripts/check_requirements.py) downloads from GitHub on each run. To upgrade, review the upstream diff and tests, compute `shasum -a 256` on the reviewed file, update the full commit and digest in [requirements.sh](requirements.sh) and this link together, then rerun the checks above. Review the pin and pilot scope independently of any inventory edits.

## Check citation evidence

| Requirement | Evidence to inspect |
| --- | --- |
| Profile-based federal form guidance | Saved-year and residency routing and its mounted component test |
| Countable presence days | Profile day-count calculation and its mounted threshold-boundary test |
| Document extraction and combined analysis | The extraction flow and combined callable, with separate tests for accepted fields and the client’s single request for both reports |
| Cross-form checklist | Evidence-based checks and regression covering matching-year source attribution |

A test citation identifies an assertion to review. Run the relevant frontend, Functions and extension tests separately. The snapshot records roles on the requirement text. Removing one of several tests citing the same sentence can leave it unchanged. Review the linked assertions against each WHEN/THEN scenario.

**Try the negative control** in a disposable checkout. Remove only the three Duvet comment lines above the saved-profile test in `frontend/src/components/TaxForms.test.tsx` and rerun the commands above. The summary should say “Profile-based federal form guidance — missing test”. The [pilot CI experiment](https://github.com/chenyuan99/TaxFront/actions/runs/47874151329) changed that requirement from `TEXT[!MUST,implementation,test]` to `TEXT[!MUST,implementation]`. To repeat it in Actions, run **OpenSpec traceability pilot** manually and enable the scratch experiment.
