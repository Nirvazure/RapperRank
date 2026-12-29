"use client";

import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import gsap from "gsap";
import { Shuffle } from "lucide-react";
import { useRapperPlayer } from "@/contexts/RapperPlayerContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { RatingDialog } from "@/components/ratings/RatingDialog";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TasteCard } from "@/components/profile/TasteCard";
import { TASTE_THRESHOLD, type TasteProfile } from "@/features/ratings/taste";
import { Button } from "@/components/ui/button";
import { RapperMediaPanel } from "@/components/rapper/RapperMediaPanel";
import { RapperRadarChartLazy } from "@/components/rapper/RapperRadarChartLazy";
import type { Rapper } from "@/features/rappers/rapper.types";
import type { RatingSubmission, UserRating } from "@/features/ratings/rating.types";
import type { ViewerPresentation } from "@/features/user/user.types";
import { toggleFavoriteRequest } from "@/features/favorites/favorite.client";

export function AppShell({
  rapper,
  isFavorite,
  myRating,
  viewer,
  taste,
}: {
  rapper: Rapper;
  isFavorite: boolean;
  myRating: UserRating | null;
  viewer: ViewerPresentation;
  taste: TasteProfile;
}) {
  const shellRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const { playRapperTrack, stopPlayback } = useRapperPlayer();
  const [pendingFavorite, setPendingFavorite] = useState(isFavorite);
  const [pendingRating, setPendingRating] = useState<UserRating | null>(myRating);
  const [tasteOpen, setTasteOpen] = useState(false);

  useEffect(() => {
    if (!rapper.backgroundAudioUrl) {
      return;
    }

    const track = {
      rapperId: rapper.id,
      src: rapper.backgroundAudioUrl,
    };
    const startPlayback = () => playRapperTrack(track);

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(startPlayback, { timeout: 1500 });
      return () => {
        window.cancelIdleCallback(idleId);
        stopPlayback();
      };
    }

    const timeoutId = window.setTimeout(startPlayback, 1500);
    return () => {
      window.clearTimeout(timeoutId);
      stopPlayback();
    };
  }, [playRapperTrack, stopPlayback, rapper.backgroundAudioUrl, rapper.id]);

  async function toggleFavorite() {
    const wasFavorite = pendingFavorite;
    setPendingFavorite(!wasFavorite);

    try {
      await toggleFavoriteRequest(rapper.id, wasFavorite);
      startTransition(() => {
        router.refresh();
      });
    } catch {
      setPendingFavorite(wasFavorite);
    }
  }

  async function submitRating(submission: RatingSubmission) {
    const response = await fetch("/api/ratings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        rapperId: rapper.id,
        ratings: submission.ratings,
        fondness: submission.fondness,
      }),
    });

    if (!response.ok) {
      throw new Error("rating request failed");
    }

    setPendingRating({
      userId: myRating?.userId ?? "anonymous",
      rapperId: rapper.id,
      ratings: submission.ratings,
      fondness: submission.fondness,
      createdAt: myRating?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    startTransition(() => {
      router.refresh();
      // Reveal the updated server profile together with the refreshed page.
      if (!pendingRating && taste.count < TASTE_THRESHOLD) setTasteOpen(true);
    });
  }

  useLayoutEffect(() => {
    const root = shellRef.current;
    if (!root) {
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const context = gsap.context(() => {
      gsap.fromTo(
        root.querySelectorAll(".hero-enter"),
        { opacity: 0, y: 34 },
        {
          opacity: 1,
          y: 0,
          duration: 0.9,
          stagger: 0.08,
          ease: "power3.out",
        },
      );
    }, shellRef);

    return () => context.revert();
  }, [rapper.id]);

  return (
    <main
      ref={shellRef}
      className="flex min-h-[calc(100dvh-var(--rr-chrome-offset,5rem))] flex-col bg-[#050505] px-4 py-4 text-white sm:px-6 lg:px-8 xl:h-[calc(100dvh-var(--rr-chrome-offset,5rem))] xl:max-h-[calc(100dvh-var(--rr-chrome-offset,5rem))] xl:overflow-hidden xl:py-3"
    >
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:54px_54px]" />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_10%,rgba(217,255,0,0.14),transparent_26%),radial-gradient(circle_at_82%_12%,rgba(255,46,91,0.16),transparent_30%),radial-gradient(circle_at_50%_80%,rgba(0,190,255,0.12),transparent_32%)]" />

      <div className="relative mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-3">
        <div className="hero-enter shrink-0">
          <PageHeader
            eyebrow="choose / inspect / rate"
            title="RapperRank"
            description="在详情页查看当前 Rapper 的视觉信息、能力画像和六维评分，在社区页浏览完整排行榜。"
            user={viewer}
          />
        </div>

        <div
          className="grid min-h-0 flex-1 grid-cols-1 gap-3 [grid-template-areas:'media'_'radar'] xl:grid-cols-[minmax(360px,0.88fr)_minmax(520px,1.12fr)] xl:grid-rows-[minmax(0,1fr)] xl:[grid-template-areas:'media_radar']"
        >
          <div className="hero-enter [grid-area:media] w-full self-start xl:h-full xl:min-h-0 xl:self-stretch">
            <RapperMediaPanel
              rapper={rapper}
              isFavorite={pendingFavorite}
              onToggleFavorite={toggleFavorite}
              actionSlot={
                <Button
                  asChild
                  variant="outline"
                  className="h-11 border-white/20 bg-black/35 px-3 text-sm font-black text-white backdrop-blur hover:bg-white/15 hover:text-white sm:h-10 sm:text-xs"
                >
                  <Link href={"/?from=" + encodeURIComponent(rapper.id)} prefetch={false}>
                    <Shuffle className="size-4" /> 换一个
                  </Link>
                </Button>
              }
            />
          </div>
          <div className="hero-enter relative z-10 min-h-[380px] [grid-area:radar] sm:min-h-[440px] xl:h-full xl:min-h-0">
            <RapperRadarChartLazy
              rapper={rapper}
              actionSlot={
                <div className="flex flex-wrap gap-2">
                  <Dialog open={tasteOpen} onOpenChange={setTasteOpen}>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="min-h-11 border-white/20 bg-transparent px-3 text-xs">
                        {taste.count < TASTE_THRESHOLD ? `口味 ${taste.count}/${TASTE_THRESHOLD}` : "我的口味"}
                      </Button>
                    </DialogTrigger>
                    <DialogContent aria-describedby={undefined} className="max-h-[88dvh] overflow-y-auto border-none bg-zinc-950 p-0 text-white sm:max-w-md">
                      <DialogTitle className="sr-only">我的口味</DialogTitle>
                      <TasteCard profile={taste} currentId={rapper.id} />
                    </DialogContent>
                  </Dialog>
                  <RatingDialog
                    rapper={rapper}
                    value={pendingRating?.ratings}
                    fondness={pendingRating?.fondness}
                    triggerLabel={pendingRating ? "改分" : "评分"}
                    onSubmit={submitRating}
                  />
                </div>
              }
            />
          </div>
        </div>
      </div>
    </main>
  );
}
