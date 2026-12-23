import { type NextRequest, NextResponse } from "next/server";
import {
  buildGoogleOAuthConsentUrl,
  getGoogleOAuthRedirectUri,
  isGoogleCalendarConfigured,
  resolveOriginFromHeaders,
} from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";
import {
  generateRandomToken,
  signOAuthState,
} from "@/infrastructure/security/crypto";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = resolveOriginFromHeaders(
    request.headers,
    request.nextUrl.origin,
  );
  const redirectUri = getGoogleOAuthRedirectUri(origin);

  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!isGoogleCalendarConfigured()) {
    return NextResponse.redirect(
      `${origin}/admin/agenda?tab=integracao&gcal=not_configured`,
    );
  }

  const nonce = generateRandomToken(16);
  const state = signOAuthState({
    userId: admin.user.id,
    nonce,
    ts: Date.now(),
  });

  const authUrl = buildGoogleOAuthConsentUrl(state, redirectUri);
  const response = NextResponse.redirect(authUrl);
  response.cookies.set("gcal_oauth_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    maxAge: 15 * 60,
    path: "/api/integrations/google-calendar",
  });

  return response;
}
