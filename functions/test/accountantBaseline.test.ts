import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Firestore } from "firebase-admin/firestore";
import { beforeEach, expect, it, vi } from "vitest";
import { runAuditorAgent } from "../src/flows/auditor";
import { readAgentInput } from "../src/agentInput";
import {
  ACCOUNTANT_BASELINE, buildAccountantBaseline, runAccountantAgent, runAccountantBaseline,
} from "../src/flows/accountant";

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("../src/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/ai")>(),
  getAI: () => ({ generate, defineTool: (_config: unknown, handler: unknown) => handler }),
}));
vi.mock("../src/prompts", () => ({
  loadPrompt: (name: string) => readFileSync(resolve(__dirname, "../prompts", name + ".md"), "utf8"),
}));

const template = readFileSync(resolve(__dirname, "../../tests/taxcalcbench/prompts/benchmark/ty25-us.txt"), "utf8");
const input = {
  remainingDataJson: JSON.stringify({ example: "$& $1 {{PDF_FILENAME}}" }),
  pdfs: [{ name: "w2.pdf", base64: "Vw==" }, { name: "1040.pdf", base64: "QQ==" }],
};

beforeEach(() => generate.mockReset().mockResolvedValue({
  text: "response",
  output: { summary: "Overview", findings: [], actions: [], limitations: ["Sample"], disclaimer: "Verify." },
}));

it("uses the pinned federal template, exact questionnaire and matching PDF order", async () => {
  expect(ACCOUNTANT_BASELINE.name).toBe("ty25-us");
  const request = buildAccountantBaseline(template, input);
  expect(generate).not.toHaveBeenCalled();
  expect(request).toEqual({
    model: "googleai/gemini-4-carbon",
    prompt: [
      { text: template.replace("{{PDF_FILENAME}}", "1040.pdf\n- w2.pdf")
        .replace("{{REMAINING_DATA_JSON}}", () => input.remainingDataJson) },
      { media: { contentType: "application/pdf", url: "data:application/pdf;base64,QQ==" } },
      { media: { contentType: "application/pdf", url: "data:application/pdf;base64,Vw==" } },
    ],
  });
  await expect(runAccountantBaseline(request)).resolves.toMatchObject({ text: "response", servedModel: null });
  expect(generate).toHaveBeenCalledExactlyOnceWith(request);
});

it("fails closed on changed prompts, invalid inputs and empty responses", async () => {
  expect(() => buildAccountantBaseline(template + "!", input)).toThrow("template");
  expect(() => buildAccountantBaseline(template, { ...input, remainingDataJson: "null" })).toThrow();
  for (const pdfs of [[], [input.pdfs[0], input.pdfs[0]], [{ name: "output.xml", base64: "QQ==" }]]) {
    expect(() => buildAccountantBaseline(template, { ...input, pdfs })).toThrow("PDF");
  }
  expect(generate).not.toHaveBeenCalled();
  generate.mockResolvedValueOnce({ text: " " });
  await expect(runAccountantBaseline(buildAccountantBaseline(template, input))).rejects.toThrow("Empty");
});

it("keeps a benchmark flag out of authenticated preparation requests", async () => {
  const caller = readAgentInput({ userId: "u", taxYear: 2025, filingStatus: "joint", baseline: "ty25-us" }, "accountant");
  expect(caller).not.toHaveProperty("baseline");
  await runAccountantAgent({} as Firestore, caller);
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({
    model: "googleai/gemini-4-carbon",
    context: { auth: { uid: "u" } },
    system: expect.stringContaining("TaxFront Accountant"),
    prompt: expect.stringContaining("Filing status: joint"),
    tools: expect.any(Array),
    maxTurns: 5,
  }));
  expect(generate.mock.calls[0][0].system).toContain("Only analyze 2025 documents");
  expect(generate.mock.calls[0][0].prompt).toContain("Tax year: 2025");
  expect(generate.mock.calls[0][0].tools).toHaveLength(8);
  expect(generate.mock.calls[0][0].system).not.toContain("audit-techniques-guides-atgs");
});

it("only forwards generation time, model version and token counters with the answer", async () => {
  generate.mockResolvedValueOnce({
    text: "answer",
    custom: { modelVersion: "gemini-3.5-flash-lite", candidates: ["sensitive"] },
    usage: { inputTokens: 20, outputTokens: 4, thoughtsTokens: 3, totalTokens: 27, other: "private" },
  });
  const result = await runAccountantBaseline(buildAccountantBaseline(template, input));
  expect(result).toEqual({
    text: "answer", servedModel: "gemini-3.5-flash-lite", latencyMs: expect.any(Number),
    usage: { inputTokens: 20, outputTokens: 4, thoughtsTokens: 3, cachedContentTokens: null, totalTokens: 27 },
  });
  expect(result.latencyMs).toBeGreaterThanOrEqual(0);
});

it("runs the authenticated Auditor with Carbon and its existing tools", async () => {
  const db = {
    collection: () => ({
      where: () => ({ get: async () => ({ docs: [] }) }),
      doc: () => ({ get: async () => ({ data: () => undefined }) }),
    }),
  } as unknown as Firestore;
  const input = readAgentInput({ userId: "u", taxYear: 2025, model: "untrusted" }, "auditor");
  const result = await runAuditorAgent(db, input);
  expect(result.report.checklist?.taxYear).toBe(2025);
  expect(generate.mock.calls[0][0].prompt).toContain("taxYear 2025");
  expect(generate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    model: "googleai/gemini-4-carbon",
    context: { auth: { uid: "u" } },
    system: expect.stringContaining("TaxFront Auditor"),
    tools: expect.arrayContaining([expect.any(Function)]),
    maxTurns: 5,
  }));
  const { system } = generate.mock.calls[0][0];
  expect(system).toContain("https://www.irs.gov/businesses/small-businesses-self-employed/audit-techniques-guides-atgs");
  for (const publication of [5992, 5495, 5558, 5550]) {
    expect(system).toContain(`https://www.irs.gov/pub/irs-pdf/p${publication}.pdf`);
  }
  expect(system).toContain("only when a specific 2025 document establishes relevance");
  expect(system).toContain("Otherwise omit the guide");
  expect(system).toContain("Never add a trigger or change the tool score or tier");
});
