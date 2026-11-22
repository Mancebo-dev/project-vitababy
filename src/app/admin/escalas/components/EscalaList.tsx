"use client";

import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Calendar as CalendarIcon, Clock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteSchedule } from "../actions";
import { EditEscalaModal } from "./EditEscalaModal";
import { ShareEscalaModal } from "./ShareEscalaModal";

type ScheduleProps = {
  id: string;
  month: string;
  title: string | null;
  clientId?: string;
  client: { id?: string; name: string; phone?: string | null };
  shifts: {
    id: string;
    date: Date;
    startTime?: string | null;
    endTime?: string | null;
    status: string;
    professional: {
      id?: string;
      name: string;
      color: string | null;
      phone?: string | null;
    };
  }[];
};

const SHIFT_STATUS_STYLES: Record<
  string,
  { label: string; className: string }
> = {
  SCHEDULED: {
    label: "Agendado",
    className: "bg-sky-100 text-sky-800 border-sky-200",
  },
  CONFIRMED: {
    label: "Confirmado",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  POSTPONED: {
    label: "Adiado",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  COMPLETED: {
    label: "Concluído",
    className: "bg-slate-200 text-slate-700 border-slate-300",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

export function EscalaList({
  schedules,
  professionals = [],
}: {
  schedules: ScheduleProps[];
  professionals?: { id: string; name: string }[];
}) {
  const handleDelete = async (id: string) => {
    if (confirm("Tem certeza que deseja excluir esta escala?")) {
      await deleteSchedule(id);
    }
  };

  return (
    <div className="divide-y divide-slate-100">
      {schedules.map((schedule) => (
        <div key={schedule.id} className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-4">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {schedule.title || `Escala: ${schedule.month}`}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Cliente:{" "}
                <span className="font-medium text-slate-700">
                  {schedule.client.name}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ShareEscalaModal schedule={schedule} />

              <EditEscalaModal
                schedule={schedule}
                professionals={professionals}
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                onClick={() => handleDelete(schedule.id)}
              >
                <Trash2 className="w-4 h-4 mr-1.5" /> Excluir
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {schedule.shifts.map((shift) => {
              const statusInfo = SHIFT_STATUS_STYLES[shift.status] || {
                label: shift.status,
                className: "bg-slate-200 text-slate-600 border-slate-300",
              };

              return (
                <div
                  key={shift.id}
                  className="border border-slate-200 rounded-lg p-3.5 sm:p-4 bg-slate-50 relative overflow-hidden"
                >
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{
                      backgroundColor: shift.professional.color || "#ae4d30",
                    }}
                  />
                  <div
                    suppressHydrationWarning
                    className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 mb-2"
                  >
                    <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                    {format(
                      new Date(
                        new Date(shift.date).getTime() +
                          new Date(shift.date).getTimezoneOffset() * 60000,
                      ),
                      "dd 'de' MMMM, yyyy",
                      { locale: ptBR },
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 mb-3">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    {shift.startTime
                      ? `${shift.startTime} às ${shift.endTime || "A definir"}`
                      : "Plantão / Dia Todo"}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-200">
                    <span
                      className="text-xs sm:text-sm font-medium truncate"
                      style={{ color: shift.professional.color || "#ae4d30" }}
                    >
                      {shift.professional.name}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border shrink-0 ${statusInfo.className}`}
                    >
                      {statusInfo.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
