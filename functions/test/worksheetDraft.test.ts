import { beforeEach, expect, it, vi } from "vitest";
import { worksheetDraft } from "../src/worksheet/account";
import { encodeWorksheetFile, newWorksheet } from "../src/worksheet/worksheetFile";

const store = vi.hoisted(() => new Map<string, string>());
vi.mock("firebase-admin/firestore", () => {
  function path(key: string) {
    return {
      collection: (name: string) => path(key + "/" + name),
      doc: (name: string) => path(key + "/" + name),
      set: ({ draft }: { draft: string }) => store.set(key, draft),
      get: () => ({ exists: store.has(key), get: () => store.get(key) }),
      delete: () => store.delete(key),
    };
  }
  return { getFirestore: () => path("") };
});

function call(data: unknown, uid = "a") {
  return worksheetDraft.run({ auth: uid ? { uid, token: {} } : undefined, data } as Parameters<typeof worksheetDraft.run>[0]);
}
const draft = encodeWorksheetFile({ ...newWorksheet(), year: 2025, wages: "500", standardConfirmed: true });
const save = { action: "save", expectedUid: "a", year: 2025, draft };
const open = { action: "open", expectedUid: "a", year: 2025 };
beforeEach(() => store.clear());

it("isolates saved copies by authenticated user and year through deletion", async () => {
  await call(save);
  expect([...store.keys()]).toEqual(["/users/a/worksheetDrafts/2025"]);
  expect(await call(open)).toEqual({ draft });
  expect(await call({ ...open, expectedUid: "b" }, "b")).toEqual({ draft: null });
  expect(await call({ ...open, year: 2024 })).toEqual({ draft: null });
  await call({ ...open, action: "delete" });
  expect(store.size).toBe(0);
});

it("requires authentication and rejects a session change", async () => {
  await expect(call(save, "")).rejects.toMatchObject({ code: "unauthenticated" });
  await expect(call(save, "b")).rejects.toMatchObject({ code: "permission-denied" });
  expect(store.size).toBe(0);
});

it("rejects invalid payloads without replacing an existing draft", async () => {
  await call(save);
  const envelope = JSON.parse(draft);
  for (const data of [
    { ...save, year: 2024 }, { ...save, year: 2019 }, { ...save, userId: "b" },
    { ...save, draft: " ".repeat(16385) }, { ...save, draft: '{"activeYear":"Y2025"}' },
    { ...save, action: "delete" }, { ...save, draft: JSON.stringify({ ...envelope, results: {} }) },
    ...["standardConfirmed", "preferentialConfirmed", "bank", "ssn"].map(key => ({
      ...save, draft: JSON.stringify({ ...envelope, inputs: { ...envelope.inputs, [key]: true } }),
    })),
  ]) await expect(call(data)).rejects.toMatchObject({ code: "invalid-argument" });
  expect([...store.values()]).toEqual([draft]);
});

it("retains a v3 NJ selection and refuses a hidden line 42 before overwriting", async () => {
  const resident = encodeWorksheetFile({
    ...newWorksheet(), year: 2025, nj: true, njStatus: "married_filing_jointly", njGross: "20,000",
  });
  await call({ ...save, draft: resident });
  const invalid = JSON.parse(resident);
  invalid.inputs.njIncome = "5000";
  await expect(call({ ...save, draft: JSON.stringify(invalid) })).rejects.toMatchObject({ code: "invalid-argument" });
  expect(await call(open)).toEqual({ draft: resident });
});

it("retains an applied payment and rejects an invalid replacement", async () => {
  const paid = encodeWorksheetFile({
    ...newWorksheet(), year: 2025, comparePayments: true, appliedOverpayment: "1,005.01",
  });
  await call({ ...save, draft: paid });
  const invalid = JSON.parse(paid);
  expect(invalid.version).toBe(4);
  invalid.inputs.appliedOverpayment = "-1";
  await expect(call({ ...save, draft: JSON.stringify(invalid) })).rejects.toMatchObject({ code: "invalid-argument" });
  expect(await call(open)).toEqual({ draft: paid });
});
