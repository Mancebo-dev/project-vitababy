"use server";

import type { Prisma } from "@prisma/client";
import { startOfDay } from "date-fns";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  safeDeleteEntityFromGoogle,
  safeSyncEntityToGoogle,
} from "@/domain/services/GoogleCalendarService";
import { auth } from "@/infrastructure/auth/auth";
import { prisma } from "@/infrastructure/db/prisma";

const VALID_PLANNER_TYPES = new Set(["EVENT", "REMINDER", "NOTE"]);

const VALID_PLANNER_STATUSES = new Set([
  "SCHEDULED",
  "CONFIRMED",
  "POSTPONED",
  "COMPLETED",
  "CANCELLED",
]);

const VALID_BOOKING_STATUSES = new Set([
  "PENDING",
  "SCHEDULED",
  "CONFIRMED",
  "POSTPONED",
  "COMPLETED",
  "CANCELLED",
]);

async function requireAdminSession() {
  const headersList = await headers();
  const session = await auth.api.getSession({ headers: headersList });
  if (!session?.user) {
    throw new Error("Acesso não autorizado.");
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user?.role !== "admin") {
    throw new Error("Apenas administradores podem gerenciar a agenda.");
  }
  return session;
}

function revalidateAgendaPaths() {
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/escalas");
  revalidatePath("/admin/agendamentos");
  revalidatePath("/admin");
}

export type PlannerItemInput = {
  title: string;
  description?: string | null;
  type: string;
  status?: string;
  date: Date | string;
  endDate?: Date | string | null;
  startTime?: string | null;
  endTime?: string | null;
  color?: string | null;
  notifyAt?: Date | string | null;
  reminderMinutes?: number | null;
  reminderNote?: string | null;
  clientName?: string | null;
  clientPhone?: string | null;
  professionalId?: string | null;
};

function sanitizePlannerPayload(data: PlannerItemInput) {
  const title = data.title?.trim() ?? "";
  if (title.length === 0) {
    throw new Error("O título é obrigatório.");
  }

  const type = VALID_PLANNER_TYPES.has(data.type) ? data.type : "EVENT";
  const status =
    data.status && VALID_PLANNER_STATUSES.has(data.status)
      ? data.status
      : "SCHEDULED";

  const date = new Date(data.date);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Data inicial inválida.");
  }

  let endDate: Date | null = null;
  if (data.endDate) {
    const parsedEnd = new Date(data.endDate);
    if (Number.isNaN(parsedEnd.getTime())) {
      throw new Error("Data final inválida.");
    }
    if (startOfDay(parsedEnd) < startOfDay(date)) {
      throw new Error(
        "A data final deve ser igual ou posterior à data inicial.",
      );
    }
    endDate = parsedEnd;
  }

  let notifyAt: Date | null = null;
  if (data.notifyAt) {
    const parsedNotify = new Date(data.notifyAt);
    if (Number.isNaN(parsedNotify.getTime())) {
      throw new Error("Data de notificação inválida.");
    }
    notifyAt = parsedNotify;
  }

  const reminderMinutes =
    typeof data.reminderMinutes === "number" &&
    Number.isFinite(data.reminderMinutes)
      ? Math.max(0, Math.round(data.reminderMinutes))
      : null;

  return {
    title,
    description: data.description?.trim() || null,
    type,
    status,
    date,
    endDate,
    startTime: data.startTime?.trim() || null,
    endTime: data.endTime?.trim() || null,
    color: data.color?.trim() || "#ae4d30",
    notifyAt,
    reminderMinutes,
    reminderNote: data.reminderNote?.trim() || null,
    clientName: data.clientName?.trim() || null,
    clientPhone: data.clientPhone?.trim() || null,
    professionalId: data.professionalId?.trim() || null,
    isCompleted: status === "COMPLETED",
  };
}

export async function createPlannerItem(data: PlannerItemInput) {
  await requireAdminSession();
  const payload = sanitizePlannerPayload(data);

  const created = await prisma.plannerItem.create({
    data: payload,
  });

  await safeSyncEntityToGoogle("PLANNER_ITEM", created.id);
  revalidateAgendaPaths();
}

export async function updatePlannerItem(id: string, data: PlannerItemInput) {
  await requireAdminSession();
  if (!id) {
    throw new Error("Identificador do item não informado.");
  }

  const payload = sanitizePlannerPayload(data);

  await prisma.plannerItem.update({
    where: { id },
    data: payload,
  });

  await safeSyncEntityToGoogle("PLANNER_ITEM", id);
  revalidateAgendaPaths();
}

export async function togglePlannerItemCompleted(
  id: string,
  isCompleted: boolean,
) {
  await requireAdminSession();
  if (!id) {
    throw new Error("Identificador do item não informado.");
  }

  await prisma.plannerItem.update({
    where: { id },
    data: {
      isCompleted,
      status: isCompleted ? "COMPLETED" : "SCHEDULED",
    },
  });

  await safeSyncEntityToGoogle("PLANNER_ITEM", id);
  revalidateAgendaPaths();
}

export async function deletePlannerItem(id: string) {
  await requireAdminSession();
  await safeDeleteEntityFromGoogle("PLANNER_ITEM", id);
  await prisma.plannerItem.delete({
    where: { id },
  });
  revalidateAgendaPaths();
}

export async function updateBookingStatusFromAgenda(
  bookingId: string,
  status: string,
) {
  await requireAdminSession();
  if (!VALID_BOOKING_STATUSES.has(status)) {
    throw new Error("Status de agendamento inválido.");
  }

  await prisma.booking.update({
    where: { id: bookingId },
    data: { status },
  });

  await safeSyncEntityToGoogle("BOOKING", bookingId);
  revalidateAgendaPaths();
}

export async function updateShiftStatusFromAgenda(
  shiftId: string,
  status: string,
) {
  await requireAdminSession();
  if (!VALID_PLANNER_STATUSES.has(status)) {
    throw new Error("Status de plantão inválido.");
  }

  await prisma.clientScheduleShift.update({
    where: { id: shiftId },
    data: { status },
  });

  await safeSyncEntityToGoogle("ESCALA_SHIFT", shiftId);
  revalidateAgendaPaths();
}

export async function createScheduleSlot(
  data: Prisma.ScheduleSlotUncheckedCreateInput,
) {
  await requireAdminSession();
  await prisma.scheduleSlot.create({ data });
  revalidateAgendaPaths();
  revalidatePath("/agendamento");
}

export async function deleteScheduleSlot(id: string) {
  await requireAdminSession();
  await prisma.scheduleSlot.delete({ where: { id } });
  revalidateAgendaPaths();
  revalidatePath("/agendamento");
}
