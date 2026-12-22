import { NextResponse } from "next/server";
import {
  getActiveAdminGoogleIntegration,
  listGoogleCalendars,
} from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const integration = await getActiveAdminGoogleIntegration();
  if (!integration) {
    return NextResponse.json({ calendars: [] });
  }

  try {
    const calendars = await listGoogleCalendars(integration);
    return NextResponse.json({ calendars });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao listar agendas do Google.",
      },
      { status: 500 },
    );
  }
}
