import { NextResponse } from "next/server";
import { getAdminNotifications } from "@/domain/services/AdminNotificationService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const payload = await getAdminNotifications(admin.user.id);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("[AdminNotifications GET] Error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar notificações." },
      { status: 500 },
    );
  }
}
