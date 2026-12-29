import { createClient } from "@/lib/supabase/server";
import { ok } from "@/lib/server/response";
import { SESSION_COOKIE_NAME } from "@/lib/server/session-cookie";

export async function POST() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) return ok({ success: false }, { status: 502 });
  const response = ok({ success: true });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
