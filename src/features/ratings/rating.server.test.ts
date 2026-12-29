import { beforeEach, describe, expect, it, vi } from "vitest";
import { submitRapperRating } from "@/features/ratings/rating.server";

const { tx, transaction } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    rating: { upsert: vi.fn(), aggregate: vi.fn() },
    rapper: { update: vi.fn() },
  };
  return { tx, transaction: vi.fn((run) => run(tx)) };
});
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: transaction } }));

const ratings = { flow: 5, lyrics: 4, voice: 4, technique: 5, melody: 3, stage: 4, ph: -1 };
const input = { userId: "user-1", rapperId: "rapper-1", ratings, fondness: 5 };

describe("submitRapperRating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.rating.aggregate.mockResolvedValue({
      _avg: { ...ratings, fondness: 4.25 }, _count: { _all: 3, fondness: 2 },
    });
  });

  it("locks before upserting and persists the database averages in the same transaction", async () => {
    const result = await submitRapperRating(input);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "ReadCommitted" });
    expect(tx.$queryRaw.mock.calls[0][0].join("")).toContain("FOR KEY SHARE");
    expect(tx.$queryRaw.mock.calls[1][0].join("")).toContain("ORDER BY id FOR NO KEY UPDATE");
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(tx.rating.upsert.mock.invocationCallOrder[0]);
    expect(tx.rating.upsert).toHaveBeenCalledWith({
      where: { userId_rapperId: { userId: input.userId, rapperId: input.rapperId } },
      create: { userId: input.userId, rapperId: input.rapperId, ...ratings, fondness: 5 },
      update: { ...ratings, fondness: 5 },
      select: { id: true },
    });
    expect(tx.rating.upsert).toHaveBeenCalledBefore(tx.rating.aggregate);
    expect(tx.rating.aggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: { rapperId: input.rapperId }, _count: { _all: true, fondness: true },
      _avg: expect.objectContaining({ ph: true, fondness: true }),
    }));
    expect(result).toEqual({
      ratingCount: 3, overallScore: 4.4, averageRatings: ratings, avgFondness: 4.3, fondnessCount: 2,
    });
    expect(tx.rapper.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: input.rapperId },
      data: expect.objectContaining({ ratingCount: 3, avgPh: -1, avgFondness: 4.3, fondnessCount: 2 }),
    }));
  });

  it("clears fondness and defaults omitted ph when re-rating", async () => {
    tx.rating.aggregate.mockResolvedValue({
      _avg: { ...ratings, ph: 0, fondness: null }, _count: { _all: 1, fondness: 0 },
    });
    const result = await submitRapperRating({ ...input, ratings: { ...ratings, ph: undefined }, fondness: null });
    expect(tx.rating.upsert.mock.calls[0][0].update).toEqual({ ...ratings, ph: 0, fondness: null });
    expect(result).toMatchObject({ avgFondness: 0, fondnessCount: 0, ratingCount: 1 });
  });

  it("propagates a failed aggregate write out of the transaction", async () => {
    tx.rapper.update.mockRejectedValueOnce(new Error("write failed"));
    await expect(submitRapperRating(input)).rejects.toThrow("write failed");
  });
});
