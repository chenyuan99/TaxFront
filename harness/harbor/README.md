# TaxFront Harbor pilot

These ten hand-written synthetic tasks test the packaged local skill. No taxpayer files, TaxCalcBench inputs, model keys, ClawHub account or hosted agents are used.

| Tasks | What a submission must get right |
| --- | --- |
| federal-joint, payment-gap | Year, status, integer cents and direction of a payment comparison |
| se-wage-cap, nj-taxable | Covered wages near the cap and jurisdiction-specific taxable income |
| audit-dollar | A one-dollar discrepancy and its sign |
| missing-wages, private-summary | Missing inputs and unavailable document evidence versus zero |
| preview-only, select-year, migrate-draft | Limited preview, explicit non-active year and v1 migration with blanks |

## Reproduce

Use Node 26, Python 3.12 in a virtual environment, Docker with Compose v2, bash and unzip. From the repository root run

```sh
python -m pip install --only-binary=:all: 'harbor==0.31.0'
npm ci --prefix frontend --ignore-scripts --no-audit --no-fund
npm ci --prefix mcp --ignore-scripts --no-audit --no-fund
bash mcp/package.sh
bash harness/harbor/validate.sh
```

Dependencies and the base image need network access during setup. The tasks have no network access at runtime. The workflow builds from the PR checkout, without publishing or fetching a registry copy.

To inspect the generated [Harbor tasks](https://docs.harborframework.com/tasks/overview) or check them without Docker, use a fresh directory after packaging

```sh
work=$(mktemp -d)
unzip -q dist/taxfront-skill.zip -d "$work"
node harness/harbor/build.mjs "$work/taxfront" "$work/tasks"
node harness/harbor/check.mjs "$work/tasks"
```

## Interpret the controls

The environment receives only the packaged skill and optional synthetic input. Harbor registers the skill directory and stdio command for compatible agents. Oracle uses those same CLI or MCP entry points directly. Expected outputs are fixed regression fixtures in cases.mjs, kept out of the Docker build context. Review any changes to amounts or schemas independently before updating them.

Local checks reject missing, malformed and plausible wrong answers and extra files per task and modified inputs where applicable. Harbor runs one Oracle and one Nop trial per task. The final check requires the exact task set in each job, no exceptions and rewards of 1 and 0 respectively. The runner removes its temporary directory after validation.

This measures task solvability and verifier behavior. It does not measure model accuracy, independent tax correctness, or native skill discovery. The verifier checks final files only. It cannot establish which steps an agent took or whether it disclosed data in a conversation.
