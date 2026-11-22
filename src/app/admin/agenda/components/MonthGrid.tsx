"use client";

import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { Bell } from "lucide-react";
import { useMemo } from "react";
import type { AgendaEvent } from "./Planner";

export function normalizeCalendarDate(input: Date | string): Date {
  const d = new Date(input);
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0
  ) {
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  return d;
}

export function isEventOnDay(item: AgendaEvent, day: Date): boolean {
  const target = startOfDay(day).getTime();
  const start = startOfDay(normalizeCalendarDate(item.date)).getTime();
  const end = item.endDate
    ? startOfDay(normalizeCalendarDate(item.endDate)).getTime()
    : start;
  const minDate = Math.min(start, end);
  const maxDate = Math.max(start, end);
  return target >= minDate && target <= maxDate;
}

interface MonthGridProps {
  date: Date;
  items: AgendaEvent[];
  onSelectEvent: (item: AgendaEvent) => void;
  onSelectDay: (day: Date) => void;
  rangeStart: Date | null;
  hoverDate: Date | null;
  onHoverDate?: (day: Date | null) => void;
}

export function MonthGrid({
  date,
  items,
  onSelectEvent,
  onSelectDay,
  rangeStart,
  hoverDate,
  onHoverDate,
}: MonthGridProps) {
  const monthDays = useMemo(() => {
    const monthStart = startOfMonth(date);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const days: Date[] = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  }, [date]);

  const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const previewMin = useMemo(() => {
    if (!rangeStart) return null;
    const s = startOfDay(rangeStart).getTime();
    const h = hoverDate ? startOfDay(hoverDate).getTime() : s;
    return Math.min(s, h);
  }, [rangeStart, hoverDate]);

  const previewMax = useMemo(() => {
    if (!rangeStart) return null;
    const s = startOfDay(rangeStart).getTime();
    const h = hoverDate ? startOfDay(hoverDate).getTime() : s;
    return Math.max(s, h);
  }, [rangeStart, hoverDate]);

  return (
    <div className="flex flex-col h-full bg-white min-h-0">
      {/* Week Header */}
      <div className="grid grid-cols-7 border-b border-slate-200 shrink-0">
        {weekDays.map((d) => (
          <div
            key={d}
            className="py-2.5 sm:py-3 text-center text-[11px] sm:text-xs font-bold text-slate-500 uppercase border-r border-slate-100 last:border-r-0"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="flex-1 grid grid-cols-7 auto-rows-fr bg-slate-200/80 gap-[1px] border-b border-slate-200 overflow-y-auto">
        {monthDays.map((d) => {
          const isCurrentMonth = isSameMonth(d, date);
          const isToday = isSameDay(d, new Date());
          const dayItems = items.filter((item) => isEventOnDay(item, d));
          const dayTime = startOfDay(d).getTime();
          const isRangeStart = rangeStart ? isSameDay(d, rangeStart) : false;
          const isInPreviewRange =
            previewMin !== null &&
            previewMax !== null &&
            dayTime >= previewMin &&
            dayTime <= previewMax;

          return (
            <div
              key={d.toISOString()}
              className={`relative p-1 sm:p-1.5 overflow-hidden flex flex-col gap-1 transition-colors min-h-[84px] sm:min-h-[115px] ${
                isRangeStart
                  ? "bg-[#ae4d30]/15 ring-2 ring-inset ring-[#ae4d30]"
                  : isInPreviewRange
                    ? "bg-[#ae4d30]/8"
                    : isCurrentMonth
                      ? "bg-white hover:bg-slate-50/90"
                      : "bg-slate-50/70 opacity-60 hover:bg-slate-100/70"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectDay(d)}
                onMouseEnter={() => onHoverDate?.(d)}
                onFocus={() => onHoverDate?.(d)}
                aria-label={`Selecionar dia ${format(d, "dd/MM/yyyy")}`}
                className="absolute inset-0 z-0 w-full h-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ae4d30]"
              />

              <div className="relative z-10 flex items-center justify-between pointer-events-none">
                {isRangeStart ? (
                  <span className="hidden sm:inline-block text-[9px] font-bold uppercase tracking-wider text-[#ae4d30] px-1">
                    Início
                  </span>
                ) : (
                  <span />
                )}
                <span
                  className={`text-[11px] sm:text-xs w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full font-semibold ${
                    isToday
                      ? "bg-[#af4d30] text-white shadow-xs"
                      : isRangeStart
                        ? "bg-[#ae4d30]/20 text-[#ae4d30]"
                        : "text-slate-700"
                  }`}
                >
                  {format(d, "d")}
                </span>
              </div>

              <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-1 pointer-events-none">
                {dayItems.map((item) => {
                  const startDate = normalizeCalendarDate(item.date);
                  const endDate = item.endDate
                    ? normalizeCalendarDate(item.endDate)
                    : startDate;
                  const isMultiDay = !isSameDay(startDate, endDate);
                  const isStart = isSameDay(startDate, d);
                  const isEnd = isSameDay(endDate, d);
                  const isCompleted =
                    item.status === "COMPLETED" || Boolean(item.isCompleted);
                  const isCancelled = item.status === "CANCELLED";
                  const isPostponed = item.status === "POSTPONED";
                  const hasReminder =
                    Boolean(item.notifyAt) ||
                    Boolean(item.reminderNote) ||
                    item.type === "REMINDER";

                  let spanClasses = "rounded";
                  if (isMultiDay) {
                    if (isStart && !isEnd) {
                      spanClasses = "rounded-l rounded-r-none -mr-1 sm:-mr-1.5";
                    } else if (!isStart && !isEnd) {
                      spanClasses = "rounded-none -mx-1 sm:-mx-1.5";
                    } else if (!isStart && isEnd) {
                      spanClasses = "rounded-r rounded-l-none -ml-1 sm:-ml-1.5";
                    }
                  }

                  return (
                    <button
                      type="button"
                      key={`${item.source}-${item.id}`}
                      onMouseEnter={() => onHoverDate?.(d)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(item);
                      }}
                      className={`pointer-events-auto text-left text-[10px] sm:text-xs px-1.5 py-0.5 text-white font-medium flex items-center gap-1 transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer ${spanClasses} ${
                        isCancelled
                          ? "opacity-55 line-through"
                          : isCompleted
                            ? "opacity-75 line-through"
                            : ""
                      } ${isPostponed ? "ring-1 ring-amber-300" : ""}`}
                      style={{ backgroundColor: item.color || "#ae4d30" }}
                      title={`${item.title}${isPostponed ? " (Adiado)" : ""}${isCancelled ? " (Cancelado)" : ""}`}
                    >
                      {hasReminder && (
                        <Bell className="w-2.5 h-2.5 shrink-0 opacity-95" />
                      )}
                      <span className="truncate flex-1">
                        {isMultiDay && !isStart ? "(Cont.) " : ""}
                        {item.startTime && isStart ? `${item.startTime} ` : ""}
                        {item.title}
                      </span>
                      {isPostponed && (
                        <span className="hidden sm:inline shrink-0 text-[9px] font-bold uppercase bg-amber-950/35 px-1 rounded">
                          Adiado
                        </span>
                      )}
                      {isCancelled && (
                        <span className="hidden sm:inline shrink-0 text-[9px] font-bold uppercase bg-black/30 px-1 rounded">
                          Canc.
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
