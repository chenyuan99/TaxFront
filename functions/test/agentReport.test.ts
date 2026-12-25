import { beforeEach, expect, it, vi } from "vitest";
import { agentReportSchema } from "../src/agentReport";
import { runAccountant, runAuditor, runFullAnalysis } from "../src/index";

const generate = vi.hoisted(() => vi.fn());
vi.mock("../src/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/ai")>(),
  getAI: () => ({ generate }),
}));
vi.mock("../src/prompts", () => ({ loadPrompt: (name: string) => name }));
vi.mock("firebase-admin/app", () => ({ initializeApp: vi.fn() }));
vi.mock("firebase-admin/firestore", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase-admin/firestore")>(),
  getFirestore: () => ({
    collection: () => ({
      where: () => ({ get: async () => ({ docs: [
        { data: () => ({ name: "sample.pdf", documentType: "1099-INT", taxYear: 2024, extractedData: { interest_income: 1 } }) },
      ] }) }),
      doc: () => ({ get: async () => ({ data: () => ({ residencyTaxYear: 2024, claimsExemptPresenceDays: true }) }) }),
    }),
  }),
}));

const request = {
  auth: { uid: "synthetic" },
  data: { userId: "synthetic", taxYear: 2024, filingStatus: "single" },
} as Parameters<typeof runAccountant.run>[0];

const content = {
  summary: "Sample overview",
  findings: [{ title: "Income", detail: "Check the interest statement." }],
  actions: ["Verify the amounts."],
  limitations: ["Partial records"],
  disclaimer: "Review before filing.",
};

beforeEach(() => {
  generate.mockReset().mockResolvedValue({ output: content, text: "private raw text" });
});

it("renders the single-agent report from validated fields without returning raw text", async () => {
  const result = await runAccountant.run(request);
  expect(generate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    output: { schema: agentReportSchema }, maxTurns: 5,
  }));
  expect(result).toEqual({
    status: "ok", userId: "synthetic",
    report: { schemaVersion: 1, role: "accountant", taxYear: 2024, ...content },
    output: "Sample overview\n\n**Income**\nCheck the interest statement.\n\n" +
      "**Action items**\n1. Verify the amounts.\n\n**Limitations**\n- Partial records\n\nReview before filing.",
  });
});

it("returns server-owned checklist evidence alongside the Auditor's model-generated findings", async () => {
  const result = await runAuditor.run(request);
  expect(result.report).toMatchObject({
    role: "auditor", taxYear: 2024, ...content,
    checklist: { taxYear: 2024, warnings: [
      { form: "Form 8843", documents: [] }, { form: "1099-INT", documents: ["sample.pdf"] },
    ] },
  });
  expect(result.output).toContain("2024 Cross-Form Checklist");
  expect(result.output).toContain("Form 8843 (Tax profile)");
  expect(result.output).toContain("1099-INT (sample.pdf)");
});

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//= type=test
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
it("returns both structured reports and the corresponding strings in one call", async () => {
  generate.mockResolvedValueOnce({ output: { ...content, summary: "Preparation" } });
  const result = await runFullAnalysis.run(request);
  expect(generate).toHaveBeenCalledTimes(2);
  expect(generate.mock.calls[0][0].prompt).toContain("Filing status: single");
  expect(result.reports.accountant).toMatchObject({ role: "accountant", summary: "Preparation" });
  expect(result.reports.auditor).toMatchObject({ role: "auditor", summary: content.summary });
  expect(result.accountant).toContain("Preparation");
  expect(result.accountant).not.toContain("Cross-Form Checklist");
  expect(result.auditor).toContain("2024 Cross-Form Checklist");
});

it.each([null, undefined, "raw text", { ...content, summary: " " }, { ...content, limitations: [] },
  { ...content, actions: [42] }, { ...content, actions: Array(31).fill("verify") },
  { ...content, findings: [{ title: "fact", detail: "value", verified: true }] },
  { ...content, taxYear: 2025 }, { ...content, role: "auditor" }, { ...content, checklist: { warnings: [] } },
])("rejects an invalid or spoofed report without a fallback or retry (%#)", async output => {
  generate.mockResolvedValueOnce({ output, text: "private raw text" });
  await expect(runAccountant.run(request)).rejects.toMatchObject({
    code: "internal", message: "Could not complete accountant analysis",
  });
  expect(generate).toHaveBeenCalledTimes(1);
});

it("does not forward provider diagnostics or return a partial combined report", async () => {
  generate.mockRejectedValueOnce(new Error("private provider diagnostic"));
  await expect(runAuditor.run(request)).rejects.toMatchObject({
    code: "internal", message: "Could not complete auditor analysis",
  });
  generate.mockResolvedValueOnce({ output: content }).mockResolvedValueOnce({ output: {} });
  await expect(runFullAnalysis.run(request)).rejects.toMatchObject({
    code: "internal", message: "Could not complete tax analysis",
  });
});

it("uses one requested year for both agents and excludes other-year checklist evidence", async () => {
  const result = await runFullAnalysis.run({ ...request, data: { ...request.data, taxYear: 2025 } });
  expect(generate).toHaveBeenCalledTimes(2);
  for (const [call] of generate.mock.calls) expect(call.prompt).toContain("Tax year: 2025");
  expect(result.reports.accountant.taxYear).toBe(2025);
  expect(result.reports.auditor.taxYear).toBe(2025);
  expect(result.reports.auditor.checklist).toEqual({ taxYear: 2025, warnings: [] });
  expect(result.auditor).not.toContain("sample.pdf");
});

it("rejects missing and unsupported years in every callable before generation", async () => {
  for (const callable of [runAccountant, runAuditor, runFullAnalysis]) {
    for (const taxYear of [undefined, "2025", 2028]) {
      await expect(callable.run({ ...request, data: { ...request.data, taxYear } })).rejects.toMatchObject({
        code: "invalid-argument", message: expect.stringContaining("taxYear"),
      });
    }
  }
  expect(generate).not.toHaveBeenCalled();
});
