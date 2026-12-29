import { expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ submit: vi.fn(), invalidate: vi.fn(), viewer: vi.fn(async () => ({ userId: "user" })) }));
vi.mock("@/features/dev/local-mock.server", () => ({ isLocalMockViewerUserId: () => false }));
vi.mock("@/lib/server/viewer", () => ({ getViewer: mocks.viewer }));
vi.mock("@/features/ratings/rating.server", () => ({ submitRapperRating: mocks.submit }));
vi.mock("@/features/rappers/rapper.repository", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: mocks.invalidate, unstable_cache: vi.fn() }));

it("persists the newly issued guest cookie for the next artist without returning the token in JSON", async () => {
  const guest = { userId: "guest", sessionToken: "guest-token", newSessionExpiresAt: new Date(Date.now() + 60_000) };
  mocks.viewer.mockResolvedValueOnce(guest);
  mocks.submit.mockResolvedValue({ ratingCount: 1 });
  const response = await POST(new Request("https://example.com/api/ratings", {
    method: "POST",
    body: JSON.stringify({
      rapperId: "a",
      ratings: { flow: 4, lyrics: 4, voice: 4, technique: 4, melody: 4, stage: 4 },
    }),
  }));
  expect(response.headers.get("set-cookie")).toMatch(/rapperank-session=guest-token;.*HttpOnly/);
  expect(await response.json()).toEqual({ ratingCount: 1 });
});

it("returns the committed rating even when cache invalidation fails", async () => {
  vi.clearAllMocks();
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    const aggregate = { ratingCount: 1, overallScore: 4 };
    mocks.submit.mockResolvedValue(aggregate);
    mocks.invalidate.mockImplementation(() => { throw new Error("cache unavailable"); });
    const response = await POST(new Request("https://example.com/api/ratings", {
      method: "POST",
      body: JSON.stringify({
        rapperId: "a",
        ratings: { flow: 4, lyrics: 4, voice: 4, technique: 4, melody: 4, stage: 4 },
      }),
    }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(aggregate);
    expect(mocks.submit).toHaveBeenCalledOnce();
    expect(mocks.invalidate).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledTimes(2);
  } finally {
    log.mockRestore();
  }
});
