import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({
  exchange: vi.fn(), get: vi.fn(), remove: vi.fn(), ensure: vi.fn(), merge: vi.fn(), invalidate: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.get, delete: mocks.remove }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: mocks.exchange } }),
}));
vi.mock("@/features/user/user.repository", () => ({ ensureAuthenticatedUser: mocks.ensure }));
vi.mock("@/features/user/user.merge", () => ({ mergeAnonymousIntoAuthenticated: mocks.merge }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.invalidate, unstable_cache: vi.fn() }));
vi.mock("@/features/rappers/rapper.repository", () => ({}));

describe("GitHub login callback", () => {
  const request = new Request("https://example.com/auth/callback?code=abc");
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.exchange.mockResolvedValue({ data: { user: { id: "github" } }, error: null });
    mocks.get.mockReturnValue({ value: "guest-token" });
    mocks.ensure.mockResolvedValue({ id: "account" });
    mocks.merge.mockResolvedValue(true);
  });

  it("commits the guest migration before clearing the cookie and redirecting", async () => {
    const response = await GET(request);
    expect(mocks.ensure).toHaveBeenCalledWith({ id: "github" });
    expect(mocks.merge).toHaveBeenCalledWith("account", "guest-token");
    expect(mocks.merge).toHaveBeenCalledBefore(mocks.remove);
    expect(mocks.remove).toHaveBeenCalledWith("rapperank-session");
    expect(mocks.invalidate).toHaveBeenCalledWith("rappers:all", { expire: 0 });
    expect(mocks.invalidate).toHaveBeenCalledWith("rappers:top:10", { expire: 0 });
    expect(response.headers.get("location")).toBe("https://example.com/favorites");
  });

  it("still redirects and invalidates the second tag when the first tag fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      mocks.invalidate.mockImplementationOnce(() => { throw new Error("cache unavailable"); });
      const response = await GET(request);
      expect(response.headers.get("location")).toBe("https://example.com/favorites");
      expect(mocks.remove).toHaveBeenCalledWith("rapperank-session");
      expect(mocks.invalidate).toHaveBeenCalledWith("rappers:top:10", { expire: 0 });
      expect(log).toHaveBeenCalledOnce();
    } finally {
      log.mockRestore();
    }
  });

  it("keeps the cookie when OAuth fails", async () => {
    mocks.exchange.mockResolvedValueOnce({ error: new Error("oauth") });
    const response = await GET(request);
    expect(response.headers.get("location")).toContain("auth_callback_failed");
    expect(mocks.merge).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("preserves the token for the next authenticated request if the transaction fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      mocks.merge.mockRejectedValueOnce(new Error("database unavailable"));
      const response = await GET(request);
      expect(response.headers.get("location")).toBe("https://example.com/favorites");
      expect(mocks.remove).not.toHaveBeenCalled();
      expect(mocks.invalidate).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
