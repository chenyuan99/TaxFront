// The benchmark fixture package owns its pinned dependencies and data.
const { createRequire } = require("node:module");
const { join } = require("node:path");
const root = join(__dirname, "../../tests/taxcalcbench");
module.exports = { root, fromBenchmark: createRequire(join(root, "package.json")) };
