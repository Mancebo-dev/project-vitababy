import { addHours, addMinutes, format, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { prisma } from "@/infrastructure/db/prisma";

export type NotificationCategory = "EVENT" | "BOOKING" | "ESCALA";

export interface NotificationPreferenceDTO {
  browserEnabled: boolean;
  notifyEvents: boolean;
  notifyBookings: boolean;
  notifyEscalas: boolean;
  bookingLeadHours: number;
  escalaLeadHours: number;
  eventLeadMinutes: number;
}

export interface AdminNotificationItem {
  key: string;
  category: NotificationCategory;
  entityType: "PLANNER_ITEM" | "BOOKING" | "ESCALA_SHIFT";
  entityId: string;
  title: string;
  subtitle: string;
  message: string;
  scheduledFor: string;
  timeLabel: string | null;
  isOverdue: boolean;
  isUrgent: boolean;
  isRead: boolean;
  status: string;
  color: string;
  clientName: string | null;
  clientPhone: string | null;
  professionalName: string | null;
  whatsappMessage: string;
  actionUrl: string;
  googleHtmlLink: string | null;
}

export interface AdminNotificationsPayload {
  items: AdminNotificationItem[];
  unreadCount: number;
  countsByCategory: {
    all: number;
    EVENT: number;
    BOOKING: number;
    ESCALA: number;
  };
  preferences: NotificationPreferenceDTO;
}

const DEFAULT_PREFERENCES: NotificationPreferenceDTO = {
  browserEnabled: true,
  notifyEvents: true,
  notifyBookings: true,
  notifyEscalas: true,
  bookingLeadHours: 24,
  escalaLeadHours: 24,
  eventLeadMinutes: 30,
};

function combineCalendarDateAndTime(date: Date, time?: string | null): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();
  if (time) {
    const match = time.trim().match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      const hh = Number.parseInt(match[1], 10);
      const mm = Number.parseInt(match[2], 10);
      // Convert America/Sao_Paulo (-03:00) wall time to UTC
      return new Date(Date.UTC(y, m, d, hh + 3, mm, 0));
    }
  }
  return new Date(Date.UTC(y, m, d, 12, 0, 0)); // 09:00 BRT
}

function formatPtDate(date: Date): string {
  const local = new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  return format(local, "dd/MM/yyyy", { locale: ptBR });
}

export async function getAdminNotifications(
  userId: string,
): Promise<AdminNotificationsPayload> {
  const now = new Date();
  const todayStart = startOfDay(now);
  // Wide UTC start for date-only records stored at UTC midnight
  const todayUtcStart = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0),
  );

  const [prefRow, stateRows, googleLinks] = await Promise.all([
    prisma.notificationPreference.findUnique({ where: { userId } }),
    prisma.adminNotificationState.findMany({ where: { userId } }),
    prisma.googleCalendarEventLink.findMany({
      where: { syncStatus: "SYNCED" },
      select: { entityType: true, entityId: true, googleHtmlLink: true },
    }),
  ]);

  const preferences: NotificationPreferenceDTO = prefRow
    ? {
        browserEnabled: prefRow.browserEnabled,
        notifyEvents: prefRow.notifyEvents,
        notifyBookings: prefRow.notifyBookings,
        notifyEscalas: prefRow.notifyEscalas,
        bookingLeadHours: prefRow.bookingLeadHours,
        escalaLeadHours: prefRow.escalaLeadHours,
        eventLeadMinutes: prefRow.eventLeadMinutes,
      }
    : DEFAULT_PREFERENCES;

  const stateMap = new Map(stateRows.map((s) => [s.notificationKey, s]));
  const linkMap = new Map(
    googleLinks.map((l) => [`${l.entityType}:${l.entityId}`, l.googleHtmlLink]),
  );

  const bookingHorizon = addHours(now, preferences.bookingLeadHours);
  const escalaHorizon = addHours(now, preferences.escalaLeadHours);
  const eventHorizon = addMinutes(
    now,
    Math.max(preferences.eventLeadMinutes, 1440),
  );

  const [plannerItems, bookings, shifts] = await Promise.all([
    preferences.notifyEvents
      ? prisma.plannerItem.findMany({
          where: {
            isCompleted: false,
            status: { notIn: ["COMPLETED", "CANCELLED"] },
          },
          orderBy: [{ date: "asc" }, { startTime: "asc" }],
        })
      : Promise.resolve([]),
    preferences.notifyBookings
      ? prisma.booking.findMany({
          where: {
            OR: [
              { status: "PENDING" },
              {
                status: { in: ["CONFIRMED", "POSTPONED"] },
                scheduleSlot: {
                  date: {
                    gte: todayUtcStart,
                    lte: bookingHorizon,
                  },
                },
              },
            ],
          },
          include: {
            client: true,
            professional: true,
            packages: true,
            scheduleSlot: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    preferences.notifyEscalas
      ? prisma.clientScheduleShift.findMany({
          where: {
            status: { in: ["SCHEDULED", "CONFIRMED", "POSTPONED"] },
            date: {
              gte: todayUtcStart,
              lte: escalaHorizon,
            },
          },
          include: {
            schedule: { include: { client: true } },
            professional: true,
          },
          orderBy: [{ date: "asc" }, { startTime: "asc" }],
        })
      : Promise.resolve([]),
  ]);

  const rawItems: AdminNotificationItem[] = [];

  // 1. Planner Events / Reminders / Postponed items
  for (const pi of plannerItems) {
    const isReminderOrPostponed =
      pi.type === "REMINDER" ||
      Boolean(pi.notifyAt) ||
      pi.status === "POSTPONED";
    const eventMoment = pi.notifyAt
      ? new Date(pi.notifyAt)
      : combineCalendarDateAndTime(pi.date, pi.startTime);

    const isWithinWindow =
      eventMoment.getTime() <= eventHorizon.getTime() &&
      eventMoment.getTime() >= todayStart.getTime() - 14 * 24 * 60 * 60 * 1000;

    if (!isReminderOrPostponed && !isWithinWindow) continue;

    const key = `PLANNER:${pi.id}:${pi.status}`;
    const state = stateMap.get(key);
    if (state?.dismissedAt) continue;
    if (state?.snoozedUntil && state.snoozedUntil.getTime() > now.getTime()) {
      continue;
    }

    const isOverdue =
      pi.notifyAt !== null
        ? new Date(pi.notifyAt).getTime() < now.getTime()
        : eventMoment.getTime() < todayStart.getTime();
    const isUrgent = isOverdue || pi.status === "POSTPONED";

    const dateStr = formatPtDate(pi.date);
    const timeLabel = pi.startTime
      ? `${pi.startTime}${pi.endTime ? ` às ${pi.endTime}` : ""}`
      : "Dia inteiro";

    rawItems.push({
      key,
      category: "EVENT",
      entityType: "PLANNER_ITEM",
      entityId: pi.id,
      title: pi.title,
      subtitle: `${dateStr} • ${timeLabel}`,
      message:
        pi.reminderNote ||
        pi.description ||
        (pi.status === "POSTPONED"
          ? "Evento marcado como adiado — verifique reagendamento."
          : "Evento/lembrete próximo na sua agenda."),
      scheduledFor: eventMoment.toISOString(),
      timeLabel,
      isOverdue,
      isUrgent,
      isRead: Boolean(state?.readAt),
      status: pi.status,
      color: pi.color || "#ae4d30",
      clientName: pi.clientName || null,
      clientPhone: pi.clientPhone || null,
      professionalName: null,
      whatsappMessage: `Olá${pi.clientName ? ` ${pi.clientName}` : ""}! Lembrete Vita Baby: *${pi.title}* em ${dateStr}${pi.startTime ? ` às ${pi.startTime}` : ""}.`,
      actionUrl: "/admin/agenda?tab=planner",
      googleHtmlLink: linkMap.get(`PLANNER_ITEM:${pi.id}`) || null,
    });
  }

  // 2. Bookings (PENDING always shown, CONFIRMED/POSTPONED within lead window)
  for (const b of bookings) {
    const slotMoment = combineCalendarDateAndTime(
      b.scheduleSlot.date,
      b.scheduleSlot.startTime,
    );
    const isPending = b.status === "PENDING";
    const key = `BOOKING:${b.id}:${b.status}`;
    const state = stateMap.get(key);
    if (state?.dismissedAt) continue;
    if (state?.snoozedUntil && state.snoozedUntil.getTime() > now.getTime()) {
      continue;
    }

    const pkgNames =
      b.packages.map((p) => p.name).join(" + ") || "Atendimento Vita Baby";
    const dateStr = formatPtDate(b.scheduleSlot.date);
    const timeLabel = b.scheduleSlot.startTime
      ? `${b.scheduleSlot.startTime}${b.scheduleSlot.endTime ? ` às ${b.scheduleSlot.endTime}` : ""}`
      : "Horário a definir";

    const isOverdue = slotMoment.getTime() < now.getTime();
    const isUrgent = isPending || b.status === "POSTPONED";

    rawItems.push({
      key,
      category: "BOOKING",
      entityType: "BOOKING",
      entityId: b.id,
      title: isPending
        ? `Confirmar: ${b.client.name}`
        : `Atendimento: ${b.client.name}`,
      subtitle: `${dateStr} • ${timeLabel}`,
      message: `${pkgNames} com ${b.professional.name}.`,
      scheduledFor: slotMoment.toISOString(),
      timeLabel,
      isOverdue,
      isUrgent,
      isRead: Boolean(state?.readAt),
      status: b.status,
      color: b.professional.color || "#ae4d30",
      clientName: b.client.name,
      clientPhone: b.client.phone || null,
      professionalName: b.professional.name,
      whatsappMessage: `Olá, ${b.client.name}! Confirmando seu atendimento Vita Baby (${pkgNames}) com ${b.professional.name} em ${dateStr}${b.scheduleSlot.startTime ? ` às ${b.scheduleSlot.startTime}` : ""}.`,
      actionUrl: "/admin/agenda?tab=agendamentos",
      googleHtmlLink: linkMap.get(`BOOKING:${b.id}`) || null,
    });
  }

  // 3. Escalas / Shifts within lead window
  for (const s of shifts) {
    const shiftMoment = combineCalendarDateAndTime(s.date, s.startTime);
    const key = `ESCALA_SHIFT:${s.id}:${s.status}`;
    const state = stateMap.get(key);
    if (state?.dismissedAt) continue;
    if (state?.snoozedUntil && state.snoozedUntil.getTime() > now.getTime()) {
      continue;
    }

    const client = s.schedule.client;
    const dateStr = formatPtDate(s.date);
    const timeLabel = s.startTime
      ? `${s.startTime}${s.endTime ? ` às ${s.endTime}` : ""}`
      : "Plantão / Dia Todo";

    const isOverdue = shiftMoment.getTime() < now.getTime();
    const isUrgent = s.status === "POSTPONED";

    rawItems.push({
      key,
      category: "ESCALA",
      entityType: "ESCALA_SHIFT",
      entityId: s.id,
      title: `Plantão: ${client.name}`,
      subtitle: `${dateStr} • ${timeLabel}`,
      message: `Assessora: ${s.professional.name} • ${s.schedule.title || `Escala ${s.schedule.month}`}.`,
      scheduledFor: shiftMoment.toISOString(),
      timeLabel,
      isOverdue,
      isUrgent,
      isRead: Boolean(state?.readAt),
      status: s.status,
      color: s.professional.color || "#0284c7",
      clientName: client.name,
      clientPhone: client.phone || null,
      professionalName: s.professional.name,
      whatsappMessage: `Olá, ${client.name}! Lembrete de plantão Vita Baby com ${s.professional.name} em ${dateStr} (${timeLabel}).`,
      actionUrl: "/admin/agenda?tab=escalas",
      googleHtmlLink: linkMap.get(`ESCALA_SHIFT:${s.id}`) || null,
    });
  }

  // Sort: urgent/pending first, then overdue, then chronological
  const sorted = rawItems.sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
    if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    return (
      new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()
    );
  });

  const unreadCount = sorted.filter((i) => !i.isRead).length;
  const countsByCategory = {
    all: sorted.length,
    EVENT: sorted.filter((i) => i.category === "EVENT").length,
    BOOKING: sorted.filter((i) => i.category === "BOOKING").length,
    ESCALA: sorted.filter((i) => i.category === "ESCALA").length,
  };

  return {
    items: sorted,
    unreadCount,
    countsByCategory,
    preferences,
  };
}
