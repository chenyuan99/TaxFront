# TaxFront contributor instructions

These instructions apply throughout this repository.

## Use OpenSpec for behavior changes

- Before editing, read the relevant accepted requirements in [openspec/specs](openspec/specs/) and check [openspec/changes](openspec/changes/) for work already in progress.
- For new or changed behavior, create or update the matching change proposal, spec delta, and tasks. Describe the observable outcome with a requirement and concrete WHEN/THEN scenarios. For a bug fix that restores specified behavior, use the existing scenario and add a regression test if coverage is missing.
- Implement the scenarios through the normal application entry points. Run the relevant tests and `openspec validate <change-id> --strict` for changed proposals or `openspec validate <spec-id> --strict` for changed accepted specs. When archiving a completed change, reconcile its delta with the accepted spec.
- Documentation-only edits and behavior-preserving refactors can use the existing requirements.

## Maintain Duvet traceability

- For an accepted requirement covered by [.duvet/config.toml](.duvet/config.toml), keep citations beside the implementing code and the test that asserts the behavior. The pilot currently tracks [the accepted filing spec](openspec/specs/tax-filing/spec.md). Cite the canonical heading and quote its requirement sentence exactly. Use `//= type=test` on test citations. See [the pilot guide](.duvet/README.md) for working examples and setup.
- When a requirement is renamed, reworded, or moved, update its citations in the same change. When a proposal becomes an accepted requirement in a tracked spec, add the citations then. Leave genuine gaps visible and identify missing evidence in the PR.
- For changes affecting those links, run `mkdir -p duvet-report && duvet report --ci=false` from the repository root or inspect the **openspec-traceability** artifact from the PR workflow. Check that each affected link points to the intended code and assertion. The report is advisory during the pilot; passing tests supply execution evidence.

In the PR description, identify the affected OpenSpec change or requirement, report the validation and test results, and summarize any Duvet coverage changes or gaps.

## Resolve SonarQube findings

- Fix all open SonarQube issues reported for the PR, including findings below the quality gate threshold. Check the issue list on the latest analyzed commit before requesting approval.
- Review each security hotspot in context. Fix unsafe code and record the evidence for any hotspot that needs a maintainer’s review. Keep unresolved findings visible in the PR.
- Run the affected tests and check the SonarQube reanalysis after pushing fixes. For a repository-wide cleanup, check the full `main` issue and hotspot lists again after merge before closing the tracking issue.
