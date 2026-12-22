import { type NextRequest, NextResponse } from "next/server";
import { getAllCalendarExportEvents } from "@/domain/services/GoogleCalendarService";
import { prisma } from "@/infrastructure/db/prisma";
import { buildIcsDocument } from "@/utils/calendar-links";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!token) {
    return NextResponse.json({ error: "Token ausente." }, { status: 400 });
  }

  const integration = await prisma.googleCalendarIntegration.findUnique({
    where: { icsFeedToken: token },
    select: { id: true },
  });

  if (!integration) {
    return NextResponse.json(
      { error: "Feed não encontrado." },
      { status: 404 },
    );
  }

  const events = await getAllCalendarExportEvents();
  const ics = buildIcsDocument(events, "Vita Baby — Agenda & Escalas");

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="vitababy-agenda.ics"',
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
