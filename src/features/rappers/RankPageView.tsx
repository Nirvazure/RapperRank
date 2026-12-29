import { AppShell } from "@/components/layout/AppShell";
import { getRapperPageData } from "@/features/rappers/rapper.server";
import { resolvePageViewer } from "@/lib/server/viewer";
import { getViewerTaste } from "@/features/ratings/taste.server";

export async function RankPageView({ rapperId }: { rapperId: string }) {
  const viewer = await resolvePageViewer();
  const [data, taste] = await Promise.all([
    getRapperPageData(rapperId, viewer.userId),
    getViewerTaste(viewer.userId),
  ]);

  return (
    <AppShell
      key={rapperId}
      rapper={data.rapper}
      isFavorite={data.isFavorite}
      myRating={data.myRating}
      viewer={{ displayName: viewer.displayName, avatarUrl: viewer.avatarUrl, isAuthenticated: viewer.isAuthenticated }}
      taste={taste}
    />
  );
}
