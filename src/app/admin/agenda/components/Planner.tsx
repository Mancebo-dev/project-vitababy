"use client";

import type { Client, Professional } from "@prisma/client";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  isSameDay,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MonthGrid } from "./MonthGrid";
import { PlannerModal } from "./PlannerModal";
import { ShareAgendaWhatsAppModal } from "./ShareAgendaWhatsAppModal";
import { TimeGrid } from "./TimeGrid";

export type AgendaEvent = {
  source: "PLANNER" | "BOOKING" | "ESCALA_SHIFT";
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  date: Date;
  endDate?: Date | null;
  startTime: string | null;
  endTime: string | null;
  color: string;
  notifyAt?: Date | null;
  reminderMinutes?: number | null;
  reminderNote?: string | null;
  isCompleted?: boolean;
  clientName?: string | null;
  clientPhone?: string | null;
  professionalId?: string;
  professionalName?: string | null;
  googleSyncStatus?: string | null;
  googleHtmlLink?: string | null;
};

type ViewMode = "1d" | "3d" | "7d" | "14d" | "month";

export function Planner({
  initialItems,
  professionals,
  clients = [],
  googleConnected = false,
}: {
  initialItems: AgendaEvent[];
  professionals: Professional[];
  clients?: Client[];
  googleConnected?: boolean;
}) {
  const [view, setView] = useState<ViewMode>("month");
  const [currentDate, setCurrentDate] = useState(new Date());

  const [selectedEvent, setSelectedEvent] = useState<AgendaEvent | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState<Date | null>(null);
  const [draftEndDate, setDraftEndDate] = useState<Date | null>(null);
  const [rangeStart, setRangeStart] = useState<Date | null>(null);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const handlePrev = () => {
    switch (view) {
      case "1d":
        setCurrentDate(subDays(currentDate, 1));
        break;
      case "3d":
        setCurrentDate(subDays(currentDate, 3));
        break;
      case "7d":
        setCurrentDate(subWeeks(currentDate, 1));
        break;
      case "14d":
        setCurrentDate(subWeeks(currentDate, 2));
        break;
      case "month":
        setCurrentDate(subMonths(currentDate, 1));
        break;
    }
  };

  const handleNext = () => {
    switch (view) {
      case "1d":
        setCurrentDate(addDays(currentDate, 1));
        break;
      case "3d":
        setCurrentDate(addDays(currentDate, 3));
        break;
      case "7d":
        setCurrentDate(addWeeks(currentDate, 1));
        break;
      case "14d":
        setCurrentDate(addWeeks(currentDate, 2));
        break;
      case "month":
        setCurrentDate(addMonths(currentDate, 1));
        break;
    }
  };

  const handleToday = () => setCurrentDate(new Date());

  const getHeaderTitle = () => {
    return format(currentDate, "MMMM yyyy", { locale: ptBR });
  };

  const handleOpenNew = () => {
    setSelectedEvent(null);
    setDraftStartDate(currentDate);
    setDraftEndDate(null);
    setRangeStart(null);
    setHoverDate(null);
    setModalOpen(true);
  };

  const handleSelectEvent = (item: AgendaEvent) => {
    setRangeStart(null);
    setHoverDate(null);
    setDraftStartDate(null);
    setDraftEndDate(null);
    setSelectedEvent(item);
    setModalOpen(true);
  };

  const handleSelectDay = (day: Date) => {
    if (!rangeStart) {
      setRangeStart(day);
      setHoverDate(null);
      return;
    }

    if (isSameDay(day, rangeStart)) {
      setSelectedEvent(null);
      setDraftStartDate(rangeStart);
      setDraftEndDate(null);
      setRangeStart(null);
      setHoverDate(null);
      setModalOpen(true);
      return;
    }

    const start = day < rangeStart ? day : rangeStart;
    const end = day < rangeStart ? rangeStart : day;
    setSelectedEvent(null);
    setDraftStartDate(start);
    setDraftEndDate(end);
    setRangeStart(null);
    setHoverDate(null);
    setModalOpen(true);
  };

  const handleCreateOnSingleDay = () => {
    if (!rangeStart) return;
    setSelectedEvent(null);
    setDraftStartDate(rangeStart);
    setDraftEndDate(null);
    setRangeStart(null);
    setHoverDate(null);
    setModalOpen(true);
  };

  const handleCancelRange = () => {
    setRangeStart(null);
    setHoverDate(null);
  };

  const handleModalOpenChange = (nextOpen: boolean) => {
    setModalOpen(nextOpen);
    if (!nextOpen) {
      setSelectedEvent(null);
      setDraftStartDate(null);
      setDraftEndDate(null);
      setRangeStart(null);
      setHoverDate(null);
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden min-w-0 min-h-0">
      {/* Planner Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between p-3 sm:p-4 border-b border-slate-100 gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToday}
              className="shrink-0 text-xs sm:text-sm"
            >
              Hoje
            </Button>
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                aria-label="Período anterior"
                onClick={handlePrev}
                className="p-1.5 sm:p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="font-heading font-bold text-base sm:text-lg text-slate-800 capitalize min-w-[125px] sm:min-w-[150px] text-center">
                {getHeaderTitle()}
              </span>
              <button
                type="button"
                aria-label="Próximo período"
                onClick={handleNext}
                className="p-1.5 sm:p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <ShareAgendaWhatsAppModal
              events={initialItems}
              professionals={professionals}
              referenceDate={currentDate}
            />
            <Button
              type="button"
              size="sm"
              onClick={handleOpenNew}
              className="bg-[#af4d30] hover:bg-[#af4d30]/90 text-white rounded-xl shadow-xs shrink-0 gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Novo</span>
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2 sm:gap-3 w-full lg:w-auto">
          <div className="flex bg-slate-100 p-1 rounded-lg w-full lg:w-auto overflow-x-auto no-scrollbar">
            {(["1d", "3d", "7d", "14d", "month"] as ViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setView(m);
                  if (m !== "month") {
                    setRangeStart(null);
                    setHoverDate(null);
                  }
                }}
                className={`flex-1 lg:flex-initial px-2.5 sm:px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  view === m
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m === "1d" && "Dia"}
                {m === "3d" && "3 Dias"}
                {m === "7d" && "Semana"}
                {m === "14d" && "2 Semanas"}
                {m === "month" && "Mês"}
              </button>
            ))}
          </div>

          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <ShareAgendaWhatsAppModal
              events={initialItems}
              professionals={professionals}
              referenceDate={currentDate}
            />
            <Button
              type="button"
              onClick={handleOpenNew}
              className="bg-[#af4d30] hover:bg-[#af4d30]/90 text-white rounded-xl shadow-sm shrink-0 gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Novo</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Range Selection Banner (Month View) */}
      {view === "month" && rangeStart && (
        <div className="px-3 sm:px-4 py-2 bg-[#ae4d30]/10 border-b border-[#ae4d30]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-800">
          <div className="flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-[#ae4d30] shrink-0" />
            <span>
              Dia inicial selecionado:{" "}
              <strong>
                {format(rangeStart, "dd/MM/yyyy", { locale: ptBR })}
              </strong>{" "}
              — clique no dia final para evento de vários dias, ou clique
              novamente no mesmo dia para abrir.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <Button
              type="button"
              size="xs"
              onClick={handleCreateOnSingleDay}
              className="bg-[#ae4d30] hover:bg-[#ae4d30]/90 text-white"
            >
              Criar neste dia
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={handleCancelRange}
              className="gap-1"
            >
              <X className="w-3 h-3" /> Cancelar
            </Button>
          </div>
        </div>
      )}

      {/* Grid Content */}
      <div className="flex-1 overflow-hidden min-h-0">
        {view === "month" ? (
          <MonthGrid
            date={currentDate}
            items={initialItems}
            onSelectEvent={handleSelectEvent}
            onSelectDay={handleSelectDay}
            onQuickCreateDay={(day) => {
              setSelectedEvent(null);
              setDraftStartDate(day);
              setDraftEndDate(null);
              setRangeStart(null);
              setHoverDate(null);
              setModalOpen(true);
            }}
            rangeStart={rangeStart}
            hoverDate={hoverDate}
            onHoverDate={setHoverDate}
          />
        ) : (
          <TimeGrid
            date={currentDate}
            view={view}
            items={initialItems}
            onSelectEvent={handleSelectEvent}
          />
        )}
      </div>

      {/* Single controlled PlannerModal instance */}
      <PlannerModal
        open={modalOpen}
        onOpenChange={handleModalOpenChange}
        event={selectedEvent}
        initialStartDate={draftStartDate}
        initialEndDate={draftEndDate}
        professionals={professionals}
        clients={clients}
        googleConnected={googleConnected}
      />
    </div>
  );
}
