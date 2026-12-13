import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  verifyIdToken: vi.fn(), createCustomToken: vi.fn(), revokeRefreshTokens: vi.fn(),
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => auth }));
vi.mock("firebase-functions/v2/https", () => ({
  onCall: (_options: unknown, handler: unknown) => handler,
  HttpsError: class extends Error {},
}));
import { createExtensionToken } from "../src/extensionAuth";

function invoke(action = "connect", uid: string | null = "owner", header = "Bearer signed") {
  const request = {
    auth: uid && { uid }, rawRequest: { get: () => header }, data: { action, uid: "other" },
  };
  return createExtensionToken(request as unknown as Parameters<typeof createExtensionToken>[0]);
}

describe("companion grant", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.verifyIdToken.mockResolvedValue({ uid: "owner", firebase: { sign_in_provider: "google.com" } });
    auth.createCustomToken.mockResolvedValue("grant");
  });

  it("checks revocation and mints only for the signed-in owner", async () => {
    await expect(invoke()).resolves.toEqual({ token: "grant" });
    expect(auth.verifyIdToken).toHaveBeenCalledWith("signed", true);
    expect(auth.createCustomToken).toHaveBeenCalledWith("owner", { companion: true });
  });

  it("rejects unauthenticated, revoked, mismatched and companion sessions", async () => {
    await expect(invoke("connect", null)).rejects.toThrow();
    await expect(invoke("connect", "owner", "")).rejects.toThrow();
    await expect(invoke("connect", "other")).rejects.toThrow();
    auth.verifyIdToken.mockRejectedValueOnce(new Error());
    await expect(invoke()).rejects.toThrow();
    auth.verifyIdToken.mockResolvedValueOnce({ uid: "owner", firebase: { sign_in_provider: "custom" } });
    await expect(invoke()).rejects.toThrow();
    await expect(invoke("unknown")).rejects.toThrow();
    expect(auth.createCustomToken).not.toHaveBeenCalled();
  });

  it("revokes only on explicit request for the caller", async () => {
    await expect(invoke("revokeAll")).resolves.toEqual({ revoked: true });
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith("owner");
    expect(auth.createCustomToken).not.toHaveBeenCalled();
  });
});
