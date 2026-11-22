"use client";

import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell } from "lucide-react";
import { useMemo } from "react";
import { isEventOnDay, normalizeCalendarDate } from "./MonthGrid";
import type { AgendaEvent } from "./Planner";

interface TimeGridProps {
  date: Date;
  view: "1d" | "3d" | "7d" | "14d";
  items: AgendaEvent[];
  onSelectEvent: (item: AgendaEvent) => void;
}

function isAllDayOrMultiDay(item: AgendaEvent): boolean {
  if (!item.startTime) return true;
  if (item.endDate) {
    const start = normalizeCalendarDate(item.date);
    const end = normalizeCalendarDate(item.endDate);
    if (!isSameDay(start, end)) return true;
  }
  return false;
}

export function TimeGrid({ date, view, items, onSelectEvent }: TimeGridProps) {
  const days = useMemo(() => {
    let start = date;
    if (view === "7d" || view === "14d") {
      start = startOfWeek(date, { weekStartsOn: 0 });
    }

    let daysCount = 1;
    if (view === "3d") daysCount = 3;
    if (view === "7d") daysCount = 7;
    if (view === "14d") daysCount = 14;

    return Array.from({ length: daysCount }).map((_, i) => addDays(start, i));
  }, [date, view]);

  const hours = Array.from({ length: 24 }).map((_, i) => i);

  const dayColumns = useMemo(() => {
    return days.map((d) => {
      const dayEvents = items.filter((item) => isEventOnDay(item, d));
      return {
        day: d,
        allDayEvents: dayEvents.filter(isAllDayOrMultiDay),
        timedEvents: dayEvents.filter((item) => !isAllDayOrMultiDay(item)),
      };
    });
  }, [days, items]);

  const hasAnyAllDay = dayColumns.some((col) => col.allDayEvents.length > 0);

  return (
    <div className="flex flex-col h-full bg-slate-50 min-h-0 min-w-0 relative">
      {/* Container principal com scroll bidirecional */}
      <div className="flex-1 overflow-auto custom-scrollbar relative flex">
        {/* Coluna fixa à esquerda (Horários) */}
        <div className="w-[56px] sm:w-[60px] shrink-0 sticky left-0 z-30 bg-white border-r border-slate-100 flex flex-col">
          {/* Header spacer + All-day label */}
          <div className="sticky top-0 z-40 bg-white border-b border-slate-200 shrink-0">
            <div className="h-[60px]" />
            {hasAnyAllDay && (
              <div className="min-h-[38px] px-1 py-1.5 border-t border-slate-100 flex items-center justify-center">
                <span className="text-[10px] font-semibold text-slate-400 uppercase text-center leading-tight">
                  Dia todo
                </span>
              </div>
            )}
          </div>

          {/* Horários ao longo da coluna */}
          <div className="flex-1 relative">
            {hours.map((h) => (
              <div
                key={h}
                className="h-[60px] flex justify-end pr-2 pt-1 w-full border-b border-transparent"
              >
                <span className="text-xs font-medium text-slate-400 leading-none">
                  {h.toString().padStart(2, "0")}:00
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Grade central (Dias + Linhas + Eventos) */}
        <div className="flex flex-col flex-1 min-w-max">
          {/* Cabeçalho dos dias + Strip Dia Todo / Multi-dia (Fixo no topo) */}
          <div className="sticky top-0 z-20 bg-white border-b border-slate-200 shrink-0 flex flex-col">
            <div className="flex h-[60px]">
              {days.map((d) => {
                const isToday = isSameDay(d, new Date());
                return (
                  <div
                    key={d.toISOString()}
                    className="flex-1 min-w-[140px] sm:min-w-[155px] py-1 text-center border-r border-slate-100 last:border-r-0 flex flex-col items-center justify-center gap-0.5"
                  >
                    <span className="text-[10px] sm:text-xs font-medium text-slate-500 uppercase">
                      {format(d, "EEE", { locale: ptBR })}
                    </span>
                    <span
                      className={`text-sm sm:text-base font-bold w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full ${
                        isToday ? "bg-[#af4d30] text-white" : "text-slate-800"
                      }`}
                    >
                      {format(d, "d")}
                    </span>
                  </div>
                );
              })}
            </div>

            {hasAnyAllDay && (
              <div className="flex border-t border-slate-100 bg-slate-50/60 min-h-[38px]">
                {dayColumns.map(({ day, allDayEvents }) => (
                  <div
                    key={`allday-${day.toISOString()}`}
                    className="flex-1 min-w-[140px] sm:min-w-[155px] p-1 border-r border-slate-100 last:border-r-0 flex flex-col gap-1 max-h-[96px] overflow-y-auto custom-scrollbar"
                  >
                    {allDayEvents.map((item) => {
                      const startDate = normalizeCalendarDate(item.date);
                      const isStart = isSameDay(startDate, day);
                      const isCompleted =
                        item.status === "COMPLETED" ||
                        Boolean(item.isCompleted);
                      const isCancelled = item.status === "CANCELLED";
                      const isPostponed = item.status === "POSTPONED";
                      const hasReminder =
                        Boolean(item.notifyAt) ||
                        Boolean(item.reminderNote) ||
                        item.type === "REMINDER";

                      return (
                        <button
                          type="button"
                          key={`allday-${item.source}-${item.id}`}
                          onClick={() => onSelectEvent(item)}
                          className={`w-full text-left text-[11px] px-2 py-1 rounded text-white font-medium flex items-center gap-1 shadow-2xs transition-opacity hover:opacity-95 cursor-pointer ${
                            isCancelled
                              ? "opacity-55 line-through"
                              : isCompleted
                                ? "opacity-75 line-through"
                                : ""
                          } ${isPostponed ? "ring-1 ring-amber-300" : ""}`}
                          style={{ backgroundColor: item.color || "#ae4d30" }}
                          title={item.title}
                        >
                          {hasReminder && (
                            <Bell className="w-3 h-3 shrink-0 opacity-95" />
                          )}
                          <span className="truncate flex-1">
                            {!isStart ? "(Cont.) " : ""}
                            {item.startTime ? `${item.startTime} ` : ""}
                            {item.title}
                          </span>
                          {isPostponed && (
                            <span className="text-[9px] uppercase font-bold bg-black/25 px-1 rounded shrink-0">
                              Adiado
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Área de conteúdo e Eventos com horário */}
          <div className="flex flex-1 relative bg-white">
            {dayColumns.map(({ day, timedEvents }) => (
              <div
                key={`col-${day.toISOString()}`}
                className="flex-1 min-w-[140px] sm:min-w-[155px] border-r border-slate-100 last:border-r-0 relative"
              >
                {/* Linhas Horizontais */}
                {hours.map((h) => (
                  <div
                    key={h}
                    className="h-[60px] border-b border-slate-50 w-full"
                  />
                ))}

                {/* Eventos com horário neste dia */}
                {timedEvents.map((item) => {
                  const [startH, startM] = (item.startTime || "09:00")
                    .split(":")
                    .map(Number);
                  const top = (startH || 0) * 60 + (startM || 0);

                  let endTotal = top + 60;
                  if (item.endTime) {
                    const [endH, endM] = item.endTime.split(":").map(Number);
                    const parsedEnd = (endH || 0) * 60 + (endM || 0);
                    endTotal = parsedEnd > top ? parsedEnd : 24 * 60;
                  }
                  const height = Math.max(endTotal - top, 28);

                  const isCompleted =
                    item.status === "COMPLETED" || Boolean(item.isCompleted);
                  const isCancelled = item.status === "CANCELLED";
                  const isPostponed = item.status === "POSTPONED";
                  const hasReminder =
                    Boolean(item.notifyAt) ||
                    Boolean(item.reminderNote) ||
                    item.type === "REMINDER";

                  return (
                    <button
                      type="button"
                      key={`timed-${item.source}-${item.id}`}
                      onClick={() => onSelectEvent(item)}
                      className={`absolute left-1 right-1 rounded-md p-1.5 text-left text-xs text-white shadow-sm overflow-hidden flex flex-col transition-transform hover:scale-[1.02] hover:z-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                        isCancelled
                          ? "opacity-55 line-through"
                          : isCompleted
                            ? "opacity-75 line-through"
                            : "opacity-95"
                      } ${isPostponed ? "ring-1 ring-amber-300" : ""}`}
                      style={{
                        top: `${top}px`,
                        height: `${height}px`,
                        backgroundColor: item.color || "#ae4d30",
                        zIndex: 10,
                      }}
                      title={`${item.startTime}${item.endTime ? ` - ${item.endTime}` : ""}: ${item.title}`}
                    >
                      <div className="flex items-center gap-1 w-full min-w-0">
                        {hasReminder && (
                          <Bell className="w-3 h-3 shrink-0 opacity-95" />
                        )}
                        <span className="font-bold truncate flex-1">
                          {item.title}
                        </span>
                        {isPostponed && (
                          <span className="text-[9px] font-bold uppercase bg-black/25 px-1 rounded shrink-0">
                            Adiado
                          </span>
                        )}
                      </div>
                      {height > 32 && (
                        <span className="truncate opacity-90 text-[11px]">
                          {item.startTime}
                          {item.endTime ? ` - ${item.endTime}` : ""}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
