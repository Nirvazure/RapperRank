"use client";

import Link from "next/link";
import { ArrowUpRight, Share2 } from "lucide-react";
import { useState } from "react";
import { RATING_LABELS } from "@/lib/constants";
import { formatScore } from "@/features/ratings/rating.utils";
import { TASTE_THRESHOLD, tasteShareText, tasteTitle, type TasteProfile } from "@/features/ratings/taste";

function ShareTaste({ profile }: { profile: TasteProfile }) {
  const text = tasteShareText(profile);
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");

  async function share() {
    setStatus("idle");
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error && typeof error === "object" && "name" in error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <>
      <button type="button" onClick={share} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-lime-200 px-3 text-sm font-black text-black hover:bg-lime-100">
        <Share2 className="size-4" /> 分享我的口味
      </button>
      <div className="col-span-full text-xs leading-5 text-white/60" role="status">
        {status === "copied" ? "已复制口味摘要，可以粘贴分享。" :
          status === "manual" ? "请长按或选中下方文字复制。" :
          "仅分享口味标签、人数与均分，不含昵称和单人评分。"}
        {status === "manual" && (
          <textarea aria-label="口味分享文字" readOnly value={text} onFocus={(event) => event.currentTarget.select()}
            className="mt-2 block min-h-28 w-full rounded-md border border-white/20 bg-black p-2 text-sm text-white" />
        )}
      </div>
    </>
  );
}

export function TasteCard({ profile, currentId }: { profile: TasteProfile; currentId?: string }) {
  const { count, dimensions } = profile;
  const ready = count >= TASTE_THRESHOLD;
  const even = ready && dimensions.every(({ mean }) => mean === dimensions[0].mean);
  const nextHref = currentId ? "/?from=" + encodeURIComponent(currentId) : "/";

  return (
    <section aria-label="个人口味" className="min-w-0 rounded-xl border border-lime-200/20 bg-zinc-950 p-4 text-white sm:p-5">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 pr-6 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-lime-200">
        {currentId ? (
          <Link href="/favorites" prefetch={false} className="inline-flex min-h-8 items-center gap-1 hover:underline">
            个人中心 <ArrowUpRight className="size-3" />
          </Link>
        ) : <span>RapperRank / Taste</span>}
        <span className="text-white/60">{ready ? "已评 " + count + " 位歌手" : count + " / " + TASTE_THRESHOLD}</span>
      </div>
      <h2 className="break-words text-xl font-black leading-tight sm:text-2xl">{tasteTitle(profile)}</h2>
      {ready ? (
        <>
          <p className="mt-2 text-xs leading-5 text-white/65">
            {even ? "六个维度的均分相同，再听几位看看变化。" : "按你的六维均分排列，右侧标出该项获你最高分的歌手。"}
          </p>
          <div className="my-4 grid gap-x-7 gap-y-3 md:grid-cols-2">
            {dimensions.map(({ key, mean, artist }, index) => {
              const highlight = !even && index < 2;
              return (
                <div key={key} className="min-w-0">
                  <div className="mb-1 flex min-w-0 items-baseline gap-2">
                    <span className={"shrink-0 text-sm font-bold " + (highlight ? "text-lime-200" : "text-white")}>{RATING_LABELS[key]}</span>
                    <span className="min-w-0 flex-1 truncate text-right text-xs text-white/65" title={artist}>{artist}</span>
                    <span className="font-mono text-sm font-black">{formatScore(mean)}</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-white/10">
                    <div className={highlight ? "h-full bg-lime-200" : "h-full bg-white/45"} style={{ width: (mean / 5) * 100 + "%" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="my-3 flex gap-1.5" aria-hidden>
            {Array.from({ length: TASTE_THRESHOLD }, (_, index) => (
              <span key={index} className={"h-1 flex-1 rounded-full " + (index < count ? "bg-lime-200" : "bg-white/15")} />
            ))}
          </div>
          <p className="mb-4 text-sm leading-6 text-white/75">
            再评 {TASTE_THRESHOLD - count} 位不同歌手，看看你在哪些维度打分最高。
          </p>
        </>
      )}
      <div className={ready ? "grid grid-cols-1 gap-2 min-[360px]:grid-cols-2" : "grid gap-2"}>
        <Link href={nextHref} prefetch={false} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md border border-white/20 px-3 text-sm font-bold hover:bg-white/10">
          {ready ? "继续探索" : "评下一位"} <ArrowUpRight className="size-4" />
        </Link>
        {ready && <ShareTaste key={tasteShareText(profile)} profile={profile} />}
      </div>
    </section>
  );
}
