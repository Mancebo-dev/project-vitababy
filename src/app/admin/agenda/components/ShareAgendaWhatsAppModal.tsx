"use client";

import {
  addDays,
  endOfDay,
  endOfMonth,
  format,
  isSameDay,
  startOfDay,
  startOfMonth,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { buildWhatsAppLink } from "@/utils/whatsapp";
import { normalizeCalendarDate } from "./MonthGrid";
import type { AgendaEvent } from "./Planner";

type PeriodFilter = "today" | "week" | "month";

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendente",
  SCHEDULED: "Agendado",
  CONFIRMED: "Confirmado",
  POSTPONED: "Adiado",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
};

export function ShareAgendaWhatsAppModal({
  events,
  professionals,
  referenceDate,
}: {
  events: AgendaEvent[];
  professionals: { id: string; name: string; phone?: string | null }[];
  referenceDate?: Date;
}) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<PeriodFilter>("week");
  const [selectedProfId, setSelectedProfId] = useState("");
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedProf = professionals.find((p) => p.id === selectedProfId);

  const { periodLabel, filteredEvents, message } = useMemo(() => {
    const now = new Date();
    const ref = referenceDate || now;
    let rangeStart = startOfDay(now);
    let rangeEnd = endOfDay(now);
    let label = `Hoje (${format(now, "dd/MM/yyyy", { locale: ptBR })})`;

    if (period === "week") {
      rangeStart = startOfDay(now);
      rangeEnd = endOfDay(addDays(now, 6));
      label = `Esta Semana (${format(rangeStart, "dd/MM")} a ${format(rangeEnd, "dd/MM")})`;
    } else if (period === "month") {
      rangeStart = startOfMonth(ref);
      rangeEnd = endOfMonth(ref);
      label = `Mês de ${format(ref, "MMMM 'de' yyyy", { locale: ptBR })}`;
    }

    const rangeStartMs = startOfDay(rangeStart).getTime();
    const rangeEndMs = endOfDay(rangeEnd).getTime();

    const matching = events
      .filter((ev) => {
        if (!includeCancelled && ev.status === "CANCELLED") return false;
        if (selectedProfId && ev.professionalId !== selectedProfId) {
          return false;
        }
        const evStart = startOfDay(normalizeCalendarDate(ev.date)).getTime();
        const evEnd = ev.endDate
          ? endOfDay(normalizeCalendarDate(ev.endDate)).getTime()
          : endOfDay(normalizeCalendarDate(ev.date)).getTime();
        const minEv = Math.min(evStart, evEnd);
        const maxEv = Math.max(evStart, evEnd);
        return maxEv >= rangeStartMs && minEv <= rangeEndMs;
      })
      .sort((a, b) => {
        const da = normalizeCalendarDate(a.date).getTime();
        const db = normalizeCalendarDate(b.date).getTime();
        if (da !== db) return da - db;
        return (a.startTime || "00:00").localeCompare(b.startTime || "00:00");
      });

    const headerLines = [
      `*Agenda Vita Baby — ${label}* 📅`,
      selectedProf ? `*Assessora:* ${selectedProf.name}` : null,
      "",
    ].filter((line): line is string => line !== null);

    const bodyLines =
      matching.length === 0
        ? ["Nenhum compromisso agendado para este período."]
        : matching.map((ev) => {
            const start = normalizeCalendarDate(ev.date);
            const end = ev.endDate ? normalizeCalendarDate(ev.endDate) : start;
            const dateStr = isSameDay(start, end)
              ? format(start, "dd/MM (EEE)", { locale: ptBR })
              : `${format(start, "dd/MM")} até ${format(end, "dd/MM")}`;
            const timeStr = ev.startTime
              ? `${ev.startTime}${ev.endTime ? ` às ${ev.endTime}` : ""}`
              : "Dia todo / Plantão";
            const statusText =
              ev.status && ev.status !== "SCHEDULED"
                ? ` [${STATUS_LABELS[ev.status] || ev.status}]`
                : "";
            const profSuffix =
              !selectedProf && ev.professionalName
                ? ` • ${ev.professionalName}`
                : "";
            return `• *${dateStr}* — ${timeStr}: *${ev.title}*${profSuffix}${statusText}`;
          });

    return {
      periodLabel: label,
      filteredEvents: matching,
      message: [...headerLines, ...bodyLines].join("\n"),
    };
  }, [
    events,
    includeCancelled,
    period,
    referenceDate,
    selectedProf,
    selectedProfId,
  ]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Não foi possível copiar o texto.");
    }
  };

  const openWhatsApp = (phone?: string | null) => {
    const url = buildWhatsAppLink(phone, message);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs gap-1.5 shrink-0 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="hidden sm:inline">Compartilhar Agenda</span>
            <span className="sm:hidden text-xs">WhatsApp</span>
          </Button>
        }
      />
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900 font-heading">
            <MessageCircle className="w-5 h-5 text-emerald-600" />
            Compartilhar Agenda no WhatsApp
          </DialogTitle>
          <DialogDescription>
            Escolha o período e filtre por assessora para gerar a mensagem
            pronta.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Period picker */}
          <div className="space-y-1.5">
            <Label>Período</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: "today", label: "Hoje" },
                  { id: "week", label: "Esta Semana (7d)" },
                  { id: "month", label: "Este Mês" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPeriod(option.id)}
                  className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    period === option.id
                      ? "bg-[#ae4d30] text-white border-[#ae4d30]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Professional filter */}
          <div className="space-y-1.5">
            <Label htmlFor="share-agenda-prof">
              Filtrar por Assessora (Opcional)
            </Label>
            <select
              id="share-agenda-prof"
              value={selectedProfId}
              onChange={(e) => setSelectedProfId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#ae4d30]"
            >
              <option value="">Todas as Assessoras</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.phone ? ` (${p.phone})` : ""}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCancelled}
              onChange={(e) => setIncludeCancelled(e.target.checked)}
              className="rounded border-slate-300 text-[#ae4d30] focus:ring-[#ae4d30]"
            />
            Incluir eventos cancelados
          </label>

          {/* Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Prévia ({periodLabel})</span>
              <span className="font-semibold text-slate-700">
                {filteredEvents.length}{" "}
                {filteredEvents.length === 1 ? "evento" : "eventos"}
              </span>
            </div>
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 max-h-52 overflow-y-auto font-sans">
              {message}
            </pre>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={handleCopy}
              className="w-full sm:w-auto gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" /> Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" /> Copiar texto
                </>
              )}
            </Button>

            {selectedProf?.phone && (
              <Button
                type="button"
                onClick={() => openWhatsApp(selectedProf.phone)}
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar para {selectedProf.name.split(" ")[0]}
              </Button>
            )}

            <Button
              type="button"
              onClick={() => openWhatsApp(null)}
              className="w-full sm:flex-1 bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              Abrir no WhatsApp
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
