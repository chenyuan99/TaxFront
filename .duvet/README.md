# Filing requirement traceability pilot

Duvet reads the four requirements in [the accepted filing specification](../openspec/specs/tax-filing/spec.md). Comments beside an implementation or test cite the requirement heading and quote its normative sentence. Keep proposals and archived changes out of the report to avoid duplicate requirements.

To inspect a PR, download the **openspec-traceability** artifact from the **OpenSpec traceability pilot** workflow and open `index.html`. The accompanying `snapshot.txt` provides a text view. Locally, install `cargo install --locked --version '=0.4.2' duvet`, run `mkdir -p duvet-report && duvet report` from the repository root, and open `duvet-report/index.html`.

| Requirement | Evidence to inspect |
| --- | --- |
| Profile-based federal form guidance | Saved-year and residency routing and its mounted component test |
| Countable presence days | Profile day-count calculation and its mounted threshold-boundary test |
| Document extraction and combined analysis | The extraction flow and combined callable, with separate tests for accepted fields and the client’s single request for both reports |
| Cross-form checklist | Evidence-based checks and regression covering matching-year source attribution |

A test citation identifies an assertion to review. The existing frontend and Functions suites still run the tests. Coverage is at the requirement level; reviewers also need to check the individual WHEN/THEN scenarios.

**Try the negative control:** In a disposable checkout, save a copy of the snapshot. Remove only the three Duvet comment lines above the saved-profile test in `frontend/src/components/TaxForms.test.tsx`, rerun `duvet report`, and compare the snapshots. The requirement should retain its implementation link and lose its test link. The [pilot CI experiment](https://github.com/chenyuan99/TaxFront/actions/runs/47874151329) changed the saved-profile requirement from `TEXT[!MUST,implementation,test]` to `TEXT[!MUST,implementation]`. To repeat it in Actions after merging, run **OpenSpec traceability pilot** manually and enable the scratch experiment. Regular PR runs generate fresh artifacts with `duvet report --ci=false`; they do not compare against a committed snapshot baseline.
