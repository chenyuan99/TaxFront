## Decisions

Capture only the displayed calculation components, active input recap, scope and context of a valid review. Reuse the Rust/WASM-backed worksheet summary, exact bigint money formatting and existing reviewed input groups. Keep the baseline in the worksheet component so it survives editing and is discarded on route unmount. Reset and successful restore clear it explicitly. A failed import or canceled reset cannot replace it.

Match rows by their stable review labels. Tax changes are current minus baseline. An absent component is distinct from a measured zero. When jurisdiction coverage changes, display both totals and withhold their delta. Federal payments minus included federal tax is a signed scoped payment position.
