import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { safeSyncEntityToGoogle } from "@/domain/services/GoogleCalendarService";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";
import { prisma } from "@/infrastructure/db/prisma";

export const dynamic = "force-dynamic";

type ActionBody =
  | { action: "READ"; notificationKey: string }
  | { action: "READ_ALL"; notificationKeys: string[] }
  | { action: "DISMISS"; notificationKey: string }
  | { action: "SNOOZE"; notificationKey: string; minutes: number }
  | { action: "CONFIRM_BOOKING"; entityId: string; notificationKey?: string }
  | { action: "COMPLETE_PLANNER"; entityId: string; notificationKey?: string }
  | { action: "CONFIRM_SHIFT"; entityId: string; notificationKey?: string }
  | { action: "COMPLETE_SHIFT"; entityId: string; notificationKey?: string }
  | {
      action: "UPDATE_PREFERENCES";
      preferences: {
        browserEnabled?: boolean;
        notifyEvents?: boolean;
        notifyBookings?: boolean;
        notifyEscalas?: boolean;
        bookingLeadHours?: number;
        escalaLeadHours?: number;
        eventLeadMinutes?: number;
      };
    };

export async function POST(request: NextRequest) {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const userId = admin.user.id;
  const body = (await request.json()) as ActionBody;

  try {
    switch (body.action) {
      case "READ": {
        await prisma.adminNotificationState.upsert({
          where: {
            userId_notificationKey: {
              userId,
              notificationKey: body.notificationKey,
            },
          },
          create: {
            userId,
            notificationKey: body.notificationKey,
            readAt: new Date(),
          },
          update: { readAt: new Date() },
        });
        break;
      }

      case "READ_ALL": {
        const now = new Date();
        for (const key of body.notificationKeys || []) {
          await prisma.adminNotificationState.upsert({
            where: {
              userId_notificationKey: { userId, notificationKey: key },
            },
            create: { userId, notificationKey: key, readAt: now },
            update: { readAt: now },
          });
        }
        break;
      }

      case "DISMISS": {
        const now = new Date();
        await prisma.adminNotificationState.upsert({
          where: {
            userId_notificationKey: {
              userId,
              notificationKey: body.notificationKey,
            },
          },
          create: {
            userId,
            notificationKey: body.notificationKey,
            readAt: now,
            dismissedAt: now,
          },
          update: { readAt: now, dismissedAt: now },
        });
        break;
      }

      case "SNOOZE": {
        const mins = Math.max(5, Math.min(7 * 24 * 60, body.minutes || 60));
        const snoozedUntil = new Date(Date.now() + mins * 60_000);
        await prisma.adminNotificationState.upsert({
          where: {
            userId_notificationKey: {
              userId,
              notificationKey: body.notificationKey,
            },
          },
          create: {
            userId,
            notificationKey: body.notificationKey,
            snoozedUntil,
          },
          update: { snoozedUntil },
        });
        break;
      }

      case "CONFIRM_BOOKING": {
        await prisma.booking.update({
          where: { id: body.entityId },
          data: { status: "CONFIRMED" },
        });
        await safeSyncEntityToGoogle("BOOKING", body.entityId);
        revalidatePath("/admin/agenda");
        revalidatePath("/admin/agendamentos");
        break;
      }

      case "COMPLETE_PLANNER": {
        await prisma.plannerItem.update({
          where: { id: body.entityId },
          data: { status: "COMPLETED", isCompleted: true },
        });
        await safeSyncEntityToGoogle("PLANNER_ITEM", body.entityId);
        revalidatePath("/admin/agenda");
        break;
      }

      case "CONFIRM_SHIFT": {
        await prisma.clientScheduleShift.update({
          where: { id: body.entityId },
          data: { status: "CONFIRMED" },
        });
        await safeSyncEntityToGoogle("ESCALA_SHIFT", body.entityId);
        revalidatePath("/admin/agenda");
        revalidatePath("/admin/escalas");
        break;
      }

      case "COMPLETE_SHIFT": {
        await prisma.clientScheduleShift.update({
          where: { id: body.entityId },
          data: { status: "COMPLETED" },
        });
        await safeSyncEntityToGoogle("ESCALA_SHIFT", body.entityId);
        revalidatePath("/admin/agenda");
        revalidatePath("/admin/escalas");
        break;
      }

      case "UPDATE_PREFERENCES": {
        const p = body.preferences;
        const clampHours = (val?: number) =>
          typeof val === "number" && Number.isFinite(val)
            ? Math.max(1, Math.min(168, Math.round(val)))
            : undefined;
        const clampMinutes = (val?: number) =>
          typeof val === "number" && Number.isFinite(val)
            ? Math.max(5, Math.min(1440, Math.round(val)))
            : undefined;

        const bookingLeadHours = clampHours(p.bookingLeadHours);
        const escalaLeadHours = clampHours(p.escalaLeadHours);
        const eventLeadMinutes = clampMinutes(p.eventLeadMinutes);

        await prisma.notificationPreference.upsert({
          where: { userId },
          create: {
            userId,
            browserEnabled: p.browserEnabled ?? true,
            notifyEvents: p.notifyEvents ?? true,
            notifyBookings: p.notifyBookings ?? true,
            notifyEscalas: p.notifyEscalas ?? true,
            bookingLeadHours: bookingLeadHours ?? 24,
            escalaLeadHours: escalaLeadHours ?? 24,
            eventLeadMinutes: eventLeadMinutes ?? 30,
          },
          update: {
            ...(typeof p.browserEnabled === "boolean"
              ? { browserEnabled: p.browserEnabled }
              : {}),
            ...(typeof p.notifyEvents === "boolean"
              ? { notifyEvents: p.notifyEvents }
              : {}),
            ...(typeof p.notifyBookings === "boolean"
              ? { notifyBookings: p.notifyBookings }
              : {}),
            ...(typeof p.notifyEscalas === "boolean"
              ? { notifyEscalas: p.notifyEscalas }
              : {}),
            ...(bookingLeadHours !== undefined ? { bookingLeadHours } : {}),
            ...(escalaLeadHours !== undefined ? { escalaLeadHours } : {}),
            ...(eventLeadMinutes !== undefined ? { eventLeadMinutes } : {}),
          },
        });
        break;
      }

      default:
        return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[AdminNotifications POST] Error:", err);
    return NextResponse.json(
      { error: "Erro ao processar ação de notificação." },
      { status: 500 },
    );
  }
}
