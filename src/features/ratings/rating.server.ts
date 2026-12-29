import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calculateOverallScore, roundScore } from "@/features/ratings/rating.utils";
import type { RatingSubmission } from "@/features/ratings/rating.types";

// Acquire rows in a consistent order for multi-artist merges. A separate statement
// under READ COMMITTED lets the next query see the previous writer's committed vote.
export async function lockRappers(tx: Prisma.TransactionClient, rapperIds: string[]) {
  if (!rapperIds.length) return;
  await tx.$queryRaw`
    SELECT id FROM "rapperank"."Rapper"
    WHERE id IN (${Prisma.join(rapperIds)}) ORDER BY id FOR NO KEY UPDATE
  `;
}

// The caller holds the rapper row lock until this transaction commits.
export async function refreshRapperAggregate(tx: Prisma.TransactionClient, rapperId: string) {
  const { _avg, _count } = await tx.rating.aggregate({
    where: { rapperId },
    _avg: {
      flow: true, lyrics: true, voice: true, technique: true,
      melody: true, stage: true, ph: true, fondness: true,
    },
    _count: { _all: true, fondness: true },
  });

  const averageRatings = {
    flow: roundScore(Number(_avg.flow ?? 0)),
    lyrics: roundScore(Number(_avg.lyrics ?? 0)),
    voice: roundScore(Number(_avg.voice ?? 0)),
    technique: roundScore(Number(_avg.technique ?? 0)),
    melody: roundScore(Number(_avg.melody ?? 0)),
    stage: roundScore(Number(_avg.stage ?? 0)),
    ph: roundScore(Number(_avg.ph ?? 0)),
  };
  const summary = {
    ratingCount: _count._all,
    overallScore: calculateOverallScore(averageRatings),
    fondnessCount: _count.fondness,
    avgFondness: roundScore(Number(_avg.fondness ?? 0)),
  };

  await tx.rapper.update({
    where: { id: rapperId },
    data: {
      ...summary,
      avgFlow: averageRatings.flow,
      avgLyrics: averageRatings.lyrics,
      avgVoice: averageRatings.voice,
      avgTechnique: averageRatings.technique,
      avgMelody: averageRatings.melody,
      avgStage: averageRatings.stage,
      avgPh: averageRatings.ph,
    },
    select: { id: true },
  });
  return { ...summary, averageRatings };
}

export async function submitRapperRating({
  userId, rapperId, ratings, fondness,
}: RatingSubmission & { userId: string; rapperId: string }) {
  return prisma.$transaction(async (tx) => {
    // Keep the anonymous user alive while voting. Merges lock the user first too.
    await tx.$queryRaw`SELECT id FROM "rapperank"."User" WHERE id = ${userId} FOR KEY SHARE`;
    await lockRappers(tx, [rapperId]);
    const values = { ...ratings, ph: ratings.ph ?? 0, fondness };
    await tx.rating.upsert({
      where: { userId_rapperId: { userId, rapperId } },
      create: { userId, rapperId, ...values },
      update: values,
      select: { id: true },
    });
    return refreshRapperAggregate(tx, rapperId);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
