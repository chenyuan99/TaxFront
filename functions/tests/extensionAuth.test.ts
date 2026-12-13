import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  verifyIdToken: vi.fn(), revokeRefreshTokens: vi.fn(),
}));
const signer = vi.hoisted(() => ({ createCustomToken: vi.fn() }));
const init = vi.hoisted(() => vi.fn());
vi.mock("firebase-admin/app", () => ({
  getApp: () => ({ options: { projectId: "taxfront-1e142" } }),
  initializeApp: init,
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: (app?: unknown) => app ? signer : auth }));
vi.mock("firebase-functions/v2/https", () => ({
  onCall: (_options: unknown, handler: unknown) => ({ run: handler }),
  HttpsError: class extends Error {},
}));

async function invoke(action = "connect", uid: string | null = "owner", header = "Bearer signed") {
  const request = {
    auth: uid && { uid }, rawRequest: { get: () => header }, data: { action, uid: "other" },
  };
  const { createExtensionToken } = await import("../src/extensionAuth.js");
  return createExtensionToken.run(request as unknown as Parameters<typeof createExtensionToken.run>[0]);
}

describe("companion grant", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    auth.verifyIdToken.mockResolvedValue({ uid: "owner", firebase: { sign_in_provider: "google.com" } });
    init.mockReturnValue({ name: "companion-signer" });
    signer.createCustomToken.mockResolvedValue("grant");
  });

  it("checks revocation and mints only for the signed-in owner", async () => {
    await expect(invoke()).resolves.toEqual({ token: "grant" });
    expect(auth.verifyIdToken).toHaveBeenCalledWith("signed", true);
    expect(init).toHaveBeenCalledWith({
      projectId: "taxfront-1e142",
      serviceAccountId: "taxfront-companion-signer@taxfront-1e142.iam.gserviceaccount.com",
    }, "companion-signer");
    expect(signer.createCustomToken).toHaveBeenCalledWith("owner", { companion: true });
  });

  it("fails closed when the dedicated signer is unavailable", async () => {
    signer.createCustomToken.mockRejectedValueOnce(new Error("Signing unavailable"));
    await expect(invoke()).rejects.toThrow("Signing unavailable");
    expect(signer.createCustomToken).toHaveBeenCalledTimes(1);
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
    expect(signer.createCustomToken).not.toHaveBeenCalled();
  });

  it("revokes only on explicit request for the caller", async () => {
    await expect(invoke("revokeAll")).resolves.toEqual({ revoked: true });
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith("owner");
    expect(signer.createCustomToken).not.toHaveBeenCalled();
  });
});
