"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  safeDeleteEntityFromGoogle,
  safeSyncEntityToGoogle,
  syncScheduleShiftsToGoogle,
} from "@/domain/services/GoogleCalendarService";
import { auth } from "@/infrastructure/auth/auth";
import { prisma } from "@/infrastructure/db/prisma";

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
    throw new Error("Apenas administradores podem gerenciar escalas.");
  }
  return session;
}

function revalidateEscalaPaths() {
  revalidatePath("/admin/escalas");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
}

export async function getClients() {
  try {
    return await prisma.client.findMany({
      orderBy: { name: "asc" },
    });
  } catch (error) {
    console.error("Error fetching clients:", error);
    return [];
  }
}

export async function getProfessionals() {
  try {
    return await prisma.professional.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    });
  } catch (error) {
    console.error("Error fetching professionals:", error);
    return [];
  }
}

export async function getSchedules() {
  try {
    return await prisma.clientSchedule.findMany({
      include: {
        client: true,
        shifts: {
          include: {
            professional: true,
          },
          orderBy: [{ date: "asc" }, { startTime: "asc" }],
        },
      },
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    console.error("Error fetching schedules:", error);
    return [];
  }
}

export async function createSchedule(data: {
  clientId: string;
  month: string;
  title: string;
  shifts: {
    date: Date;
    startTime?: string | null;
    endTime?: string | null;
    professionalId: string;
  }[];
}) {
  await requireAdminSession();

  const created = await prisma.clientSchedule.create({
    data: {
      clientId: data.clientId,
      month: data.month,
      title: data.title,
      shifts: {
        create: data.shifts.map((s) => ({
          date: s.date,
          startTime: s.startTime || null,
          endTime: s.endTime || null,
          professionalId: s.professionalId,
        })),
      },
    },
    select: { id: true },
  });

  await syncScheduleShiftsToGoogle(created.id).catch(() => null);
  revalidateEscalaPaths();
}

export async function updateSchedule(data: {
  id: string;
  clientId: string;
  month: string;
  title: string;
  shifts: {
    id?: string;
    date: Date;
    startTime?: string | null;
    endTime?: string | null;
    professionalId: string;
    status?: string;
  }[];
}) {
  await requireAdminSession();

  const existingShifts = await prisma.clientScheduleShift.findMany({
    where: { scheduleId: data.id },
    select: { id: true },
  });

  for (const oldShift of existingShifts) {
    await safeDeleteEntityFromGoogle("ESCALA_SHIFT", oldShift.id);
  }

  await prisma.$transaction(async (tx) => {
    await tx.clientSchedule.update({
      where: { id: data.id },
      data: {
        clientId: data.clientId,
        month: data.month,
        title: data.title,
      },
    });

    await tx.clientScheduleShift.deleteMany({
      where: { scheduleId: data.id },
    });

    await tx.clientScheduleShift.createMany({
      data: data.shifts.map((s) => ({
        scheduleId: data.id,
        date: s.date,
        startTime: s.startTime || null,
        endTime: s.endTime || null,
        professionalId: s.professionalId,
        status: s.status || "SCHEDULED",
      })),
    });
  });

  await syncScheduleShiftsToGoogle(data.id).catch(() => null);
  revalidateEscalaPaths();
}

export async function deleteSchedule(id: string) {
  await requireAdminSession();
  const existingShifts = await prisma.clientScheduleShift.findMany({
    where: { scheduleId: id },
    select: { id: true },
  });
  for (const oldShift of existingShifts) {
    await safeDeleteEntityFromGoogle("ESCALA_SHIFT", oldShift.id);
  }
  await prisma.clientSchedule.delete({ where: { id } });
  revalidateEscalaPaths();
}

export async function deleteShift(id: string) {
  await requireAdminSession();
  await safeDeleteEntityFromGoogle("ESCALA_SHIFT", id);
  await prisma.clientScheduleShift.delete({ where: { id } });
  revalidateEscalaPaths();
}

export async function updateShiftStatus(id: string, status: string) {
  await requireAdminSession();
  await prisma.clientScheduleShift.update({
    where: { id },
    data: { status },
  });
  await safeSyncEntityToGoogle("ESCALA_SHIFT", id);
  revalidateEscalaPaths();
}
