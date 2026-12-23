import type { PlannerItem } from "@prisma/client";
import { format, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CheckCircle,
  Clock,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getGoogleOAuthRedirectUri,
  isGoogleCalendarConfigured,
  resolveOriginFromHeaders,
} from "@/domain/services/GoogleCalendarService";
import { prisma } from "@/infrastructure/db/prisma";
import type { CalendarExportEvent } from "@/utils/calendar-links";
import { BookingDetailsModal } from "../agendamentos/components/BookingDetailsModal";
import { DeleteBookingButton } from "../agendamentos/components/DeleteBookingButton";
import { EditBookingModal } from "../agendamentos/components/EditBookingModal";
import { NewBookingModal } from "../agendamentos/components/NewBookingModal";
import { EscalaList } from "../escalas/components/EscalaList";
import { NewEscalaModal } from "../escalas/components/NewEscalaModal";
import { DownloadScheduleReportButton } from "./components/DownloadScheduleReportButton";
import {
  type GoogleCalendarIntegrationDTO,
  GoogleCalendarPanel,
} from "./components/GoogleCalendarPanel";
import { type AgendaEvent, Planner } from "./components/Planner";
import { ScheduleManager } from "./components/ScheduleManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agenda & Escalas | Vita Baby Dashboard",
};

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; gcal?: string }>;
}) {
  const { tab, gcal } = await searchParams;
  const defaultTab = tab || "planner";

  // 1. Fetch bookings
  const bookings = await prisma.booking.findMany({
    include: {
      client: true,
      packages: {
        include: { service: true },
      },
      scheduleSlot: true,
      professional: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // 2. Fetch schedules
  const schedules = await prisma.clientSchedule.findMany({
    include: {
      client: true,
      shifts: {
        include: { professional: true },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // 3. Fetch clients, packages, professionals
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
  });

  const packages = await prisma.servicePackage.findMany({
    include: { service: true },
    orderBy: { name: "asc" },
  });

  const professionals = await prisma.professional.findMany({
    orderBy: { name: "asc" },
  });

  const activeProfessionals = professionals.filter((p) => p.active);

  // 4. Fetch slots for ScheduleManager
  const slots = await prisma.scheduleSlot.findMany({
    where: {
      date: { gte: startOfDay(new Date()) },
    },
    include: { professional: true },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });

  // 5. Fetch planner items
  const plannerItems = await prisma.plannerItem.findMany({
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });

  // 6. Fetch Google Calendar integration & event links (without exposing tokens)
  const gcalRow = await prisma.googleCalendarIntegration.findFirst({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      googleEmail: true,
      calendarId: true,
      calendarName: true,
      autoSync: true,
      inviteAttendees: true,
      importExternalEvents: true,
      icsFeedToken: true,
      lastSyncedAt: true,
      lastSyncStatus: true,
      lastSyncError: true,
      webhookExpiration: true,
    },
  });

  const gcalLinks = gcalRow
    ? await prisma.googleCalendarEventLink.findMany({
        where: { integrationId: gcalRow.id },
        select: {
          entityType: true,
          entityId: true,
          syncStatus: true,
          googleHtmlLink: true,
        },
      })
    : [];

  const gcalLinkMap = new Map(
    gcalLinks.map((l) => [`${l.entityType}:${l.entityId}`, l]),
  );

  const gcalIntegrationDTO: GoogleCalendarIntegrationDTO | null = gcalRow
    ? {
        id: gcalRow.id,
        googleEmail: gcalRow.googleEmail,
        calendarId: gcalRow.calendarId,
        calendarName: gcalRow.calendarName,
        autoSync: gcalRow.autoSync,
        inviteAttendees: gcalRow.inviteAttendees,
        importExternalEvents: gcalRow.importExternalEvents,
        icsFeedToken: gcalRow.icsFeedToken,
        lastSyncedAt: gcalRow.lastSyncedAt
          ? gcalRow.lastSyncedAt.toISOString()
          : null,
        lastSyncStatus: gcalRow.lastSyncStatus,
        lastSyncError: gcalRow.lastSyncError,
        webhookActive: Boolean(
          gcalRow.webhookExpiration &&
            gcalRow.webhookExpiration.getTime() > Date.now(),
        ),
      }
    : null;

  const googleConnected = Boolean(gcalIntegrationDTO);

  const professionalMap = new Map(professionals.map((p) => [p.id, p]));

  // Map shifts from all client schedules
  const scheduleShiftEvents: AgendaEvent[] = schedules.flatMap((schedule) =>
    schedule.shifts.map((shift) => {
      const link = gcalLinkMap.get(`ESCALA_SHIFT:${shift.id}`);
      return {
        source: "ESCALA_SHIFT" as const,
        id: shift.id,
        title: `${schedule.client.name} - Plantão (${shift.professional.name})`,
        description: `Escala: ${schedule.title || schedule.month} | Profissional: ${shift.professional.name}`,
        type: "ESCALA_SHIFT",
        status: shift.status || "SCHEDULED",
        date: shift.date,
        endDate: null,
        startTime: shift.startTime || null,
        endTime: shift.endTime || null,
        color: shift.professional.color || "#0284c7",
        clientName: schedule.client.name,
        clientPhone: schedule.client.phone || null,
        professionalId: shift.professionalId || undefined,
        professionalName: shift.professional.name,
        googleSyncStatus: link?.syncStatus || null,
        googleHtmlLink: link?.googleHtmlLink || null,
      };
    }),
  );

  // Combine events for planner
  const allEvents: AgendaEvent[] = [
    ...(plannerItems || []).map((pi: PlannerItem) => {
      const link = gcalLinkMap.get(`PLANNER_ITEM:${pi.id}`);
      return {
        source: "PLANNER" as const,
        id: pi.id,
        title: pi.title,
        description: pi.description,
        type: pi.type,
        status: pi.status || (pi.isCompleted ? "COMPLETED" : "SCHEDULED"),
        date: pi.date,
        endDate: pi.endDate,
        startTime: pi.startTime,
        endTime: pi.endTime,
        color: pi.color || "#ae4d30",
        notifyAt: pi.notifyAt,
        reminderMinutes: pi.reminderMinutes,
        reminderNote: pi.reminderNote,
        isCompleted: pi.isCompleted,
        clientName: pi.clientName,
        clientPhone: pi.clientPhone,
        professionalId: pi.professionalId || undefined,
        professionalName: pi.professionalId
          ? professionalMap.get(pi.professionalId)?.name || null
          : null,
        googleSyncStatus: link?.syncStatus || null,
        googleHtmlLink: link?.googleHtmlLink || null,
      };
    }),
    ...bookings.map((b) => {
      const link = gcalLinkMap.get(`BOOKING:${b.id}`);
      return {
        source: "BOOKING" as const,
        id: b.id,
        title: `${b.client.name} - Atendimento`,
        description: b.additionalInfo,
        type: "BOOKING",
        status: b.status || "PENDING",
        date: b.scheduleSlot.date,
        endDate: null,
        startTime: b.scheduleSlot.startTime || null,
        endTime: b.scheduleSlot.endTime || null,
        color: b.professional?.color || "#ae4d30",
        clientName: b.client.name,
        clientPhone: b.client.phone || null,
        professionalId: b.professionalId || undefined,
        professionalName: b.professional?.name || null,
        googleSyncStatus: link?.syncStatus || null,
        googleHtmlLink: link?.googleHtmlLink || null,
      };
    }),
    ...scheduleShiftEvents,
  ];

  const exportEvents: CalendarExportEvent[] = allEvents.map((ev) => ({
    id: `${ev.source}-${ev.id}`,
    title: ev.title,
    description: ev.description,
    startDate: ev.date,
    endDate: ev.endDate,
    startTime: ev.startTime,
    endTime: ev.endTime,
    status: ev.status,
    reminderMinutes: ev.reminderMinutes ?? 60,
  }));

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "CONFIRMED":
      case "COMPLETED":
        return <CheckCircle className="w-5 h-5 text-emerald-500" />;
      case "CANCELLED":
        return <XCircle className="w-5 h-5 text-rose-500" />;
      case "POSTPONED":
        return <CalendarClock className="w-5 h-5 text-amber-600" />;
      default:
        return <Clock className="w-5 h-5 text-amber-500" />;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return "Confirmado";
      case "CANCELLED":
        return "Cancelado";
      case "COMPLETED":
        return "Concluído";
      case "POSTPONED":
        return "Adiado";
      case "SCHEDULED":
        return "Agendado";
      default:
        return "Pendente";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-slate-900">
            Agenda & Escalas
          </h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">
            Gestão unificada de plantões, escalas flexíveis e agendamentos.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end">
          <DownloadScheduleReportButton
            professionals={activeProfessionals}
            events={allEvents}
          />
        </div>
      </div>

      <Tabs defaultValue={defaultTab} className="w-full">
        <TabsList className="mb-6 w-full max-w-full overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap justify-start h-auto p-1.5 gap-1.5">
          <TabsTrigger
            value="planner"
            className="flex items-center gap-2 shrink-0 min-h-[38px] text-xs sm:text-sm px-3"
          >
            <Calendar className="w-4 h-4" />
            Calendário & Planner
          </TabsTrigger>
          <TabsTrigger
            value="escalas"
            className="flex items-center gap-2 shrink-0 min-h-[38px] text-xs sm:text-sm px-3"
          >
            <CalendarRange className="w-4 h-4" />
            Escalas ({schedules.length})
          </TabsTrigger>
          <TabsTrigger
            value="agendamentos"
            className="flex items-center gap-2 shrink-0 min-h-[38px] text-xs sm:text-sm px-3"
          >
            <CalendarDays className="w-4 h-4" />
            Agendamentos ({bookings.length})
          </TabsTrigger>
          <TabsTrigger
            value="horarios"
            className="flex items-center gap-2 shrink-0 min-h-[38px] text-xs sm:text-sm px-3"
          >
            <Clock className="w-4 h-4" />
            Horários Disponíveis
          </TabsTrigger>
          <TabsTrigger
            value="integracao"
            className="flex items-center gap-2 shrink-0 min-h-[38px] text-xs sm:text-sm px-3"
          >
            <RefreshCw className="w-4 h-4" />
            Google Agenda
            {googleConnected && (
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            )}
          </TabsTrigger>
        </TabsList>

        {/* 1. Calendário Geral */}
        <TabsContent value="planner" className="outline-none">
          <div className="h-auto sm:h-[740px] lg:h-[780px] bg-white rounded-xl border border-slate-200 p-2 sm:p-4 shadow-xs flex flex-col">
            <Planner
              initialItems={allEvents}
              professionals={activeProfessionals}
              clients={clients}
              googleConnected={googleConnected}
            />
          </div>
        </TabsContent>

        {/* 2. Escalas de Clientes */}
        <TabsContent value="escalas" className="space-y-4 outline-none">
          <div className="flex justify-end">
            <NewEscalaModal
              clients={clients}
              professionals={activeProfessionals}
            />
          </div>

          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
            {schedules.length === 0 ? (
              <div className="p-12 text-center text-slate-500">
                <CalendarRange className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                <p className="text-lg font-medium text-slate-900">
                  Nenhuma escala configurada.
                </p>
                <p className="text-sm mt-1">
                  Clique em &quot;Nova Escala Flexível&quot; para planejar meses
                  e dias de atendimento.
                </p>
              </div>
            ) : (
              <EscalaList
                schedules={schedules}
                professionals={activeProfessionals}
                googleConnected={googleConnected}
              />
            )}
          </div>
        </TabsContent>

        {/* 3. Agendamentos */}
        <TabsContent value="agendamentos" className="space-y-4 outline-none">
          <div className="flex justify-end">
            <NewBookingModal
              clients={clients}
              packages={packages}
              slots={slots}
              professionals={activeProfessionals}
            />
          </div>

          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
            {bookings.length === 0 ? (
              <div className="p-12 text-center text-slate-500">
                <CalendarDays className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                <p className="text-lg font-medium text-slate-900">
                  Nenhum agendamento encontrado.
                </p>
              </div>
            ) : (
              <div>
                {/* Mobile & Tablet View: Cards */}
                <div className="divide-y divide-slate-100 lg:hidden">
                  {bookings.map((booking) => (
                    <div key={booking.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs uppercase shrink-0">
                            {booking.client?.name?.charAt(0) || "C"}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 text-sm truncate">
                              {booking.client?.name || "Desconhecido"}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {booking.client?.phone ||
                                booking.client?.email ||
                                "Sem contato"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {getStatusIcon(booking.status)}
                          <span className="font-medium text-slate-700 text-xs">
                            {getStatusText(booking.status)}
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-50 rounded-lg p-2.5 text-xs space-y-1">
                        <p className="font-medium text-slate-800">
                          {booking.packages?.map((p) => p.name).join(" + ") ||
                            "Atendimento Personalizado"}
                        </p>
                        {booking.scheduleSlot ? (
                          <p className="text-slate-600">
                            {format(
                              new Date(booking.scheduleSlot.date),
                              "dd/MM/yyyy",
                              { locale: ptBR },
                            )}
                            {booking.scheduleSlot.startTime
                              ? ` • ${booking.scheduleSlot.startTime} às ${booking.scheduleSlot.endTime || "A definir"}`
                              : ""}
                          </p>
                        ) : (
                          <p className="text-slate-400">Data a definir</p>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <BookingDetailsModal booking={booking} />
                        <EditBookingModal
                          booking={booking}
                          clients={clients}
                          packages={packages}
                          professionals={activeProfessionals}
                        />
                        <DeleteBookingButton bookingId={booking.id} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop View: Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-4">Cliente</th>
                        <th className="px-6 py-4">Serviço / Pacote</th>
                        <th className="px-6 py-4">Data do Atendimento</th>
                        <th className="px-6 py-4">Status</th>
                        <th className="px-6 py-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings.map((booking) => (
                        <tr
                          key={booking.id}
                          className="hover:bg-slate-50/50 transition-colors"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold uppercase">
                                {booking.client?.name?.charAt(0) || "C"}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {booking.client?.name || "Desconhecido"}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {booking.client?.phone ||
                                    booking.client?.email ||
                                    "Sem contato"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-slate-700">
                            <p className="font-medium">
                              {booking.packages
                                ?.map((p) => p.name)
                                .join(" + ") || "Atendimento Personalizado"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {booking.packages
                                ?.map((p) => p.service?.name)
                                .filter(Boolean)
                                .join(" + ")}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            {booking.scheduleSlot ? (
                              <div className="space-y-0.5 text-slate-600 text-sm">
                                <div className="font-medium text-slate-900">
                                  {format(
                                    new Date(booking.scheduleSlot.date),
                                    "dd 'de' MMMM, yyyy",
                                    { locale: ptBR },
                                  )}
                                </div>
                                {booking.scheduleSlot.startTime && (
                                  <div className="text-xs text-slate-500">
                                    {booking.scheduleSlot.startTime} às{" "}
                                    {booking.scheduleSlot.endTime ||
                                      "A definir"}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 text-xs">
                                Data a definir
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              {getStatusIcon(booking.status)}
                              <span className="font-medium text-slate-700 text-xs">
                                {getStatusText(booking.status)}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <BookingDetailsModal booking={booking} />
                              <EditBookingModal
                                booking={booking}
                                clients={clients}
                                packages={packages}
                                professionals={activeProfessionals}
                              />
                              <DeleteBookingButton bookingId={booking.id} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        {/* 4. Horários Disponíveis */}
        <TabsContent value="horarios" className="outline-none">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
            <ScheduleManager
              initialSlots={slots}
              professionals={activeProfessionals}
            />
          </div>
        </TabsContent>

        {/* 5. Integração Google Agenda */}
        <TabsContent value="integracao" className="outline-none">
          <GoogleCalendarPanel
            isConfigured={isGoogleCalendarConfigured()}
            initialIntegration={gcalIntegrationDTO}
            callbackUri={getGoogleOAuthRedirectUri(
              resolveOriginFromHeaders(await headers()),
            )}
            exportEvents={exportEvents}
            oauthNotice={gcal || null}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
