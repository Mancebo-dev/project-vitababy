import { type NextRequest, NextResponse } from "next/server";
import {
  getActiveAdminGoogleIntegration,
  registerGoogleWebhook,
  stopGoogleWebhook,
} from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";
import { prisma } from "@/infrastructure/db/prisma";
import { generateRandomToken } from "@/infrastructure/security/crypto";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const integration = await getActiveAdminGoogleIntegration();
  if (!integration) {
    return NextResponse.json(
      { error: "Nenhuma conta Google Agenda conectada." },
      { status: 404 },
    );
  }

  const body = (await request.json()) as {
    calendarId?: string;
    calendarName?: string;
    autoSync?: boolean;
    inviteAttendees?: boolean;
    importExternalEvents?: boolean;
    regenerateFeedToken?: boolean;
  };

  const calendarChanged =
    Boolean(body.calendarId) && body.calendarId !== integration.calendarId;

  const updated = await prisma.googleCalendarIntegration.update({
    where: { id: integration.id },
    data: {
      ...(body.calendarId ? { calendarId: body.calendarId } : {}),
      ...(body.calendarName !== undefined
        ? { calendarName: body.calendarName }
        : {}),
      ...(typeof body.autoSync === "boolean"
        ? { autoSync: body.autoSync }
        : {}),
      ...(typeof body.inviteAttendees === "boolean"
        ? { inviteAttendees: body.inviteAttendees }
        : {}),
      ...(typeof body.importExternalEvents === "boolean"
        ? { importExternalEvents: body.importExternalEvents }
        : {}),
      ...(calendarChanged ? { syncToken: null } : {}),
      ...(body.regenerateFeedToken
        ? { icsFeedToken: generateRandomToken(24) }
        : {}),
    },
    select: {
      id: true,
      googleEmail: true,
      calendarId: true,
      calendarName: true,
      autoSync: true,
      inviteAttendees: true,
      importExternalEvents: true,
      icsFeedToken: true,
      lastSyncedAt: true,
      lastSyncStatus: true,
      lastSyncError: true,
    },
  });

  if (calendarChanged) {
    await stopGoogleWebhook(integration);
    const full = await prisma.googleCalendarIntegration.findUnique({
      where: { id: integration.id },
    });
    if (full) await registerGoogleWebhook(full);
  }

  return NextResponse.json({ ok: true, integration: updated });
}
