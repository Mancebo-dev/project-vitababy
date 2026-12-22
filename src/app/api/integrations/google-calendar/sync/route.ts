import { type NextRequest, NextResponse } from "next/server";
import {
  getActiveAdminGoogleIntegration,
  runFullBidirectionalSync,
  type SyncEntityType,
  syncEntityToGoogle,
  syncScheduleShiftsToGoogle,
} from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const integration = await getActiveAdminGoogleIntegration();
  if (!integration) {
    return NextResponse.json(
      { error: "Nenhuma conta Google Agenda conectada." },
      { status: 400 },
    );
  }

  let body: {
    entityType?: SyncEntityType;
    entityId?: string;
    scheduleId?: string;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  try {
    if (body.scheduleId) {
      const result = await syncScheduleShiftsToGoogle(body.scheduleId, {
        force: true,
      });
      return NextResponse.json({ ok: true, mode: "schedule", result });
    }

    if (body.entityType && body.entityId) {
      const validTypes: SyncEntityType[] = [
        "PLANNER_ITEM",
        "BOOKING",
        "ESCALA_SHIFT",
      ];
      if (!validTypes.includes(body.entityType)) {
        return NextResponse.json(
          { error: "Tipo de entidade inválido." },
          { status: 400 },
        );
      }
      const outcome = await syncEntityToGoogle(body.entityType, body.entityId, {
        force: true,
      });
      return NextResponse.json({ ok: true, mode: "entity", outcome });
    }

    const summary = await runFullBidirectionalSync(integration.id);
    return NextResponse.json({ ok: true, mode: "full", summary });
  } catch (err) {
    console.error("[GoogleCalendar Sync] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao sincronizar com Google Agenda.",
      },
      { status: 500 },
    );
  }
}
