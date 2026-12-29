import { describe, expect, it } from "vitest";
import { buildTasteProfile, chooseNextArtist, tasteShareText, tasteTitle, type TasteVote } from "./taste";

function vote(id: string, flow = 5, lyrics = 4): TasteVote {
  return {
    rapperId: id, name: "Private artist " + id,
    ratings: { flow, lyrics, voice: 3, technique: 3, melody: 3, stage: 3, ph: -1 },
  };
}

describe("personal taste", () => {
  it("counts distinct artists, only unlocks on the third, and uses the latest rating", () => {
    const initial = [vote("one"), vote("two")];
    const locked = buildTasteProfile([vote("one", 2), ...initial]);
    expect(locked).toEqual({ count: 2, dimensions: [] });
    expect(tasteShareText(locked)).toBe("");

    const profile = buildTasteProfile([vote("three", 4, 5), ...initial]);
    expect(profile.count).toBe(3);
    expect(profile.dimensions).toHaveLength(6);
    expect(profile.dimensions.slice(0, 2)).toEqual([
      { key: "flow", mean: 4.7, artist: "Private artist one" },
      { key: "lyrics", mean: 4.3, artist: "Private artist three" },
    ]);
    expect(tasteTitle(profile)).toBe("口味初印象 · 律动 × 歌词");
    expect(tasteShareText(profile)).toContain("律动 4.7");
    expect(tasteShareText(profile)).not.toMatch(/Private|one|two|three|http|rapperId|userId/);

    const revised = buildTasteProfile([vote("one", 1, 5), vote("three", 4, 5), ...initial]);
    expect(revised.count).toBe(3);
    expect(revised.dimensions[0]).toEqual({ key: "lyrics", mean: 4.7, artist: "Private artist one" });
  });

  it("does not invent a favorite dimension for equal ratings and uses all pages", () => {
    const rows = Array.from({ length: 10 }, (_, i) => vote(String(i), 3, 3));
    expect(tasteTitle(buildTasteProfile(rows.slice(0, 3)))).toContain("六维均衡");
    rows[9] = vote("9", 5, 3);
    const profile = buildTasteProfile(rows);
    expect(profile.dimensions[0].mean).toBe(3.2);
    expect(tasteTitle(profile)).toBe("我的口味 · 律动突出");
  });

  it("prefers an unrated artist other than the current one and handles an exhausted catalog", () => {
    const ids = ["A", "B", "C"];
    expect(chooseNextArtist(ids, ["B"], "A")).toBe("C");
    expect(chooseNextArtist(ids, ["A", "B"])).toBe("C");
    expect(["B", "C"]).toContain(chooseNextArtist(ids, ids, "A"));
    expect(chooseNextArtist(["A"], ["A"], "A")).toBe("A");
    expect(chooseNextArtist([], [])).toBeNull();
  });
});
