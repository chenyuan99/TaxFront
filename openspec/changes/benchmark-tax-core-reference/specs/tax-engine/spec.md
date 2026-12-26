## ADDED Requirements

### Requirement: Comparable performance measurements

TaxFront SHALL benchmark overlapping calculation components against pinned Tax-Calculator reference kernels with the same synthetic inputs.

#### Scenario: Warming and timing
- **WHEN** the benchmark runs
- **THEN** setup and warmup are outside seven timed samples for each target
- **AND** median latency and throughput are reported, without absolute performance assertions on shared runners

#### Scenario: Comparable output
- **WHEN** ordinary rate tax and ordinary SE totals are benchmarked
- **THEN** checksums match across native, WASM and reference targets
- **AND** scalar dispatch, compiled batch loops and the broader Tax-Calculator payroll kernel are identified separately
