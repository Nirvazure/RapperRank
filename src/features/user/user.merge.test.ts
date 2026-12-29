import { beforeEach, describe, expect, it, vi } from "vitest";
import { mergeAnonymousIntoAuthenticated } from "@/features/user/user.merge";

const { tx, transaction } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    favorite: { findMany: vi.fn(), createMany: vi.fn() },
    rating: { findMany: vi.fn(), deleteMany: vi.fn(), aggregate: vi.fn() },
    rapper: { update: vi.fn() },
    user: { delete: vi.fn() },
  };
  return { tx, transaction: vi.fn((run) => run(tx)) };
});
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: transaction } }));

describe("mergeAnonymousIntoAuthenticated", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: "guest" }]);
    tx.favorite.findMany.mockResolvedValue([]);
    tx.rating.findMany.mockResolvedValue([]);
  });

  it("skips missing tokens and ignores an expired or already claimed guest", async () => {
    await mergeAnonymousIntoAuthenticated("auth", null);
    expect(transaction).not.toHaveBeenCalled();
    tx.$queryRaw.mockResolvedValueOnce([]);
    await mergeAnonymousIntoAuthenticated("auth", "token");
    const claim = tx.$queryRaw.mock.calls[0][0].join("");
    expect(claim).toContain("FOR UPDATE OF u");
    expect(claim).toContain(`s."expiresAt" >= (CURRENT_TIMESTAMP(3) AT TIME ZONE 'UTC')`);
    expect(tx.user.delete).not.toHaveBeenCalled();
  });

  it("keeps account ratings, transfers other votes and recomputes only duplicate artists", async () => {
    const favorite = { rapperId: "a", createdAt: new Date() };
    tx.favorite.findMany.mockResolvedValue([favorite]);
    tx.rating.findMany.mockResolvedValueOnce([{ rapperId: "b" }, { rapperId: "a" }])
      .mockResolvedValueOnce([{ rapperId: "a" }]);
    tx.rating.aggregate.mockResolvedValue({
      _avg: { flow: 4, lyrics: 4, voice: 4, technique: 4, melody: 4, stage: 4, ph: 0, fondness: null },
      _count: { _all: 1, fondness: 0 },
    });

    expect(await mergeAnonymousIntoAuthenticated("auth", "token")).toBe(true);
    expect(tx.favorite.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: { rapperId: "asc" },
    }));
    expect(tx.favorite.createMany).toHaveBeenCalledWith({
      data: [{ ...favorite, userId: "auth" }], skipDuplicates: true,
    });
    expect(tx.$queryRaw.mock.calls[1][0].join("")).toContain("ORDER BY id FOR NO KEY UPDATE");
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(tx.rating.findMany.mock.invocationCallOrder[1]);
    expect(tx.rating.deleteMany).toHaveBeenCalledWith({
      where: { userId: "guest", rapperId: { in: ["a"] } },
    });
    expect(tx.$executeRaw).toHaveBeenCalledWith(expect.any(Array), "auth", "guest");
    expect(tx.rating.deleteMany).toHaveBeenCalledBefore(tx.rating.aggregate);
    expect(tx.rapper.update).toHaveBeenCalledTimes(1);
    expect(tx.rapper.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "a" },
      data: expect.objectContaining({ ratingCount: 1, overallScore: 4, fondnessCount: 0 }),
    }));
    expect(tx.user.delete).toHaveBeenCalledWith({ where: { id: "guest" } });
  });

  it("does not recalculate or delete non-conflicting votes", async () => {
    tx.rating.findMany.mockResolvedValueOnce([{ rapperId: "b" }]);
    expect(await mergeAnonymousIntoAuthenticated("auth", "token")).toBe(false);
    expect(tx.rating.deleteMany).not.toHaveBeenCalled();
    expect(tx.rating.aggregate).not.toHaveBeenCalled();
    expect(tx.$executeRaw).toHaveBeenCalledOnce();
    expect(tx.user.delete).toHaveBeenCalledOnce();
  });
});
