import { FavoritesPageClient } from "@/components/favorites/FavoritesPageClient";
import { resolvePageViewer } from "@/lib/server/viewer";
import { getViewerFavorites, getViewerRatingsPage } from "@/features/user/user.server";
import { getViewerTaste } from "@/features/ratings/taste.server";

export default async function FavoritesPage() {
  const viewer = await resolvePageViewer();
  const [favorites, ratingsPage, taste] = await Promise.all([
    viewer.userId ? getViewerFavorites(viewer.userId) : [],
    viewer.userId ? getViewerRatingsPage(viewer.userId) : {
      items: [], page: 1, pageSize: 6, total: 0, totalPages: 1,
    },
    getViewerTaste(viewer.userId),
  ]);

  return (
    <FavoritesPageClient
      favoriteRappers={favorites}
      ratingsPage={ratingsPage}
      viewer={{ displayName: viewer.displayName, avatarUrl: viewer.avatarUrl, isAuthenticated: viewer.isAuthenticated }}
      taste={taste}
    />
  );
}
