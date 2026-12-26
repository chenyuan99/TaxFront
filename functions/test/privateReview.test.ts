import { beforeEach, expect, it, vi } from "vitest";
import { runPrivateReview } from "../src/flows/privateReview";

const generate = vi.hoisted(() => vi.fn());
vi.mock("../src/ai", () => ({ getAI: () => ({ generate }) }));

const auth = { uid: "synthetic-uid" };
const data = { review: "Auditor", form: "W-2", year: "2025", topic: "Withholding",
  question: "How should Red Panda check payroll withholding?" };
function invoke(request: unknown) {
  return runPrivateReview.run(request as Parameters<typeof runPrivateReview.run>[0]);
}
beforeEach(() => generate.mockReset());

it("rejects unauthenticated and malformed payloads before model access", async () => {
  await expect(invoke({ data })).rejects.toMatchObject({ code: "unauthenticated" });
  for (const extra of [{ userId: auth.uid }, { question: "What should Jamie Example check?" },
    { question: "What about my $425 withholding?" }, { question: "Is my SSN 000-00-0000 correct?" },
    { question: "What should I report to demo@example.org?" }, { aliases: [] }, { question: undefined },
    { year: "000-00-0000" }, { review: "custom" }, { form: ["W-2"] }, { topic: null }]) {
    await expect(invoke({ auth, data: { ...data, ...extra } })).rejects.toMatchObject({ code: "invalid-argument" });
  }
  expect(generate).not.toHaveBeenCalled();
});

it.each(["Accountant", "Auditor"])("delegates only the %s preview without tools or identity", async review => {
  const payload = { ...data, review };
  const output = { answer: "Check with payroll.", checks: ["Check payroll totals."] };
  generate.mockResolvedValue({ output });
  expect(await invoke({ auth, data: payload })).toEqual({ output });
  const [options] = generate.mock.calls[0];
  expect(JSON.parse(options.prompt)).toEqual(payload);
  expect(options.tools).toBeUndefined();
  expect(options.output.schema).toBeDefined();
  expect(JSON.stringify(options)).not.toContain(auth.uid);
});

it("hides unexpected provider output", async () => {
  generate.mockResolvedValue({ output: { answer: "unexpected", checks: [], extra: true } });
  await expect(invoke({ auth, data })).rejects.toMatchObject({ code: "internal" });
});
