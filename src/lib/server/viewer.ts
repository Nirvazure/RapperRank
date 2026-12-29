import { cookies } from "next/headers";
import { getAnonymousViewer } from "@/lib/server/auth-anonymous";
import { getAuthUser } from "@/lib/server/auth";
import { getLocalMockViewer, isLocalMockViewerEnabled } from "@/features/dev/local-mock.server";
import { ensureAuthenticatedUser } from "@/features/user/user.repository";
import { after } from "next/server";
import { mergeAnonymousIntoAuthenticated } from "@/features/user/user.merge";
import { SESSION_COOKIE_NAME } from "@/lib/server/session-cookie";
import { revalidateRapperPublicCache } from "@/features/rappers/rapper.cache";
import { prisma } from "@/lib/prisma";
import { isSessionExpired } from "@/lib/server/session";

export type Viewer = {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  isAuthenticated: boolean;
  sessionToken?: string;
  newSessionExpiresAt?: Date;
};

export type PageViewer = {
  userId?: string;
  displayName: string;
  avatarUrl?: string;
  isAuthenticated: boolean;
  sessionToken?: string;
};

async function retryGuestMigration(userId: string) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value.trim();
  if (token && await mergeAnonymousIntoAuthenticated(userId, token)) {
    // Server Components cannot invalidate tags while rendering.
    after(() => revalidateRapperPublicCache());
  }
}

export async function resolvePageViewer(): Promise<PageViewer> {
  if (isLocalMockViewerEnabled()) {
    return getLocalMockViewer();
  }

  const authUser = await getAuthUser();

  if (authUser) {
    const user = await ensureAuthenticatedUser(authUser);
    await retryGuestMigration(user.id);

    return {
      userId: user.id,
      displayName: user.displayName ?? "用户",
      avatarUrl: user.avatarUrl ?? undefined,
      isAuthenticated: true,
    };
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;

  if (!sessionToken) {
    return {
      displayName: "",
      isAuthenticated: false,
    };
  }

  const existing = await prisma.session.findUnique({
    where: { token: sessionToken },
    select: {
      userId: true,
      expiresAt: true,
    },
  });

  if (!existing || isSessionExpired(existing.expiresAt, new Date())) {
    return {
      displayName: "",
      isAuthenticated: false,
      sessionToken,
    };
  }

  return {
    userId: existing.userId,
    displayName: "",
    isAuthenticated: false,
    sessionToken,
  };
}

export async function getViewer(): Promise<Viewer> {
  if (isLocalMockViewerEnabled()) {
    return getLocalMockViewer();
  }

  const authUser = await getAuthUser();

  if (authUser) {
    const user = await ensureAuthenticatedUser(authUser);
    await retryGuestMigration(user.id);

    return {
      userId: user.id,
      displayName: user.displayName ?? "用户",
      avatarUrl: user.avatarUrl ?? undefined,
      isAuthenticated: true,
    };
  }

  const anonymous = await getAnonymousViewer();

  return {
    userId: anonymous.userId,
    displayName: "",
    isAuthenticated: false,
    sessionToken: anonymous.sessionToken,
    newSessionExpiresAt: anonymous.newSessionExpiresAt,
  };
}
