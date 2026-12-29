import { revalidateTag, unstable_cache } from "next/cache";
import {
  listAllRappers,
  listTopRappers,
} from "@/features/rappers/rapper.repository";

const REVALIDATE_SECONDS = 60;

export function getCachedAllRappers() {
  return unstable_cache(
    async () => listAllRappers(),
    ["rappers-all"],
    { revalidate: REVALIDATE_SECONDS, tags: ["rappers:all"] },
  )();
}

export function getCachedTopRappers(limit: number) {
  return unstable_cache(
    async () => listTopRappers(limit),
    [`rappers-top:${limit}`],
    { revalidate: REVALIDATE_SECONDS, tags: [`rappers:top:${limit}`] },
  )();
}

export function revalidateRapperPublicCache(topLimit = 10) {
  for (const tag of ["rappers:all", `rappers:top:${topLimit}`]) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // The write has committed. Let this entry expire normally and try the next tag.
      console.error(`Cache invalidation failed for ${tag}. Falling back to timed revalidation.`);
    }
  }
}
