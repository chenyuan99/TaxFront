// CommonJS bridge for server deployments; works without synchronous require(ESM).
exports.loadTaxCore = async () => (await import("./node.mjs")).loadTaxCore();
exports.loadSDK = () => import("./node.mjs");

// CommonJS synchronous money parsing requires Node 22.12+ (the Functions runtime).
exports.dollarCents = value => require("./index.mjs").dollarCents(value);
exports.dollarsToCents = exports.dollarCents;
