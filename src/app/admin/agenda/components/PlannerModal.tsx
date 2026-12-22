"use client";

import { format, isSameDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Bell,
  Calendar as CalendarIcon,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  Trash2,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  buildGoogleCalendarTemplateUrl,
  buildIcsDocument,
  downloadIcsFile,
} from "@/utils/calendar-links";
import { buildWhatsAppLink } from "@/utils/whatsapp";
import {
  createPlannerItem,
  deletePlannerItem,
  updateBookingStatusFromAgenda,
  updatePlannerItem,
  updateShiftStatusFromAgenda,
} from "../actions";
import { normalizeCalendarDate } from "./MonthGrid";
import type { AgendaEvent } from "./Planner";

export interface PlannerModalProps {
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  event?: AgendaEvent | null;
  initialStartDate?: Date | null;
  initialEndDate?: Date | null;
  professionals?: {
    id: string;
    name: string;
    phone?: string | null;
    color?: string | null;
  }[];
  clients?: { id: string; name: string; phone: string }[];
  googleConnected?: boolean;
}

const PRESET_COLORS = [
  "#ae4d30",
  "#eab308",
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#78716c",
];

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendente",
  SCHEDULED: "Agendado",
  CONFIRMED: "Confirmado",
  POSTPONED: "Adiado",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
};

const REMINDER_PRESETS = [
  { id: "NONE", label: "Sem lembrete" },
  { id: "0", label: "Na hora" },
  { id: "15", label: "15 min antes" },
  { id: "60", label: "1 hora antes" },
  { id: "1440", label: "1 dia antes" },
  { id: "CUSTOM", label: "Personalizado" },
] as const;

function computeNotifyAtStr(
  dateStr: string,
  timeStr: string,
  allDay: boolean,
  minutesBefore: number,
): string {
  if (!dateStr) return "";
  const baseTime = !allDay && timeStr ? timeStr : "09:00";
  const baseDate = new Date(`${dateStr}T${baseTime}:00`);
  if (Number.isNaN(baseDate.getTime())) return "";
  const notifyDate = new Date(baseDate.getTime() - minutesBefore * 60_000);
  return format(notifyDate, "yyyy-MM-dd'T'HH:mm");
}

function getInitialPreset(event: AgendaEvent): string {
  if (!event.notifyAt && event.reminderMinutes == null) return "NONE";
  if (event.reminderMinutes === 0) return "0";
  if (event.reminderMinutes === 15) return "15";
  if (event.reminderMinutes === 60) return "60";
  if (event.reminderMinutes === 1440) return "1440";
  return "CUSTOM";
}

export function PlannerModal({
  trigger,
  open: controlledOpen,
  onOpenChange,
  event,
  initialStartDate,
  initialEndDate,
  professionals = [],
  clients = [],
  googleConnected = false,
}: PlannerModalProps) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [googleFeedback, setGoogleFeedback] = useState<string | null>(null);

  const handleSyncSingleGoogle = async (target: AgendaEvent) => {
    setSyncingGoogle(true);
    setGoogleFeedback(null);
    const entityType =
      target.source === "PLANNER"
        ? "PLANNER_ITEM"
        : target.source === "BOOKING"
          ? "BOOKING"
          : "ESCALA_SHIFT";
    try {
      const res = await fetch("/api/integrations/google-calendar/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, entityId: target.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao sincronizar.");
      }
      setGoogleFeedback("Sincronizado com o Google Agenda!");
      router.refresh();
    } catch (err) {
      setGoogleFeedback(
        err instanceof Error ? err.message : "Erro ao sincronizar.",
      );
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handleDownloadSingleIcs = (target: {
    id: string;
    title: string;
    description?: string | null;
    startDate: Date | string;
    endDate?: Date | string | null;
    startTime?: string | null;
    endTime?: string | null;
    status?: string | null;
    reminderMinutes?: number | null;
  }) => {
    const ics = buildIcsDocument([target], "Vita Baby — Evento");
    const slug = (target.title || "evento")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    downloadIcsFile(`vitababy-${slug || "evento"}.ics`, ics);
  };

  // Form states for PLANNER items
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("EVENT");
  const [status, setStatus] = useState("SCHEDULED");
  const [startDateStr, setStartDateStr] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [endDateStr, setEndDateStr] = useState("");
  const [showRangeCalendar, setShowRangeCalendar] = useState(false);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [color, setColor] = useState("#3b82f6");
  const [reminderPreset, setReminderPreset] = useState("NONE");
  const [notifyAtStr, setNotifyAtStr] = useState("");
  const [reminderNote, setReminderNote] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");

  // Status state for BOOKING / ESCALA_SHIFT items
  const [externalStatus, setExternalStatus] = useState("SCHEDULED");

  useEffect(() => {
    if (!open) return;

    if (event) {
      if (event.source === "PLANNER") {
        const normStart = normalizeCalendarDate(event.date);
        const normEnd = event.endDate
          ? normalizeCalendarDate(event.endDate)
          : null;
        const hasMultiDay = Boolean(normEnd && !isSameDay(normStart, normEnd));

        setTitle(event.title || "");
        setDescription(event.description || "");
        setType(event.type || "EVENT");
        setStatus(
          event.status || (event.isCompleted ? "COMPLETED" : "SCHEDULED"),
        );
        setStartDateStr(format(normStart, "yyyy-MM-dd"));
        setEndDateStr(
          hasMultiDay && normEnd ? format(normEnd, "yyyy-MM-dd") : "",
        );
        setShowRangeCalendar(hasMultiDay);
        setIsAllDay(!event.startTime);
        setStartTime(event.startTime || "09:00");
        setEndTime(event.endTime || "10:00");
        setColor(event.color || "#ae4d30");
        setReminderPreset(getInitialPreset(event));
        setNotifyAtStr(
          event.notifyAt
            ? format(new Date(event.notifyAt), "yyyy-MM-dd'T'HH:mm")
            : "",
        );
        setReminderNote(event.reminderNote || "");
        setProfessionalId(event.professionalId || "");
        setClientName(event.clientName || "");
        setClientPhone(event.clientPhone || "");
      } else {
        setExternalStatus(event.status || "SCHEDULED");
      }
      return;
    }

    // Create mode
    const initStart = initialStartDate
      ? normalizeCalendarDate(initialStartDate)
      : new Date();
    const initEnd =
      initialEndDate &&
      !isSameDay(initStart, normalizeCalendarDate(initialEndDate))
        ? normalizeCalendarDate(initialEndDate)
        : null;

    setTitle("");
    setDescription("");
    setType("EVENT");
    setStatus("SCHEDULED");
    setStartDateStr(format(initStart, "yyyy-MM-dd"));
    setEndDateStr(initEnd ? format(initEnd, "yyyy-MM-dd") : "");
    setShowRangeCalendar(Boolean(initEnd));
    setIsAllDay(false);
    setStartTime("09:00");
    setEndTime("10:00");
    setColor("#3b82f6");
    setReminderPreset("NONE");
    setNotifyAtStr("");
    setReminderNote("");
    setProfessionalId("");
    setClientName("");
    setClientPhone("");
  }, [open, event, initialStartDate, initialEndDate]);

  const selectedRange: DateRange | undefined = useMemo(() => {
    if (!startDateStr) return undefined;
    const from = new Date(`${startDateStr}T12:00:00`);
    if (Number.isNaN(from.getTime())) return undefined;
    const to = endDateStr ? new Date(`${endDateStr}T12:00:00`) : undefined;
    return {
      from,
      to: to && !Number.isNaN(to.getTime()) ? to : undefined,
    };
  }, [startDateStr, endDateStr]);

  const handlePresetChange = (presetId: string) => {
    setReminderPreset(presetId);
    if (presetId === "NONE") {
      setNotifyAtStr("");
      return;
    }
    if (presetId === "CUSTOM") {
      if (!notifyAtStr && startDateStr) {
        setNotifyAtStr(
          computeNotifyAtStr(startDateStr, startTime, isAllDay, 15),
        );
      }
      return;
    }
    const mins = Number.parseInt(presetId, 10);
    if (!Number.isNaN(mins)) {
      setNotifyAtStr(
        computeNotifyAtStr(startDateStr, startTime, isAllDay, mins),
      );
    }
  };

  const handleClientPick = (selectedClientId: string) => {
    if (!selectedClientId) return;
    const found = clients.find((c) => c.id === selectedClientId);
    if (found) {
      setClientName(found.name);
      setClientPhone(found.phone);
    }
  };

  const handleShareWhatsApp = (details: {
    eventTitle: string;
    startDate: string;
    endDate?: string;
    allDay: boolean;
    start?: string | null;
    end?: string | null;
    statusCode: string;
    profName?: string | null;
    desc?: string | null;
    remNote?: string | null;
    phone?: string | null;
  }) => {
    const startFmt = details.startDate
      ? format(new Date(`${details.startDate}T12:00:00`), "dd/MM/yyyy", {
          locale: ptBR,
        })
      : "";
    const endFmt =
      details.endDate && details.endDate !== details.startDate
        ? format(new Date(`${details.endDate}T12:00:00`), "dd/MM/yyyy", {
            locale: ptBR,
          })
        : "";
    const periodText = endFmt ? `${startFmt} até ${endFmt}` : startFmt;
    const timeText = details.allDay
      ? "Dia inteiro / Plantão"
      : details.start
        ? `${details.start}${details.end ? ` às ${details.end}` : ""}`
        : "Dia inteiro / Plantão";
    const statusLabel = STATUS_LABELS[details.statusCode] || details.statusCode;

    const lines = [
      `*Vita Baby — Agenda* 📅`,
      `*Evento:* ${details.eventTitle || "Compromisso"}`,
      `*Período:* ${periodText}`,
      `*Horário:* ${timeText}`,
      `*Status:* ${statusLabel}`,
      details.profName ? `*Assessora:* ${details.profName}` : null,
      details.desc ? `*Descrição:* ${details.desc}` : null,
      details.remNote ? `*Lembrete:* ${details.remNote}` : null,
    ].filter((line): line is string => line !== null);

    const url = buildWhatsAppLink(details.phone, lines.join("\n"));
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSubmitPlanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length === 0) {
      alert("Informe um título para o item.");
      return;
    }

    const startObj = new Date(`${startDateStr}T12:00:00`);
    const endObj =
      endDateStr && endDateStr !== startDateStr
        ? new Date(`${endDateStr}T12:00:00`)
        : null;

    if (endObj && endObj < startObj) {
      alert("A data final deve ser igual ou posterior à data inicial.");
      return;
    }

    const parsedMinutes =
      reminderPreset !== "NONE" && reminderPreset !== "CUSTOM"
        ? Number.parseInt(reminderPreset, 10)
        : null;

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      type,
      status,
      date: startObj,
      endDate: endObj,
      startTime: isAllDay ? null : startTime || null,
      endTime: isAllDay ? null : endTime || null,
      color,
      notifyAt: notifyAtStr ? new Date(notifyAtStr) : null,
      reminderMinutes: parsedMinutes,
      reminderNote: reminderNote.trim() || null,
      clientName: clientName.trim() || null,
      clientPhone: clientPhone.trim() || null,
      professionalId: professionalId || null,
    };

    setLoading(true);
    try {
      if (event && event.source === "PLANNER") {
        await updatePlannerItem(event.id, payload);
      } else {
        await createPlannerItem(payload);
      }
      setOpen(false);
    } catch (error) {
      console.error(error);
      alert(
        error instanceof Error
          ? error.message
          : "Erro ao salvar item na agenda.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!event || event.source !== "PLANNER") return;
    if (!confirm("Tem certeza que deseja excluir este item da agenda?")) return;

    setDeleting(true);
    try {
      await deletePlannerItem(event.id);
      setOpen(false);
    } catch (error) {
      console.error(error);
      alert("Erro ao excluir item.");
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveExternalStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;

    setLoading(true);
    try {
      if (event.source === "BOOKING") {
        await updateBookingStatusFromAgenda(event.id, externalStatus);
      } else if (event.source === "ESCALA_SHIFT") {
        await updateShiftStatusFromAgenda(event.id, externalStatus);
      }
      setOpen(false);
    } catch (error) {
      console.error(error);
      alert("Erro ao atualizar status.");
    } finally {
      setLoading(false);
    }
  };

  const isExternalEvent = Boolean(
    event && (event.source === "BOOKING" || event.source === "ESCALA_SHIFT"),
  );
  const selectedProfName =
    professionals.find((p) => p.id === professionalId)?.name || null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className="w-full max-w-[calc(100%-1.25rem)] sm:max-w-xl max-h-[92vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900 font-heading pr-6">
            <CalendarIcon className="w-5 h-5 text-[#ae4d30] shrink-0" />
            {event?.source === "BOOKING"
              ? "Detalhes do Agendamento"
              : event?.source === "ESCALA_SHIFT"
                ? "Plantão de Escala"
                : event
                  ? "Editar Item da Agenda"
                  : "Adicionar na Agenda"}
          </DialogTitle>
        </DialogHeader>

        {isExternalEvent && event ? (
          <form onSubmit={handleSaveExternalStatus} className="space-y-4 pt-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white border border-slate-200 text-slate-700">
                  {event.source === "BOOKING"
                    ? "Agendamento"
                    : "Plantão de Escala"}
                </span>
                <span
                  className="inline-block w-3 h-3 rounded-full"
                  style={{ backgroundColor: event.color || "#ae4d30" }}
                />
              </div>

              <h3 className="font-bold text-base text-slate-900">
                {event.title}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 pt-1">
                <div className="flex items-center gap-1.5">
                  <CalendarRange className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {format(normalizeCalendarDate(event.date), "dd/MM/yyyy", {
                      locale: ptBR,
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {event.startTime
                      ? `${event.startTime}${event.endTime ? ` às ${event.endTime}` : ""}`
                      : "Dia inteiro / Plantão"}
                  </span>
                </div>
                {event.clientName && (
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Cliente: <strong>{event.clientName}</strong>
                      {event.clientPhone ? ` (${event.clientPhone})` : ""}
                    </span>
                  </div>
                )}
                {event.professionalName && (
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#ae4d30] shrink-0" />
                    <span>
                      Assessora: <strong>{event.professionalName}</strong>
                    </span>
                  </div>
                )}
              </div>

              {event.description && (
                <p className="text-xs text-slate-600 bg-white rounded-lg p-2.5 border border-slate-200/70">
                  {event.description}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="external-status">Atualizar Status</Label>
              <select
                id="external-status"
                value={externalStatus}
                onChange={(e) => setExternalStatus(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {event.source === "BOOKING" && (
                  <option value="PENDING">Pendente</option>
                )}
                <option value="SCHEDULED">Agendado</option>
                <option value="CONFIRMED">Confirmado</option>
                <option value="POSTPONED">Adiado</option>
                <option value="COMPLETED">Concluído</option>
                <option value="CANCELLED">Cancelado</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleShareWhatsApp({
                    eventTitle: event.title,
                    startDate: format(
                      normalizeCalendarDate(event.date),
                      "yyyy-MM-dd",
                    ),
                    allDay: !event.startTime,
                    start: event.startTime,
                    end: event.endTime,
                    statusCode: externalStatus,
                    profName: event.professionalName,
                    desc: event.description,
                    phone: event.clientPhone,
                  })
                }
                className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Compartilhar no WhatsApp
              </Button>

              <Link
                href={
                  event.source === "BOOKING"
                    ? "/admin/agenda?tab=agendamentos"
                    : "/admin/agenda?tab=escalas"
                }
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ae4d30] hover:underline"
              >
                {event.source === "BOOKING"
                  ? "Abrir em Agendamentos"
                  : "Abrir em Escalas"}
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/50 p-2.5">
              {event.googleSyncStatus === "SYNCED" && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Sincronizado Google
                </span>
              )}
              {googleConnected && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={syncingGoogle}
                  onClick={() => handleSyncSingleGoogle(event)}
                  className="bg-white text-sky-700 border-sky-200 hover:bg-sky-50 gap-1.5 text-xs"
                >
                  {syncingGoogle ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Sincronizar Google
                </Button>
              )}
              <a
                href={
                  event.googleHtmlLink ||
                  buildGoogleCalendarTemplateUrl({
                    id: event.id,
                    title: event.title,
                    description: event.description,
                    startDate: event.date,
                    endDate: event.endDate,
                    startTime: event.startTime,
                    endTime: event.endTime,
                    status: externalStatus,
                  })
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <CalendarIcon className="w-3.5 h-3.5 text-sky-600" />
                {event.googleHtmlLink ? "Abrir no Google" : "Google Agenda"}
              </a>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  handleDownloadSingleIcs({
                    id: `${event.source}-${event.id}`,
                    title: event.title,
                    description: event.description,
                    startDate: event.date,
                    endDate: event.endDate,
                    startTime: event.startTime,
                    endTime: event.endTime,
                    status: externalStatus,
                    reminderMinutes: 60,
                  })
                }
                className="bg-white gap-1.5 text-xs"
              >
                <Download className="w-3.5 h-3.5 text-[#ae4d30]" />
                .ics
              </Button>
              {googleFeedback && (
                <span className="text-[11px] font-medium text-sky-800 w-full">
                  {googleFeedback}
                </span>
              )}
            </div>

            <div className="pt-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="w-full sm:w-auto"
              >
                Fechar
              </Button>
              <Button
                type="submit"
                disabled={loading}
                className="bg-[#ae4d30] hover:bg-[#ae4d30]/90 text-white w-full sm:w-auto"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  "Salvar Status"
                )}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitPlanner} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="planner-title">Título *</Label>
                <Input
                  id="planner-title"
                  required
                  placeholder="Ex: Plantão 02 - Recém-nascido #1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="planner-type">Tipo</Label>
                <select
                  id="planner-type"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  <option value="EVENT">Evento / Compromisso</option>
                  <option value="REMINDER">Lembrete</option>
                  <option value="NOTE">Anotação</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="planner-status">Status</Label>
                <select
                  id="planner-status"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="SCHEDULED">Agendado</option>
                  <option value="CONFIRMED">Confirmado</option>
                  <option value="POSTPONED">Adiado</option>
                  <option value="COMPLETED">Concluído</option>
                  <option value="CANCELLED">Cancelado</option>
                </select>
              </div>

              {/* Multi-day Dates */}
              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="planner-start-date">Data Inicial *</Label>
                <Input
                  id="planner-start-date"
                  type="date"
                  required
                  value={startDateStr}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDateStr(nextStart);
                    if (endDateStr && nextStart && endDateStr < nextStart) {
                      setEndDateStr(nextStart);
                    }
                  }}
                  className="min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left"
                />
              </div>

              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="planner-end-date">
                  Data Final (Opcional — multi-dia)
                </Label>
                <Input
                  id="planner-end-date"
                  type="date"
                  min={startDateStr || undefined}
                  value={endDateStr}
                  onChange={(e) => setEndDateStr(e.target.value)}
                  className="min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left"
                />
              </div>

              {/* Collapsible Calendar Range Picker */}
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowRangeCalendar((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <CalendarRange className="w-4 h-4 text-[#ae4d30]" />
                    Selecionar período (1 ou vários dias) no calendário
                  </span>
                  {showRangeCalendar ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {showRangeCalendar && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-white p-2 sm:p-3 flex flex-col items-center">
                    <Calendar
                      mode="range"
                      resetOnSelect
                      defaultMonth={selectedRange?.from || new Date()}
                      selected={selectedRange}
                      onSelect={(range) => {
                        if (!range?.from) {
                          setEndDateStr("");
                          return;
                        }
                        setStartDateStr(format(range.from, "yyyy-MM-dd"));
                        if (range.to && !isSameDay(range.from, range.to)) {
                          setEndDateStr(format(range.to, "yyyy-MM-dd"));
                        } else {
                          setEndDateStr("");
                        }
                      }}
                      className="w-full max-w-[320px] mx-auto"
                      classNames={{
                        nav: "flex items-center justify-between absolute inset-x-2 top-3 pointer-events-none z-10",
                        caption_label: "text-base font-bold text-slate-900",
                      }}
                    />
                    {endDateStr && (
                      <div className="flex items-center justify-between w-full max-w-[320px] pt-2 border-t border-slate-100 text-xs text-slate-600">
                        <span>
                          Período:{" "}
                          <strong>
                            {format(
                              new Date(`${startDateStr}T12:00:00`),
                              "dd/MM",
                            )}
                          </strong>{" "}
                          até{" "}
                          <strong>
                            {format(
                              new Date(`${endDateStr}T12:00:00`),
                              "dd/MM",
                            )}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setEndDateStr("")}
                          className="text-rose-600 hover:underline font-medium"
                        >
                          Limpar data final
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* All-day toggle + Time inputs */}
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                    className="rounded border-slate-300 text-[#ae4d30] focus:ring-[#ae4d30] w-4 h-4"
                  />
                  Evento de dia inteiro / Plantão
                </label>
              </div>

              {!isAllDay && (
                <>
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="planner-startTime">Início</Label>
                    <Input
                      id="planner-startTime"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="planner-endTime">Fim</Label>
                    <Input
                      id="planner-endTime"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left"
                    />
                  </div>
                </>
              )}

              {/* Lembretes e Notificações */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Bell className="w-3.5 h-3.5 text-[#ae4d30]" />
                  Lembretes e Notificações
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {REMINDER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetChange(preset.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        reminderPreset === preset.id
                          ? "bg-[#ae4d30] text-white border-[#ae4d30]"
                          : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <Label
                      htmlFor="planner-notifyAt"
                      className="text-xs text-slate-600"
                    >
                      Data/Hora do Lembrete
                    </Label>
                    <Input
                      id="planner-notifyAt"
                      type="datetime-local"
                      value={notifyAtStr}
                      onChange={(e) => {
                        setNotifyAtStr(e.target.value);
                        setReminderPreset(e.target.value ? "CUSTOM" : "NONE");
                      }}
                      className="bg-white min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="planner-reminderNote"
                      className="text-xs text-slate-600"
                    >
                      Nota do Lembrete
                    </Label>
                    <Input
                      id="planner-reminderNote"
                      placeholder="Ex: Confirmar com a família 1h antes"
                      value={reminderNote}
                      onChange={(e) => setReminderNote(e.target.value)}
                      className="bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Assessora & Cliente (Opcional) */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <User className="w-3.5 h-3.5 text-[#ae4d30]" />
                  Assessora & Cliente (Opcional)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="planner-professional"
                      className="text-xs text-slate-600"
                    >
                      Assessora
                    </Label>
                    <select
                      id="planner-professional"
                      value={professionalId}
                      onChange={(e) => setProfessionalId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-white px-2.5 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">Nenhuma</option>
                      {professionals.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {clients.length > 0 && (
                    <div className="space-y-1">
                      <Label
                        htmlFor="planner-client-select"
                        className="text-xs text-slate-600"
                      >
                        Preencher de Cliente Cadastrado
                      </Label>
                      <select
                        id="planner-client-select"
                        value=""
                        onChange={(e) => handleClientPick(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-white px-2.5 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">Selecionar cliente...</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label
                      htmlFor="planner-clientName"
                      className="text-xs text-slate-600"
                    >
                      Nome do Cliente
                    </Label>
                    <Input
                      id="planner-clientName"
                      placeholder="Ex: Maria Clara"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="planner-clientPhone"
                      className="text-xs text-slate-600"
                    >
                      WhatsApp / Telefone
                    </Label>
                    <Input
                      id="planner-clientPhone"
                      placeholder="(22) 99999-9999"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="planner-description">Descrição / Notas</Label>
                <Textarea
                  id="planner-description"
                  rows={2}
                  placeholder="Detalhes adicionais, endereço, observações..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Cor de destaque</Label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Selecionar cor ${c}`}
                      onClick={() => setColor(c)}
                      className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                        color === c
                          ? "border-slate-900 scale-110"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Footer with Google Calendar, WhatsApp Share, Delete (edit mode), Cancel, Save */}
            <div className="pt-4 flex flex-col gap-3 border-t border-slate-100 mt-2">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/50 p-2.5">
                {event?.source === "PLANNER" &&
                  event.googleSyncStatus === "SYNCED" && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Sincronizado Google
                    </span>
                  )}
                {event?.source === "PLANNER" && googleConnected && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={syncingGoogle}
                    onClick={() => handleSyncSingleGoogle(event)}
                    className="bg-white text-sky-700 border-sky-200 hover:bg-sky-50 gap-1.5 text-xs"
                  >
                    {syncingGoogle ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sincronizar Google
                  </Button>
                )}
                <a
                  href={
                    (event?.source === "PLANNER" && event.googleHtmlLink) ||
                    buildGoogleCalendarTemplateUrl({
                      id: event?.id || "novo",
                      title: title || "Compromisso Vita Baby",
                      description,
                      startDate: startDateStr,
                      endDate: endDateStr || null,
                      startTime: isAllDay ? null : startTime,
                      endTime: isAllDay ? null : endTime,
                      status,
                    })
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-sky-600" />
                  {event?.source === "PLANNER" && event.googleHtmlLink
                    ? "Abrir no Google"
                    : "Google Agenda"}
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    handleDownloadSingleIcs({
                      id: event?.id || `planner-${Date.now()}`,
                      title: title || "Compromisso Vita Baby",
                      description,
                      startDate: startDateStr,
                      endDate: endDateStr || null,
                      startTime: isAllDay ? null : startTime,
                      endTime: isAllDay ? null : endTime,
                      status,
                      reminderMinutes:
                        reminderPreset !== "NONE" && reminderPreset !== "CUSTOM"
                          ? Number.parseInt(reminderPreset, 10)
                          : null,
                    })
                  }
                  className="bg-white gap-1.5 text-xs"
                >
                  <Download className="w-3.5 h-3.5 text-[#ae4d30]" />
                  .ics
                </Button>
                {googleFeedback && (
                  <span className="text-[11px] font-medium text-sky-800 w-full">
                    {googleFeedback}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handleShareWhatsApp({
                      eventTitle: title,
                      startDate: startDateStr,
                      endDate: endDateStr,
                      allDay: isAllDay,
                      start: startTime,
                      end: endTime,
                      statusCode: status,
                      profName: selectedProfName,
                      desc: description,
                      remNote: reminderNote,
                      phone: clientPhone,
                    })
                  }
                  className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1.5 w-full sm:w-auto"
                >
                  <MessageCircle className="w-4 h-4" />
                  Compartilhar no WhatsApp
                </Button>

                {event && event.source === "PLANNER" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deleting || loading}
                    onClick={handleDelete}
                    className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 gap-1.5 w-full sm:w-auto"
                  >
                    {deleting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    Excluir
                  </Button>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  className="bg-[#ae4d30] text-white hover:bg-[#ae4d30]/90 w-full sm:w-auto"
                  disabled={loading || deleting}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      Salvando...
                    </>
                  ) : event ? (
                    "Salvar Alterações"
                  ) : (
                    "Salvar"
                  )}
                </Button>
              </div>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
