import { type NextRequest, NextResponse } from "next/server";
import { pullChangesFromGoogle } from "@/domain/services/GoogleCalendarService";
import { prisma } from "@/infrastructure/db/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const channelId = request.headers.get("x-goog-channel-id");
  const channelToken = request.headers.get("x-goog-channel-token");
  const resourceState = request.headers.get("x-goog-resource-state");

  if (!channelId || !channelToken) {
    return NextResponse.json({ error: "Missing headers" }, { status: 400 });
  }

  const integration = await prisma.googleCalendarIntegration.findUnique({
    where: { webhookChannelId: channelId },
  });

  if (!integration || integration.webhookToken !== channelToken) {
    return NextResponse.json({ error: "Invalid channel" }, { status: 403 });
  }

  if (resourceState === "sync") {
    return NextResponse.json({ ok: true, state: "sync" });
  }

  try {
    const summary = await pullChangesFromGoogle(integration.id);
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    console.error("[GoogleCalendar Webhook] Error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
