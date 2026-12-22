import { NextResponse } from "next/server";
import {
  getActiveAdminGoogleIntegration,
  stopGoogleWebhook,
} from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";
import { prisma } from "@/infrastructure/db/prisma";

export const dynamic = "force-dynamic";

export async function POST() {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const integration = await getActiveAdminGoogleIntegration();
  if (!integration) {
    return NextResponse.json({ ok: true });
  }

  await stopGoogleWebhook(integration);
  await prisma.googleCalendarIntegration.delete({
    where: { id: integration.id },
  });

  return NextResponse.json({ ok: true });
}
