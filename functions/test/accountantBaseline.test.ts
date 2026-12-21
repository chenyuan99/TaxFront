import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Firestore } from "firebase-admin/firestore";
import { beforeEach, expect, it, vi } from "vitest";
import { readAgentInput } from "../src/agentInput";
import {
  ACCOUNTANT_BASELINE, buildAccountantBaseline, runAccountantAgent, runAccountantBaseline,
} from "../src/flows/accountant";

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("../src/ai", () => ({
  getAI: () => ({ generate, defineTool: (_config: unknown, handler: unknown) => handler }),
}));
vi.mock("../src/prompts", () => ({ loadPrompt: (name: string) => "live-" + name }));

const template = readFileSync(resolve(__dirname, "../../tests/taxcalcbench/prompts/benchmark/ty25-us.txt"), "utf8");
const input = {
  remainingDataJson: JSON.stringify({ example: "$& $1 {{PDF_FILENAME}}" }),
  pdfs: [{ name: "w2.pdf", base64: "Vw==" }, { name: "1040.pdf", base64: "QQ==" }],
};

beforeEach(() => generate.mockReset().mockResolvedValue({ text: "response" }));

it("uses the pinned federal template, exact questionnaire and matching PDF order", async () => {
  expect(ACCOUNTANT_BASELINE.name).toBe("ty25-us");
  const request = buildAccountantBaseline(template, input);
  expect(generate).not.toHaveBeenCalled();
  expect(request).toEqual({
    model: "googleai/gemini-2.5-flash",
    prompt: [
      { text: template.replace("{{PDF_FILENAME}}", "1040.pdf\n- w2.pdf")
        .replace("{{REMAINING_DATA_JSON}}", () => input.remainingDataJson) },
      { media: { contentType: "application/pdf", url: "data:application/pdf;base64,QQ==" } },
      { media: { contentType: "application/pdf", url: "data:application/pdf;base64,Vw==" } },
    ],
  });
  await expect(runAccountantBaseline(request)).resolves.toBe("response");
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
  const caller = readAgentInput({ userId: "u", filingStatus: "joint", baseline: "ty25-us" }, "accountant");
  expect(caller).not.toHaveProperty("baseline");
  await runAccountantAgent({} as Firestore, caller);
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({
    context: { auth: { uid: "u" } },
    system: "live-accountant",
    prompt: expect.stringContaining("Filing status: joint"),
    tools: expect.any(Array),
    maxTurns: 5,
  }));
});
