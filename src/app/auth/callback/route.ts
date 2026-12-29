import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { SESSION_COOKIE_NAME } from "@/lib/server/session-cookie";
import { ensureAuthenticatedUser } from "@/features/user/user.repository";
import { mergeAnonymousIntoAuthenticated } from "@/features/user/user.merge";
import { revalidateRapperPublicCache } from "@/features/rappers/rapper.cache";

export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const failure = new URL("/login?error=auth_callback_failed", origin);
  if (!code) return NextResponse.redirect(failure);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(failure);

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value.trim();
  const favorites = new URL("/favorites", origin);
  if (token) {
    let rankingChanged: boolean;
    try {
      const user = await ensureAuthenticatedUser(data.user);
      rankingChanged = await mergeAnonymousIntoAuthenticated(user.id, token);
    } catch {
      // OAuth succeeded. Preserve the guest cookie so the authenticated viewer
      // can retry the transaction on the next request without reusing the code.
      console.error("Guest migration deferred until the next authenticated request.");
      return NextResponse.redirect(favorites);
    }
    cookieStore.delete(SESSION_COOKIE_NAME);
    if (rankingChanged) revalidateRapperPublicCache();
  }

  return NextResponse.redirect(favorites);
}
