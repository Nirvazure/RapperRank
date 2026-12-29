import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lockRappers, refreshRapperAggregate } from "@/features/ratings/rating.server";

export async function mergeAnonymousIntoAuthenticated(
  authenticatedUserId: string,
  anonymousSessionToken: string | null,
) {
  if (!anonymousSessionToken) return false;

  return prisma.$transaction(async (tx) => {
    // Claim the guest inside the transaction. A second callback waiting on the
    // same user finds no row after the first merge commits.
    // Prisma stores expiresAt as a UTC timestamp without a zone. Align the clock before comparing.
    const [guest] = await tx.$queryRaw<{ id: string }[]>`
      SELECT u.id FROM "rapperank"."User" u
      JOIN "rapperank"."Session" s ON s."userId" = u.id
      WHERE s.token = ${anonymousSessionToken} AND s."expiresAt" >= (CURRENT_TIMESTAMP(3) AT TIME ZONE 'UTC')
        AND u.kind = 'ANONYMOUS' AND u.id <> ${authenticatedUserId}
      FOR UPDATE OF u
    `;
    if (!guest) return false;

    const favorites = await tx.favorite.findMany({
      where: { userId: guest.id },
      // Acquire unique keys in the same order across simultaneous logins.
      orderBy: { rapperId: "asc" },
      select: { rapperId: true, createdAt: true },
    });
    if (favorites.length) {
      await tx.favorite.createMany({
        data: favorites.map((favorite) => ({ ...favorite, userId: authenticatedUserId })),
        skipDuplicates: true,
      });
    }

    const ratings = await tx.rating.findMany({
      where: { userId: guest.id },
      select: { rapperId: true },
    });
    const rapperIds = ratings.map(({ rapperId }) => rapperId);
    await lockRappers(tx, rapperIds);

    // Keep the account's vote on conflicts. Moving the other votes leaves their
    // timestamps and the public aggregates unchanged.
    const conflicts = rapperIds.length ? await tx.rating.findMany({
      where: { userId: authenticatedUserId, rapperId: { in: rapperIds } },
      select: { rapperId: true },
    }) : [];

    if (conflicts.length) {
      await tx.rating.deleteMany({
        where: { userId: guest.id, rapperId: { in: conflicts.map(({ rapperId }) => rapperId) } },
      });
    }
    if (rapperIds.length > conflicts.length) {
      await tx.$executeRaw`
        UPDATE "rapperank"."Rating" SET "userId" = ${authenticatedUserId}
        WHERE "userId" = ${guest.id}
      `;
    }
    for (const { rapperId } of conflicts) {
      await refreshRapperAggregate(tx, rapperId);
    }

    // The guest's sessions and original favorites cascade with the user.
    await tx.user.delete({ where: { id: guest.id } });
    return conflicts.length > 0;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
}
