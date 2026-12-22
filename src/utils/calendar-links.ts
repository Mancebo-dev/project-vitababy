export interface CalendarExportEvent {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  /** YYYY-MM-DD or Date */
  startDate: Date | string;
  /** Optional inclusive end date (YYYY-MM-DD or Date) */
  endDate?: Date | string | null;
  /** Optional "HH:mm" */
  startTime?: string | null;
  /** Optional "HH:mm" */
  endTime?: string | null;
  /** CANCELLED | CONFIRMED | SCHEDULED | POSTPONED | COMPLETED | PENDING */
  status?: string | null;
  /** Reminder minutes before start (null = no alarm) */
  reminderMinutes?: number | null;
}

const DEFAULT_TIMEZONE = "America/Sao_Paulo";

/**
 * Extract YYYY-MM-DD safely from a Date or ISO/date string without shifting calendar day.
 */
export function toCalendarDateKey(input: Date | string): string {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/);
    if (match) return match[1];
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}-${String(parsed.getUTCDate()).padStart(2, "0")}`;
    }
    return trimmed;
  }

  return `${input.getUTCFullYear()}-${String(input.getUTCMonth() + 1).padStart(2, "0")}-${String(input.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Returns the next calendar day in YYYY-MM-DD (used for exclusive all-day DTEND / Google end.date).
 */
export function addOneCalendarDay(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function normalizeTime(time?: string | null): string | null {
  if (!time) return null;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hh = Number.parseInt(match[1], 10);
  const mm = Number.parseInt(match[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function addOneHour(hhmm: string): string {
  const [h, m] = hhmm.split(":").map((n) => Number.parseInt(n, 10));
  const totalMin = h * 60 + m + 60;
  const wrapped = totalMin >= 24 * 60 ? 23 * 60 + 59 : totalMin;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

function compactDate(dateKey: string): string {
  return dateKey.replace(/-/g, "");
}

function compactDateTime(dateKey: string, hhmm: string): string {
  return `${compactDate(dateKey)}T${hhmm.replace(":", "")}00`;
}

/**
 * Builds a pre-filled Google Calendar Web link ("Adicionar ao Google Agenda").
 * Supports single-day timed events, all-day events, and multi-day events.
 */
export function buildGoogleCalendarTemplateUrl(
  event: CalendarExportEvent,
): string {
  const startKey = toCalendarDateKey(event.startDate);
  const rawEndKey = event.endDate ? toCalendarDateKey(event.endDate) : startKey;
  const endKey = rawEndKey >= startKey ? rawEndKey : startKey;
  const startT = normalizeTime(event.startTime);
  const endT = normalizeTime(event.endTime);

  let datesParam: string;
  if (startT) {
    let resolvedEndKey = endKey;
    let resolvedEndTime = endT || addOneHour(startT);
    // Overnight shift (e.g. 19:00 -> 07:00) on single date
    if (resolvedEndKey === startKey && endT && endT <= startT) {
      resolvedEndKey = addOneCalendarDay(startKey);
      resolvedEndTime = endT;
    }
    datesParam = `${compactDateTime(startKey, startT)}/${compactDateTime(resolvedEndKey, resolvedEndTime)}`;
  } else {
    // Google Calendar uses exclusive end date for all-day events
    datesParam = `${compactDate(startKey)}/${compactDate(addOneCalendarDay(endKey))}`;
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title || "Compromisso Vita Baby",
    dates: datesParam,
    ctz: DEFAULT_TIMEZONE,
  });

  if (event.description?.trim()) {
    params.set("details", event.description.trim());
  }
  if (event.location?.trim()) {
    params.set("location", event.location.trim());
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  // Fold lines longer than 75 chars softly while staying UTF-8 safe
  const limit = 73;
  if (line.length <= limit) return line;
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < line.length) {
    const chunkLen = cursor === 0 ? limit : limit - 1;
    parts.push(
      (cursor === 0 ? "" : " ") + line.slice(cursor, cursor + chunkLen),
    );
    cursor += chunkLen;
  }
  return parts.join("\r\n");
}

function formatUtcStamp(date = new Date()): string {
  const iso = date.toISOString();
  return `${iso.slice(0, 10).replace(/-/g, "")}T${iso.slice(11, 19).replace(/:/g, "")}Z`;
}

function mapIcsStatus(status?: string | null): string {
  switch (status) {
    case "CANCELLED":
      return "CANCELLED";
    case "POSTPONED":
    case "PENDING":
      return "TENTATIVE";
    default:
      return "CONFIRMED";
  }
}

/**
 * Generates an RFC 5545 compliant .ics (iCalendar) file string.
 */
export function buildIcsDocument(
  events: CalendarExportEvent[],
  calendarName = "Vita Baby — Agenda & Escalas",
): string {
  const nowStamp = formatUtcStamp();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vita Baby//Agenda e Escalas//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    foldIcsLine(`X-WR-CALNAME:${escapeIcsText(calendarName)}`),
    `X-WR-TIMEZONE:${DEFAULT_TIMEZONE}`,
    "BEGIN:VTIMEZONE",
    `TZID:${DEFAULT_TIMEZONE}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:-0300",
    "TZOFFSETTO:-0300",
    "TZNAME:BRT",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const ev of events) {
    const startKey = toCalendarDateKey(ev.startDate);
    const rawEndKey = ev.endDate ? toCalendarDateKey(ev.endDate) : startKey;
    const endKey = rawEndKey >= startKey ? rawEndKey : startKey;
    const startT = normalizeTime(ev.startTime);
    const endT = normalizeTime(ev.endTime);
    const uid = `${ev.id.replace(/[^a-zA-Z0-9._-]/g, "-")}@vitababy.com.br`;

    lines.push("BEGIN:VEVENT");
    lines.push(foldIcsLine(`UID:${uid}`));
    lines.push(`DTSTAMP:${nowStamp}`);

    if (startT) {
      let resolvedEndKey = endKey;
      let resolvedEndTime = endT || addOneHour(startT);
      if (resolvedEndKey === startKey && endT && endT <= startT) {
        resolvedEndKey = addOneCalendarDay(startKey);
        resolvedEndTime = endT;
      }
      lines.push(
        `DTSTART;TZID=${DEFAULT_TIMEZONE}:${compactDateTime(startKey, startT)}`,
      );
      lines.push(
        `DTEND;TZID=${DEFAULT_TIMEZONE}:${compactDateTime(resolvedEndKey, resolvedEndTime)}`,
      );
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(startKey)}`);
      lines.push(`DTEND;VALUE=DATE:${compactDate(addOneCalendarDay(endKey))}`);
    }

    lines.push(
      foldIcsLine(`SUMMARY:${escapeIcsText(ev.title || "Vita Baby")}`),
    );
    if (ev.description?.trim()) {
      lines.push(
        foldIcsLine(`DESCRIPTION:${escapeIcsText(ev.description.trim())}`),
      );
    }
    if (ev.location?.trim()) {
      lines.push(foldIcsLine(`LOCATION:${escapeIcsText(ev.location.trim())}`));
    }
    lines.push(`STATUS:${mapIcsStatus(ev.status)}`);

    if (
      typeof ev.reminderMinutes === "number" &&
      Number.isFinite(ev.reminderMinutes) &&
      ev.reminderMinutes >= 0
    ) {
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(
        foldIcsLine(
          `DESCRIPTION:${escapeIcsText(`Lembrete: ${ev.title || "Vita Baby"}`)}`,
        ),
      );
      lines.push(`TRIGGER:-PT${Math.round(ev.reminderMinutes)}M`);
      lines.push("END:VALARM");
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

/**
 * Triggers a browser download of a generated .ics file.
 */
export function downloadIcsFile(filename: string, icsContent: string): void {
  if (typeof window === "undefined") return;
  const safeName = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  const blob = new Blob([icsContent], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
