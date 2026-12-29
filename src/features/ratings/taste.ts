import { RATING_KEYS, RATING_LABELS } from "@/lib/constants";
import type { RadarRatingKey, RatingDimension } from "./rating.types";
import { formatScore, roundScore } from "./rating.utils";

export const TASTE_THRESHOLD = 3;

export type TasteVote = {
  rapperId: string;
  name: string;
  ratings: RatingDimension;
};

export type TasteProfile = {
  count: number;
  dimensions: { key: RadarRatingKey; mean: number; artist: string }[];
};

// Newest first. The database also enforces one vote per (viewer, artist).
export function buildTasteProfile(votes: TasteVote[]): TasteProfile {
  const latest = new Map<string, TasteVote>();
  for (const vote of votes) {
    if (!latest.has(vote.rapperId)) latest.set(vote.rapperId, vote);
  }
  const count = latest.size;
  if (count < TASTE_THRESHOLD) return { count, dimensions: [] };

  const dimensions = RATING_KEYS.map((key) => {
    let sum = 0;
    let best = -Infinity;
    let artist = "";
    for (const { ratings, name } of latest.values()) {
      const value = ratings[key];
      sum += value;
      if (value > best) {
        best = value;
        artist = name;
      }
    }
    return { key, mean: sum / count, artist };
  });
  dimensions.sort((a, b) => b.mean - a.mean);
  return { count, dimensions: dimensions.map((item) => ({ ...item, mean: roundScore(item.mean) })) };
}

export function tasteTitle({ count, dimensions }: TasteProfile) {
  if (count < TASTE_THRESHOLD) return "我的口味";
  const prefix = count < 10 ? "口味初印象" : "我的口味";
  const [first, second] = dimensions;
  if (dimensions.every(({ mean }) => mean === first.mean)) return prefix + " · 六维均衡";
  const labels = second.mean === dimensions[2].mean && first.mean > second.mean
    ? RATING_LABELS[first.key] + "突出"
    : RATING_LABELS[first.key] + " × " + RATING_LABELS[second.key];
  return prefix + " · " + labels;
}

// Deliberately allowlist only aggregates. No profile URLs, artist names or account details.
export function tasteShareText(profile: TasteProfile) {
  if (profile.count < TASTE_THRESHOLD) return "";
  return [
    "RapperRank · " + tasteTitle(profile),
    "我给 " + profile.count + " 位歌手的六维均分（满分 5 分）",
    profile.dimensions.map(({ key, mean }) => RATING_LABELS[key] + " " + formatScore(mean)).join(" / "),
  ].join("\n");
}

export function chooseNextArtist(ids: string[], ratedIds: string[], current?: string) {
  const rated = new Set(ratedIds);
  const others = ids.filter((id) => id !== current);
  const unseen = others.filter((id) => !rated.has(id));
  const pool = unseen.length ? unseen : others;
  return pool[Math.floor(Math.random() * pool.length)] ?? ids[0] ?? null;
}
