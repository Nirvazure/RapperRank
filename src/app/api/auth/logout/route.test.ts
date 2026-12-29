import { expect, it, vi } from "vitest";
import { POST } from "./route";

const signOut = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signOut } }) }));

it("clears the previous guest cookie on successful logout only", async () => {
  signOut.mockResolvedValueOnce({ error: new Error("offline") }).mockResolvedValueOnce({ error: null });
  const failed = await POST();
  expect(failed.ok).toBe(false);
  expect(failed.headers.get("set-cookie")).toBeNull();
  const result = await POST();
  expect(result.ok).toBe(true);
  expect(result.headers.get("set-cookie")).toContain("rapperank-session=;");
});
