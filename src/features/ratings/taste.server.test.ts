import { beforeEach, expect, it, vi } from "vitest";
import { getViewerTaste, pickNextArtist } from "./taste.server";

const { votes, artists } = vi.hoisted(() => ({ votes: vi.fn(), artists: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { rating: { findMany: votes }, rapper: { findMany: artists } },
}));

beforeEach(() => vi.clearAllMocks());

it("reads only the current viewer, including merged votes, and drops all state on logout", async () => {
  votes.mockImplementation(async ({ where }: { where: { userId: string } }) =>
    (where.userId === "guest" ? ["A", "B"] : ["A", "B", "C"]).map((rapperId) => ({
      rapperId, rapper: { name: "Artist " + rapperId },
      flow: "4.0", lyrics: "5.0", voice: "3.0", technique: "2.0", melody: "2.0", stage: "2.0",
    })),
  );
  expect((await getViewerTaste("guest")).count).toBe(2);
  expect((await getViewerTaste("account")).dimensions[0].mean).toBe(5);
  expect(await getViewerTaste(undefined)).toEqual({ count: 0, dimensions: [] });
  expect(votes).toHaveBeenCalledTimes(2);
  artists.mockResolvedValue([{ id: "A" }, { id: "B" }, { id: "C" }]);
  expect(await pickNextArtist("guest", "A")).toBe("C");
  expect(votes).toHaveBeenLastCalledWith({ where: { userId: "guest" }, select: { rapperId: true } });
});
