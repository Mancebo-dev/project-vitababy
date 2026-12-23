import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import {
  exchangeGoogleAuthCode,
  getGoogleOAuthRedirectUri,
  registerGoogleWebhook,
  resolveOriginFromHeaders,
} from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";
import { prisma } from "@/infrastructure/db/prisma";
import {
  encryptSecret,
  generateRandomToken,
  verifyOAuthState,
} from "@/infrastructure/security/crypto";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const baseUrl = resolveOriginFromHeaders(
    request.headers,
    request.nextUrl.origin,
  );
  const redirectUri = getGoogleOAuthRedirectUri(baseUrl);
  const redirectError = (code: string) => {
    const res = NextResponse.redirect(
      `${baseUrl}/admin/agenda?tab=integracao&gcal=${encodeURIComponent(code)}`,
    );
    res.cookies.delete("gcal_oauth_nonce");
    return res;
  };

  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.redirect(`${baseUrl}/login`);
  }

  const searchParams = request.nextUrl.searchParams;
  const oauthError = searchParams.get("error");
  if (oauthError) {
    return redirectError(`denied`);
  }

  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");
  if (!code || !stateParam) {
    return redirectError("missing_params");
  }

  const verified = verifyOAuthState(stateParam);
  const cookieStore = await cookies();
  const cookieNonce = cookieStore.get("gcal_oauth_nonce")?.value;

  if (
    !verified ||
    verified.userId !== admin.user.id ||
    !cookieNonce ||
    cookieNonce !== verified.nonce
  ) {
    return redirectError("invalid_state");
  }

  try {
    const tokens = await exchangeGoogleAuthCode(code, redirectUri);
    const existing = await prisma.googleCalendarIntegration.findUnique({
      where: { userId: admin.user.id },
    });

    const refreshTokenEnc = tokens.refreshToken
      ? encryptSecret(tokens.refreshToken)
      : existing?.refreshTokenEnc || "";

    if (!refreshTokenEnc) {
      return redirectError("no_refresh_token");
    }

    const integration = await prisma.googleCalendarIntegration.upsert({
      where: { userId: admin.user.id },
      create: {
        userId: admin.user.id,
        googleEmail: tokens.email,
        calendarId: "primary",
        calendarName: "Agenda Principal",
        accessTokenEnc: encryptSecret(tokens.accessToken),
        refreshTokenEnc,
        tokenExpiresAt: tokens.expiresAt,
        autoSync: true,
        inviteAttendees: false,
        importExternalEvents: true,
        icsFeedToken: generateRandomToken(24),
        lastSyncStatus: "OK",
      },
      update: {
        googleEmail: tokens.email,
        accessTokenEnc: encryptSecret(tokens.accessToken),
        refreshTokenEnc,
        tokenExpiresAt: tokens.expiresAt,
        lastSyncStatus: "OK",
        lastSyncError: null,
      },
    });

    // Attempt webhook registration when on HTTPS
    await registerGoogleWebhook(integration);

    const res = NextResponse.redirect(
      `${baseUrl}/admin/agenda?tab=integracao&gcal=connected`,
    );
    res.cookies.delete("gcal_oauth_nonce");
    return res;
  } catch (error) {
    console.error("[GoogleCalendar Callback] Error:", error);
    return redirectError("exchange_failed");
  }
}
