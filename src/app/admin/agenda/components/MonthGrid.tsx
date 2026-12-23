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
import { Bell, Plus } from "lucide-react";
import { useMemo, useState } from "react";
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
  onQuickCreateDay?: (day: Date) => void;
  rangeStart: Date | null;
  hoverDate: Date | null;
  onHoverDate?: (day: Date | null) => void;
}

export function MonthGrid({
  date,
  items,
  onSelectEvent,
  onSelectDay,
  onQuickCreateDay,
  rangeStart,
  hoverDate,
  onHoverDate,
}: MonthGridProps) {
  const [mobileFocusedDay, setMobileFocusedDay] = useState<Date>(() =>
    startOfDay(new Date()),
  );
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

  const mobileDayItems = useMemo(
    () => items.filter((item) => isEventOnDay(item, mobileFocusedDay)),
    [items, mobileFocusedDay],
  );

  const handleDayClick = (day: Date) => {
    setMobileFocusedDay(day);
    onSelectDay(day);
  };

  return (
    <div className="flex flex-col h-full bg-white min-h-0">
      {/* Week Header */}
      <div className="grid grid-cols-7 border-b border-slate-200 shrink-0">
        {weekDays.map((d) => (
          <div
            key={d}
            className="py-2 sm:py-3 text-center text-[11px] sm:text-xs font-bold text-slate-500 uppercase border-r border-slate-100 last:border-r-0"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="sm:flex-1 grid grid-cols-7 sm:auto-rows-fr bg-slate-200/80 gap-[1px] border-b border-slate-200 overflow-y-auto">
        {monthDays.map((d) => {
          const isCurrentMonth = isSameMonth(d, date);
          const isToday = isSameDay(d, new Date());
          const isMobileSelected = isSameDay(d, mobileFocusedDay);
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
              className={`relative p-1 sm:p-1.5 overflow-hidden flex flex-col gap-1 transition-colors min-h-[54px] sm:min-h-[115px] ${
                isRangeStart
                  ? "bg-[#ae4d30]/15 ring-2 ring-inset ring-[#ae4d30]"
                  : isInPreviewRange
                    ? "bg-[#ae4d30]/8"
                    : isMobileSelected
                      ? "bg-[#ae4d30]/8 sm:bg-white sm:hover:bg-slate-50/90"
                      : isCurrentMonth
                        ? "bg-white hover:bg-slate-50/90"
                        : "bg-slate-50/70 opacity-60 hover:bg-slate-100/70"
              }`}
            >
              <button
                type="button"
                onClick={() => handleDayClick(d)}
                onMouseEnter={() => onHoverDate?.(d)}
                onFocus={() => onHoverDate?.(d)}
                aria-label={`Selecionar dia ${format(d, "dd/MM/yyyy")}`}
                className="absolute inset-0 z-0 w-full h-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ae4d30]"
              />

              <div className="relative z-10 flex items-center justify-center sm:justify-between pointer-events-none">
                {isRangeStart ? (
                  <span className="hidden sm:inline-block text-[9px] font-bold uppercase tracking-wider text-[#ae4d30] px-1">
                    Início
                  </span>
                ) : (
                  <span className="hidden sm:inline-block" />
                )}
                <span
                  className={`text-xs w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full font-semibold ${
                    isToday
                      ? "bg-[#af4d30] text-white shadow-xs"
                      : isRangeStart || isMobileSelected
                        ? "bg-[#ae4d30]/15 text-[#ae4d30] sm:bg-transparent sm:text-slate-700"
                        : "text-slate-700"
                  }`}
                >
                  {format(d, "d")}
                </span>
              </div>

              {/* Mobile: Compact dot indicators so cells stay legible and tappable */}
              {dayItems.length > 0 && (
                <div className="relative z-10 flex sm:hidden items-center justify-center flex-wrap gap-1 pt-0.5 pointer-events-none">
                  {dayItems.slice(0, 3).map((item) => (
                    <span
                      key={`dot-${item.source}-${item.id}`}
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.color || "#ae4d30" }}
                    />
                  ))}
                  {dayItems.length > 3 && (
                    <span className="text-[9px] font-bold text-slate-500 leading-none">
                      +{dayItems.length - 3}
                    </span>
                  )}
                </div>
              )}

              {/* Tablet & Desktop: Rich multi-day span bars */}
              <div className="relative z-10 hidden sm:flex flex-1 overflow-y-auto custom-scrollbar flex-col gap-1 pointer-events-none">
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
                      spanClasses = "rounded-l rounded-r-none -mr-1.5";
                    } else if (!isStart && !isEnd) {
                      spanClasses = "rounded-none -mx-1.5";
                    } else if (!isStart && isEnd) {
                      spanClasses = "rounded-r rounded-l-none -ml-1.5";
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
                      className={`pointer-events-auto text-left text-xs px-1.5 py-0.5 text-white font-medium flex items-center gap-1 transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer ${spanClasses} ${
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
                        <span className="shrink-0 text-[9px] font-bold uppercase bg-amber-950/35 px-1 rounded">
                          Adiado
                        </span>
                      )}
                      {isCancelled && (
                        <span className="shrink-0 text-[9px] font-bold uppercase bg-black/30 px-1 rounded">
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

      {/* Mobile Selected Day Agenda List */}
      <div className="sm:hidden border-t border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Agenda do dia
            </p>
            <p className="text-sm font-bold text-slate-900">
              {format(mobileFocusedDay, "dd/MM/yyyy")}
              {isSameDay(mobileFocusedDay, new Date()) && (
                <span className="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#ae4d30]/10 text-[#ae4d30]">
                  Hoje
                </span>
              )}
            </p>
          </div>
          {onQuickCreateDay && (
            <button
              type="button"
              onClick={() => onQuickCreateDay(mobileFocusedDay)}
              className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-lg bg-[#ae4d30] text-white text-xs font-semibold shadow-xs shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo neste dia
            </button>
          )}
        </div>

        {mobileDayItems.length === 0 ? (
          <p className="text-xs text-slate-500 bg-white border border-dashed border-slate-200 rounded-xl p-3.5 text-center">
            Nenhum evento, atendimento ou plantão neste dia.
          </p>
        ) : (
          <div className="space-y-2">
            {mobileDayItems.map((item) => {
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
                  key={`mobile-day-${item.source}-${item.id}`}
                  onClick={() => onSelectEvent(item)}
                  className="w-full text-left bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-3 shadow-2xs active:bg-slate-50 min-h-[52px] cursor-pointer"
                >
                  <span
                    className="w-1.5 self-stretch rounded-full shrink-0"
                    style={{ backgroundColor: item.color || "#ae4d30" }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {hasReminder && (
                        <Bell className="w-3.5 h-3.5 text-[#ae4d30] shrink-0" />
                      )}
                      <p
                        className={`text-sm font-semibold text-slate-900 break-words ${
                          isCancelled || isCompleted
                            ? "line-through opacity-65"
                            : ""
                        }`}
                      >
                        {item.title}
                      </p>
                      {isPostponed && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Adiado
                        </span>
                      )}
                      {isCancelled && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          Cancelado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.startTime
                        ? `${item.startTime}${item.endTime ? ` às ${item.endTime}` : ""}`
                        : "Dia inteiro / Plantão"}
                      {item.professionalName
                        ? ` • ${item.professionalName}`
                        : ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
