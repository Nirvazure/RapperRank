import { useState, type ReactNode } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildTasteProfile } from "@/features/ratings/taste";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";
import type { Rapper } from "@/features/rappers/rapper.types";

const { playRapperTrack, stopPlayback, refresh } = vi.hoisted(() => ({
  refresh: vi.fn(),
  playRapperTrack: vi.fn(),
  stopPlayback: vi.fn(),
}));

vi.mock("@/contexts/RapperPlayerContext", () => ({
  useRapperPlayer: () => ({ playRapperTrack, stopPlayback }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("gsap", () => ({ default: { context: () => ({ revert: vi.fn() }) } }));
vi.mock("@/components/layout/PageHeader", () => ({ PageHeader: () => null }));
vi.mock("@/components/ratings/RatingDialog", () => ({
  RatingDialog: ({ onSubmit }: { onSubmit: (submission: unknown) => Promise<void> }) => (
    <button onClick={() => onSubmit({ ratings: rapper.averageRatings, fondness: null })}>保存评分</button>
  ),
}));
vi.mock("@/components/rapper/RapperMediaPanel", () => ({
  RapperMediaPanel: ({ actionSlot }: { actionSlot: ReactNode }) => actionSlot,
}));
vi.mock("@/components/rapper/RapperRadarChartLazy", () => ({
  RapperRadarChartLazy: ({ actionSlot }: { actionSlot: ReactNode }) => actionSlot,
}));

const rapper: Rapper = {
  id: "artist-1", name: "Artist", region: "Region", aliases: [], mediaType: "image",
  backgroundAudioUrl: "https://storage.example/ambience.m4a", bio: "Bio", tags: [],
  representativeWorks: [], ratingCount: 0, avgFondness: 0, fondnessCount: 0,
  averageRatings: { flow: 0, lyrics: 0, voice: 0, technique: 0, melody: 0, stage: 0, ph: 0 },
};
const viewer = { displayName: "Visitor", isAuthenticated: false };
const taste = { count: 0, dimensions: [] };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("opens the refreshed taste card automatically after the third distinct rating", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
  const rows = ["artist-3", "artist-2", rapper.id].map((rapperId) => ({
    rapperId, name: rapperId, ratings: { flow: 5, lyrics: 4, voice: 3, technique: 3, melody: 3, stage: 3 },
  }));
  function Page() {
    const [profile, setProfile] = useState(() => buildTasteProfile(rows.slice(0, 2)));
    refresh.mockImplementation(() => setProfile(buildTasteProfile(rows)));
    return <AppShell rapper={rapper} isFavorite={false} myRating={null} viewer={viewer} taste={profile} />;
  }
  render(<Page />);
  expect(screen.getByRole("link", { name: "换一个" })).toHaveAttribute("href", "/?from=artist-1");
  expect(screen.getByRole("button", { name: "口味 2/3" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "保存评分" }));
  expect(await screen.findByRole("dialog", { name: "我的口味" })).toHaveTextContent("口味初印象");
  expect(screen.getByRole("link", { name: "继续探索" })).toHaveAttribute("href", "/?from=artist-1");
});

describe("artist ambience", () => {
  it("starts automatically when the page is idle", () => {
    const requestIdleCallback = vi.fn();
    vi.stubGlobal("requestIdleCallback", requestIdleCallback);
    vi.stubGlobal("cancelIdleCallback", vi.fn());
    render(<AppShell rapper={rapper} isFavorite={false} myRating={null} viewer={viewer} taste={taste} />);

    expect(playRapperTrack).not.toHaveBeenCalled();
    act(() => requestIdleCallback.mock.calls[0][0]());
    expect(playRapperTrack).toHaveBeenCalledWith(expect.objectContaining({
      rapperId: rapper.id, src: rapper.backgroundAudioUrl,
    }));
  });

  it("cancels the previous artist's delayed start when switching artists", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
    const { rerender } = render(<AppShell rapper={rapper} isFavorite={false} myRating={null} viewer={viewer} taste={taste} />);
    act(() => vi.advanceTimersByTime(1000));
    const nextRapper = { ...rapper, id: "artist-2", backgroundAudioUrl: "https://storage.example/next.m4a" };
    rerender(<AppShell rapper={nextRapper} isFavorite={false} myRating={null} viewer={viewer} taste={taste} />);
    act(() => vi.advanceTimersByTime(1500));

    expect(stopPlayback).toHaveBeenCalledOnce();
    expect(playRapperTrack).toHaveBeenCalledOnce();
    expect(playRapperTrack).toHaveBeenCalledWith(expect.objectContaining({
      rapperId: nextRapper.id, src: nextRapper.backgroundAudioUrl,
    }));
  });
});
