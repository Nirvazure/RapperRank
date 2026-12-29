import { getLocalMockViewerRatings, getLocalMockViewerRatingsPage, isLocalMockViewerUserId } from "@/features/dev/local-mock.server";
import { prisma } from "@/lib/prisma";
import { buildTasteProfile, chooseNextArtist } from "./taste";

export async function getViewerTaste(userId?: string) {
  if (!userId) return buildTasteProfile([]);
  if (isLocalMockViewerUserId(userId)) {
    const { items } = await getLocalMockViewerRatingsPage(1, Number.MAX_SAFE_INTEGER);
    return buildTasteProfile(items.map(({ rapper, rating }) => ({
      rapperId: rapper.id, name: rapper.name, ratings: rating.ratings,
    })));
  }
  const rows = await prisma.rating.findMany({
    where: { userId },
    orderBy: [{ updatedAt: "desc" }, { rapperId: "asc" }],
    select: {
      rapperId: true, rapper: { select: { name: true } },
      flow: true, lyrics: true, voice: true, technique: true, melody: true, stage: true,
    },
  });
  return buildTasteProfile(rows.map((row) => ({
    rapperId: row.rapperId,
    name: row.rapper.name,
    ratings: {
      flow: Number(row.flow), lyrics: Number(row.lyrics), voice: Number(row.voice),
      technique: Number(row.technique), melody: Number(row.melody), stage: Number(row.stage),
    },
  })));
}

async function getRatedIds(userId?: string) {
  if (!userId) return [];
  const votes = isLocalMockViewerUserId(userId)
    ? await getLocalMockViewerRatings()
    : await prisma.rating.findMany({ where: { userId }, select: { rapperId: true } });
  return votes.map(({ rapperId }) => rapperId);
}

export async function pickNextArtist(userId?: string, current?: string) {
  const [artists, ratedIds] = await Promise.all([
    prisma.rapper.findMany({ select: { id: true } }),
    getRatedIds(userId),
  ]);
  return chooseNextArtist(artists.map(({ id }) => id), ratedIds, current);
}
