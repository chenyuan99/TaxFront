# Design

Pin Tax-Calculator 6.9.1 and verify its PyPI wheel SHA-256. Use the upstream current-law Policy object and SchXYZ rate-schedule function, and Calculator on synthetic Records for wage-only return components and separate Schedule SE comparisons. Do not copy upstream code or consume real taxpayer datasets.

The Python driver generates identical TSV input for two independent adapters (a dependency-free native Rust binary and a Node adapter loading compiled WASM). Compare both outputs to the oracle, and require exact native/WASM parity. Whole-dollar schedule cases avoid binary floating point half-cent ties. Ordinary rate tax, deductions, taxable income and wage-only AGI must exactly match cents. SE and its deductible half may differ by at most one cent because TaxFront rounds each component separately while the oracle aggregates floats. The wage-base amount must match exactly. Missing, duplicate or extra cases fail. The build artifact and native executable paths are fixed relative to the harness; CLI-supplied paths are not accepted.

2027 is outside the first reference gate because Tax-Calculator 6.9.1 was released before the final 2027 TaxFront sources; existing 2027 native/WASM tests remain intact. No automatic rule overwrite or widening tolerance on failure. Resolve discrepancy with official year-specific sources.

The harness lives outside the immutable package include paths. Its CI job has read-only contents permission, no registry credentials or deployment and pins the upstream wheel; transitive Python dependencies are resolved by pip and recorded in logs.
