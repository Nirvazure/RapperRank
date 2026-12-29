import { notFound, redirect } from "next/navigation";
import { pickNextArtist } from "@/features/ratings/taste.server";
import { resolvePageViewer } from "@/lib/server/viewer";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const [viewer, params] = await Promise.all([resolvePageViewer(), searchParams]);
  const rapperId = await pickNextArtist(viewer.userId, params.from);
  if (!rapperId) notFound();

  // A refresh after saving a rating must keep the current artist and the open profile.
  redirect("/rank/" + encodeURIComponent(rapperId));
}
