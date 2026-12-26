# TaxFront evaluation harness

For the packaged local skill, see the [ten-task Harbor pilot](harbor/README.md).
It runs synthetic Oracle and Nop controls without model inference.

The TaxCalcBench Python and Node runners live in [taxcalcbench/](taxcalcbench/).
Run them from the repository root. Both the new paths and the existing
`tests/taxcalcbench/` commands use the same implementation.

## Start offline

Follow the [baseline setup](../tests/taxcalcbench/README.md) for the engine
and pinned inputs. For AI experiments also follow the
[Inspect setup](../tests/taxcalcbench/EXPERIMENT.md#quick-start).
Dependency installs still use the manifests in `tests/taxcalcbench/`.

```sh
# Verify or fetch pinned public inputs and reproduce the TY24 baseline.
python harness/taxcalcbench/fixtures.py
python harness/taxcalcbench/run.py --check

# Run the scripted comparison and preflight a TY25 case without inference.
python harness/taxcalcbench/paired.py
python harness/taxcalcbench/experiment.py --fetch --case ty25-us-001

# Exercise the compatibility entry points and tool tests.
python -m unittest discover -s tests/taxcalcbench
node --test tests/taxcalcbench/*.test.cjs
```

| Task | Entry point under `harness/taxcalcbench/` | Guide |
| --- | --- | --- |
| Federal engine baseline | `run.py` | [TaxCalcBench](../tests/taxcalcbench/README.md) |
| Single Accountant | `accountant.py`, `experiment.py` | [Prompts](../tests/taxcalcbench/prompts/README.md) |
| Paired strategies and verification | `paired.py` | [Experiments](../tests/taxcalcbench/EXPERIMENT.md) |
| Codex, Ollama and Manager studies | `codex_local.py` | [Codex](../tests/taxcalcbench/CODEX.md) |
| Enrolled Agent practice exams | `see.py` | [SEE](../tests/taxcalcbench/SEE.md) |

## Compatibility and data boundaries

- Keep tests, pinned prompts, manifests, baseline data and dependency locks in
  [tests/taxcalcbench](../tests/taxcalcbench/). Existing installs, ignored
  `.cache/` and ignored `results/` directories there remain in use. The
  forwarding files let existing CLI commands and test imports run unchanged.
- Edit runner logic here. Code hashes in new reports refer to the implementation
  in `harness/taxcalcbench/`. Fixture hashes still refer to the original data.
- Use only verified synthetic evaluation inputs. Keep reports and cached data
  out of Git. Retain the [evaluation notice](../tests/taxcalcbench/prompts/CANARY.txt).
  Live flags can send data to a provider and consume plan usage or incur charges.
