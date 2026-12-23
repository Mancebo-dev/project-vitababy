import type { GoogleCalendarIntegration } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/infrastructure/db/prisma";
import {
  decryptSecret,
  encryptSecret,
  generateRandomToken,
} from "@/infrastructure/security/crypto";
import {
  addOneCalendarDay,
  type CalendarExportEvent,
  toCalendarDateKey,
} from "@/utils/calendar-links";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const TIMEZONE = "America/Sao_Paulo";

export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

export type SyncEntityType = "PLANNER_ITEM" | "BOOKING" | "ESCALA_SHIFT";

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
  accessRole?: string;
}

interface GoogleEventPayload {
  summary: string;
  description?: string;
  location?: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  colorId?: string;
  status?: "confirmed" | "tentative" | "cancelled";
  reminders?: {
    useDefault: boolean;
    overrides?: { method: "popup" | "email"; minutes: number }[];
  };
  attendees?: { email: string; displayName?: string }[];
  extendedProperties?: {
    private: Record<string, string>;
  };
}

interface GoogleEventResponse {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  etag?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

export interface BidirectionalSyncSummary {
  pulled: number;
  importedFromGoogle: number;
  createdInGoogle: number;
  updatedInGoogle: number;
  errors: number;
  errorMessages: string[];
}

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function getAppBaseUrl(): string {
  const raw =
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

function isAllowedOriginHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  let envHostname = "";
  try {
    envHostname = new URL(getAppBaseUrl()).hostname.toLowerCase();
  } catch {
    envHostname = "";
  }

  return (
    normalized === "vitababy.com.br" ||
    normalized === "www.vitababy.com.br" ||
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized.endsWith(".vercel.app") ||
    (Boolean(envHostname) && normalized === envHostname)
  );
}

/**
 * Resolves the real request origin (scheme + host) validated against an allowlist
 * so OAuth redirects and cookies always match apex, www, Vercel, or localhost.
 */
export function resolveOriginFromHeaders(
  headersList: { get(name: string): string | null },
  fallbackOrigin?: string,
): string {
  const rawHost =
    headersList.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headersList.get("host")?.trim() ||
    "";

  if (rawHost) {
    try {
      const candidateProto = headersList
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim();
      const provisional = new URL(`https://${rawHost}`);
      const hostname = provisional.hostname.toLowerCase();
      if (isAllowedOriginHost(hostname)) {
        const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
        const proto =
          candidateProto === "http" || candidateProto === "https"
            ? candidateProto
            : isLocal
              ? "http"
              : "https";
        return `${proto}://${rawHost}`.replace(/\/+$/, "");
      }
    } catch {
      // Fall through to fallbackOrigin / getAppBaseUrl
    }
  }

  if (fallbackOrigin) {
    try {
      const parsed = new URL(fallbackOrigin);
      if (isAllowedOriginHost(parsed.hostname)) {
        return parsed.origin.replace(/\/+$/, "");
      }
    } catch {
      // Fall through
    }
  }

  return getAppBaseUrl();
}

export function getGoogleOAuthRedirectUri(originOverride?: string): string {
  const base = (originOverride || getAppBaseUrl()).replace(/\/+$/, "");
  return `${base}/api/integrations/google-calendar/callback`;
}

export function buildGoogleOAuthConsentUrl(
  state: string,
  redirectUriOverride?: string,
): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: redirectUriOverride || getGoogleOAuthRedirectUri(),
    response_type: "code",
    scope: GOOGLE_CALENDAR_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(
  code: string,
  redirectUriOverride?: string,
): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  email: string;
}> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirect_uri: redirectUriOverride || getGoogleOAuthRedirectUri(),
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha ao trocar código OAuth Google: ${errText}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!data.access_token) {
    throw new Error("Google OAuth não retornou access_token.");
  }

  const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${data.access_token}` },
  });
  const userInfo = userInfoRes.ok
    ? ((await userInfoRes.json()) as { email?: string })
    : {};

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || "",
    expiresAt: new Date(Date.now() + (data.expires_in ?? 3600) * 1000),
    email: userInfo.email || "Conta Google",
  };
}

function mapHexToGoogleColorId(hex?: string | null): string | undefined {
  if (!hex) return undefined;
  const normalized = hex.toLowerCase();
  if (normalized.includes("ae4d30") || normalized.includes("c66e56"))
    return "6"; // Tangerine
  if (normalized.includes("eab308") || normalized.includes("f59e0b"))
    return "5"; // Banana
  if (normalized.includes("10b981") || normalized.includes("059669"))
    return "10"; // Basil
  if (normalized.includes("3b82f6") || normalized.includes("0284c7"))
    return "9"; // Blueberry
  if (normalized.includes("8b5cf6")) return "3"; // Grape
  if (normalized.includes("ec4899")) return "4"; // Flamingo
  if (normalized.includes("78716c")) return "8"; // Graphite
  return undefined;
}

function formatStatusPrefix(status?: string | null): string {
  switch (status) {
    case "POSTPONED":
      return "[ADIADO] ";
    case "COMPLETED":
      return "[CONCLUÍDO] ";
    case "CANCELLED":
      return "[CANCELADO] ";
    case "PENDING":
      return "[PENDENTE] ";
    default:
      return "";
  }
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

function subtractOneCalendarDay(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function buildDateRangeFields(
  startDate: Date,
  endDate?: Date | null,
  startTime?: string | null,
  endTime?: string | null,
): {
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
} {
  const startKey = toCalendarDateKey(startDate);
  const rawEndKey = endDate ? toCalendarDateKey(endDate) : startKey;
  const endKey = rawEndKey >= startKey ? rawEndKey : startKey;
  const startT = normalizeTime(startTime);
  const endT = normalizeTime(endTime);

  if (startT) {
    let resolvedEndKey = endKey;
    let resolvedEndTime = endT || addOneHour(startT);
    if (resolvedEndKey === startKey && endT && endT <= startT) {
      resolvedEndKey = addOneCalendarDay(startKey);
      resolvedEndTime = endT;
    }
    return {
      start: {
        dateTime: `${startKey}T${startT}:00-03:00`,
        timeZone: TIMEZONE,
      },
      end: {
        dateTime: `${resolvedEndKey}T${resolvedEndTime}:00-03:00`,
        timeZone: TIMEZONE,
      },
    };
  }

  return {
    start: { date: startKey },
    end: { date: addOneCalendarDay(endKey) },
  };
}

function parseGoogleDateFields(event: GoogleEventResponse): {
  date: Date;
  endDate: Date | null;
  startTime: string | null;
  endTime: string | null;
} | null {
  if (event.start?.date) {
    const startKey = event.start.date;
    const startDate = new Date(`${startKey}T00:00:00.000Z`);
    let endDate: Date | null = null;
    if (event.end?.date) {
      const inclusiveEndKey = subtractOneCalendarDay(event.end.date);
      if (inclusiveEndKey > startKey) {
        endDate = new Date(`${inclusiveEndKey}T00:00:00.000Z`);
      }
    }
    return { date: startDate, endDate, startTime: null, endTime: null };
  }

  if (event.start?.dateTime) {
    const startObj = new Date(event.start.dateTime);
    if (Number.isNaN(startObj.getTime())) return null;

    const toLocalParts = (dt: Date) => {
      const fmt = new Intl.DateTimeFormat("sv-SE", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const str = fmt.format(dt); // "YYYY-MM-DD HH:mm"
      const [dPart, tPart] = str.split(" ");
      return { dateKey: dPart, time: tPart === "24:00" ? "00:00" : tPart };
    };

    const startParts = toLocalParts(startObj);
    const startDate = new Date(`${startParts.dateKey}T00:00:00.000Z`);

    let endDate: Date | null = null;
    let endTime: string | null = null;
    if (event.end?.dateTime) {
      const endObj = new Date(event.end.dateTime);
      if (!Number.isNaN(endObj.getTime())) {
        const endParts = toLocalParts(endObj);
        endTime = endParts.time;
        if (endParts.dateKey > startParts.dateKey) {
          endDate = new Date(`${endParts.dateKey}T00:00:00.000Z`);
        }
      }
    }

    return {
      date: startDate,
      endDate,
      startTime: startParts.time,
      endTime,
    };
  }

  return null;
}

function stripStatusPrefix(summary: string): string {
  return summary
    .replace(/^\[(ADIADO|CONCLUÍDO|CANCELADO|PENDENTE)\]\s*/i, "")
    .trim();
}

export async function getActiveAdminGoogleIntegration(options?: {
  requireAutoSync?: boolean;
}): Promise<GoogleCalendarIntegration | null> {
  const integration = await prisma.googleCalendarIntegration.findFirst({
    orderBy: { updatedAt: "desc" },
  });
  if (!integration) return null;
  if (options?.requireAutoSync && !integration.autoSync) return null;
  return integration;
}

export async function getValidAccessToken(
  integration: GoogleCalendarIntegration,
): Promise<string> {
  const expiresMs = integration.tokenExpiresAt
    ? new Date(integration.tokenExpiresAt).getTime()
    : 0;
  const isStillValid = expiresMs > Date.now() + 2 * 60 * 1000;

  if (isStillValid) {
    return decryptSecret(integration.accessTokenEnc);
  }

  const refreshToken = decryptSecret(integration.refreshTokenEnc);
  if (!refreshToken) {
    throw new Error(
      "Refresh token ausente. Reconecte sua conta Google Agenda.",
    );
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    await prisma.googleCalendarIntegration.update({
      where: { id: integration.id },
      data: {
        lastSyncStatus: "ERROR",
        lastSyncError: `Falha ao renovar token Google: ${errText.slice(0, 300)}`,
      },
    });
    throw new Error(
      "Não foi possível renovar o acesso ao Google Agenda. Reconecte a conta.",
    );
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in?: number;
  };
  const expiresAt = new Date(Date.now() + (data.expires_in ?? 3600) * 1000);

  await prisma.googleCalendarIntegration.update({
    where: { id: integration.id },
    data: {
      accessTokenEnc: encryptSecret(data.access_token),
      tokenExpiresAt: expiresAt,
    },
  });

  return data.access_token;
}

export async function listGoogleCalendars(
  integration: GoogleCalendarIntegration,
): Promise<GoogleCalendarListItem[]> {
  const token = await getValidAccessToken(integration);
  const res = await fetch(`${GOOGLE_CALENDAR_API}/users/me/calendarList`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao listar agendas do Google: ${errText}`);
  }

  const data = (await res.json()) as { items?: GoogleCalendarListItem[] };
  return (data.items || []).filter(
    (item) => item.accessRole === "owner" || item.accessRole === "writer",
  );
}

async function upsertGoogleEvent(
  integration: GoogleCalendarIntegration,
  entityType: SyncEntityType,
  entityId: string,
  payload: GoogleEventPayload,
): Promise<"created" | "updated"> {
  const token = await getValidAccessToken(integration);
  const calendarId = integration.calendarId || "primary";
  const encodedCal = encodeURIComponent(calendarId);

  const existingLink = await prisma.googleCalendarEventLink.findUnique({
    where: {
      integrationId_entityType_entityId: {
        integrationId: integration.id,
        entityType,
        entityId,
      },
    },
  });

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  if (existingLink && existingLink.googleCalendarId === calendarId) {
    const patchRes = await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events/${encodeURIComponent(existingLink.googleEventId)}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      },
    );

    if (patchRes.ok) {
      const updated = (await patchRes.json()) as GoogleEventResponse;
      await prisma.googleCalendarEventLink.update({
        where: { id: existingLink.id },
        data: {
          googleHtmlLink: updated.htmlLink || existingLink.googleHtmlLink,
          etag: updated.etag || existingLink.etag,
          syncStatus: "SYNCED",
          lastError: null,
          lastSyncedAt: new Date(),
        },
      });
      return "updated";
    }

    if (patchRes.status !== 404 && patchRes.status !== 410) {
      const errText = await patchRes.text();
      await prisma.googleCalendarEventLink.update({
        where: { id: existingLink.id },
        data: {
          syncStatus: "ERROR",
          lastError: errText.slice(0, 500),
          lastSyncedAt: new Date(),
        },
      });
      throw new Error(`Erro ao atualizar evento no Google: ${errText}`);
    }
  }

  // Create new Google event
  const createRes = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
  );

  if (!createRes.ok) {
    const errText = await createRes.text();
    await prisma.googleCalendarEventLink.upsert({
      where: {
        integrationId_entityType_entityId: {
          integrationId: integration.id,
          entityType,
          entityId,
        },
      },
      create: {
        integrationId: integration.id,
        entityType,
        entityId,
        googleEventId: existingLink?.googleEventId || `pending-${entityId}`,
        googleCalendarId: calendarId,
        syncStatus: "ERROR",
        lastError: errText.slice(0, 500),
      },
      update: {
        syncStatus: "ERROR",
        lastError: errText.slice(0, 500),
        lastSyncedAt: new Date(),
      },
    });
    throw new Error(`Erro ao criar evento no Google: ${errText}`);
  }

  const created = (await createRes.json()) as GoogleEventResponse;
  await prisma.googleCalendarEventLink.upsert({
    where: {
      integrationId_entityType_entityId: {
        integrationId: integration.id,
        entityType,
        entityId,
      },
    },
    create: {
      integrationId: integration.id,
      entityType,
      entityId,
      googleEventId: created.id,
      googleCalendarId: calendarId,
      googleHtmlLink: created.htmlLink || null,
      etag: created.etag || null,
      syncStatus: "SYNCED",
      lastError: null,
      lastSyncedAt: new Date(),
    },
    update: {
      googleEventId: created.id,
      googleCalendarId: calendarId,
      googleHtmlLink: created.htmlLink || null,
      etag: created.etag || null,
      syncStatus: "SYNCED",
      lastError: null,
      lastSyncedAt: new Date(),
    },
  });

  return "created";
}

async function deleteGoogleEventByLink(
  integration: GoogleCalendarIntegration,
  entityType: SyncEntityType,
  entityId: string,
): Promise<void> {
  const existingLink = await prisma.googleCalendarEventLink.findUnique({
    where: {
      integrationId_entityType_entityId: {
        integrationId: integration.id,
        entityType,
        entityId,
      },
    },
  });
  if (!existingLink) return;

  try {
    const token = await getValidAccessToken(integration);
    await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(existingLink.googleCalendarId)}/events/${encodeURIComponent(existingLink.googleEventId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
  } catch (err) {
    console.error("[GoogleCalendar] Falha ao remover evento no Google:", err);
  }

  await prisma.googleCalendarEventLink
    .delete({ where: { id: existingLink.id } })
    .catch(() => null);
}

async function buildPlannerPayload(
  integration: GoogleCalendarIntegration,
  itemId: string,
): Promise<GoogleEventPayload | null> {
  const item = await prisma.plannerItem.findUnique({ where: { id: itemId } });
  if (!item) return null;

  const professional = item.professionalId
    ? await prisma.professional.findUnique({
        where: { id: item.professionalId },
        select: { name: true, email: true },
      })
    : null;

  const range = buildDateRangeFields(
    item.date,
    item.endDate,
    item.startTime,
    item.endTime,
  );

  const descParts = [
    item.description?.trim() || null,
    item.clientName ? `Cliente: ${item.clientName}` : null,
    item.clientPhone ? `Telefone: ${item.clientPhone}` : null,
    professional?.name ? `Assessora: ${professional.name}` : null,
    item.reminderNote ? `Lembrete: ${item.reminderNote}` : null,
    `Origem: Vita Baby Planner (${item.type})`,
  ].filter(Boolean);

  const attendees: { email: string; displayName?: string }[] = [];
  if (integration.inviteAttendees && professional?.email) {
    attendees.push({
      email: professional.email,
      displayName: professional.name,
    });
  }

  return {
    summary: `${formatStatusPrefix(item.status)}${item.title}`,
    description: descParts.join("\n"),
    ...range,
    colorId: mapHexToGoogleColorId(item.color),
    status: item.status === "CANCELLED" ? "cancelled" : "confirmed",
    reminders:
      item.reminderMinutes !== null && item.reminderMinutes !== undefined
        ? {
            useDefault: false,
            overrides: [
              { method: "popup", minutes: Math.max(0, item.reminderMinutes) },
            ],
          }
        : undefined,
    attendees: attendees.length > 0 ? attendees : undefined,
    extendedProperties: {
      private: {
        vitababyEntityType: "PLANNER_ITEM",
        vitababyEntityId: item.id,
        vitababyStatus: item.status,
      },
    },
  };
}

async function buildBookingPayload(
  integration: GoogleCalendarIntegration,
  bookingId: string,
): Promise<GoogleEventPayload | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      client: true,
      professional: true,
      packages: { include: { service: true } },
      scheduleSlot: true,
    },
  });
  if (!booking || !booking.scheduleSlot) return null;

  const packageNames =
    booking.packages.map((p) => p.name).join(" + ") || "Atendimento";
  const range = buildDateRangeFields(
    booking.scheduleSlot.date,
    null,
    booking.scheduleSlot.startTime,
    booking.scheduleSlot.endTime,
  );

  const address = [
    booking.client.street,
    booking.client.number,
    booking.client.neighborhood,
    booking.client.city,
    booking.client.state,
  ]
    .filter(Boolean)
    .join(", ");

  const descParts = [
    `Cliente: ${booking.client.name}`,
    booking.client.phone ? `Telefone: ${booking.client.phone}` : null,
    `Serviço: ${packageNames}`,
    `Assessora: ${booking.professional.name}`,
    `Status: ${booking.status}`,
    booking.additionalInfo ? `Obs: ${booking.additionalInfo}` : null,
    "Origem: Vita Baby Atendimentos",
  ].filter(Boolean);

  const attendees: { email: string; displayName?: string }[] = [];
  if (integration.inviteAttendees) {
    if (
      booking.client.email &&
      !booking.client.email.endsWith("@legacy.vitababy.com.br")
    ) {
      attendees.push({
        email: booking.client.email,
        displayName: booking.client.name,
      });
    }
    if (booking.professional.email) {
      attendees.push({
        email: booking.professional.email,
        displayName: booking.professional.name,
      });
    }
  }

  return {
    summary: `${formatStatusPrefix(booking.status)}${booking.client.name} — ${packageNames}`,
    description: descParts.join("\n"),
    location: address || booking.client.address || undefined,
    ...range,
    colorId: mapHexToGoogleColorId(booking.professional.color),
    status: booking.status === "CANCELLED" ? "cancelled" : "confirmed",
    reminders: {
      useDefault: false,
      overrides: [
        { method: "popup", minutes: 1440 },
        { method: "popup", minutes: 60 },
      ],
    },
    attendees: attendees.length > 0 ? attendees : undefined,
    extendedProperties: {
      private: {
        vitababyEntityType: "BOOKING",
        vitababyEntityId: booking.id,
        vitababyStatus: booking.status,
      },
    },
  };
}

async function buildShiftPayload(
  integration: GoogleCalendarIntegration,
  shiftId: string,
): Promise<GoogleEventPayload | null> {
  const shift = await prisma.clientScheduleShift.findUnique({
    where: { id: shiftId },
    include: {
      schedule: { include: { client: true } },
      professional: true,
    },
  });
  if (!shift) return null;

  const client = shift.schedule.client;
  const range = buildDateRangeFields(
    shift.date,
    null,
    shift.startTime,
    shift.endTime,
  );

  const address = [
    client.street,
    client.number,
    client.neighborhood,
    client.city,
    client.state,
  ]
    .filter(Boolean)
    .join(", ");

  const descParts = [
    `Escala: ${shift.schedule.title || shift.schedule.month}`,
    `Cliente: ${client.name}`,
    client.phone ? `Telefone: ${client.phone}` : null,
    `Assessora: ${shift.professional.name}`,
    `Status: ${shift.status}`,
    "Origem: Vita Baby Escalas",
  ].filter(Boolean);

  const attendees: { email: string; displayName?: string }[] = [];
  if (integration.inviteAttendees) {
    if (client.email && !client.email.endsWith("@legacy.vitababy.com.br")) {
      attendees.push({ email: client.email, displayName: client.name });
    }
    if (shift.professional.email) {
      attendees.push({
        email: shift.professional.email,
        displayName: shift.professional.name,
      });
    }
  }

  return {
    summary: `${formatStatusPrefix(shift.status)}${client.name} — Plantão (${shift.professional.name})`,
    description: descParts.join("\n"),
    location: address || client.address || undefined,
    ...range,
    colorId: mapHexToGoogleColorId(shift.professional.color),
    status: shift.status === "CANCELLED" ? "cancelled" : "confirmed",
    reminders: {
      useDefault: false,
      overrides: [
        { method: "popup", minutes: 1440 },
        { method: "popup", minutes: 60 },
      ],
    },
    attendees: attendees.length > 0 ? attendees : undefined,
    extendedProperties: {
      private: {
        vitababyEntityType: "ESCALA_SHIFT",
        vitababyEntityId: shift.id,
        vitababyStatus: shift.status,
      },
    },
  };
}

export async function syncEntityToGoogle(
  entityType: SyncEntityType,
  entityId: string,
  options?: { force?: boolean },
): Promise<"created" | "updated" | "skipped"> {
  if (!isGoogleCalendarConfigured()) return "skipped";
  const integration = await getActiveAdminGoogleIntegration({
    requireAutoSync: !options?.force,
  });
  if (!integration) return "skipped";

  let payload: GoogleEventPayload | null = null;
  if (entityType === "PLANNER_ITEM") {
    payload = await buildPlannerPayload(integration, entityId);
  } else if (entityType === "BOOKING") {
    payload = await buildBookingPayload(integration, entityId);
  } else if (entityType === "ESCALA_SHIFT") {
    payload = await buildShiftPayload(integration, entityId);
  }

  if (!payload) return "skipped";
  return upsertGoogleEvent(integration, entityType, entityId, payload);
}

export async function safeSyncEntityToGoogle(
  entityType: SyncEntityType,
  entityId: string,
  options?: { force?: boolean },
): Promise<void> {
  try {
    await syncEntityToGoogle(entityType, entityId, options);
  } catch (err) {
    console.error(
      `[GoogleCalendar] Falha ao sincronizar ${entityType}:${entityId}:`,
      err,
    );
  }
}

export async function safeDeleteEntityFromGoogle(
  entityType: SyncEntityType,
  entityId: string,
): Promise<void> {
  try {
    if (!isGoogleCalendarConfigured()) return;
    const integration = await getActiveAdminGoogleIntegration();
    if (!integration) return;
    await deleteGoogleEventByLink(integration, entityType, entityId);
  } catch (err) {
    console.error(
      `[GoogleCalendar] Falha ao deletar ${entityType}:${entityId}:`,
      err,
    );
  }
}

export async function syncScheduleShiftsToGoogle(
  scheduleId: string,
  options?: { force?: boolean },
): Promise<{ created: number; updated: number; errors: number }> {
  const result = { created: 0, updated: 0, errors: 0 };
  if (!isGoogleCalendarConfigured()) return result;

  const integration = await getActiveAdminGoogleIntegration({
    requireAutoSync: !options?.force,
  });
  if (!integration) return result;

  const shifts = await prisma.clientScheduleShift.findMany({
    where: { scheduleId },
    select: { id: true },
  });

  for (const shift of shifts) {
    try {
      const outcome = await syncEntityToGoogle("ESCALA_SHIFT", shift.id, {
        force: options?.force,
      });
      if (outcome === "created") result.created++;
      if (outcome === "updated") result.updated++;
    } catch (err) {
      result.errors++;
      console.error("[GoogleCalendar] Falha ao sincronizar plantão:", err);
    }
  }

  return result;
}

export async function pullChangesFromGoogle(integrationId: string): Promise<{
  pulled: number;
  importedFromGoogle: number;
  errors: number;
  errorMessages: string[];
}> {
  const integration = await prisma.googleCalendarIntegration.findUnique({
    where: { id: integrationId },
  });
  if (!integration) {
    throw new Error("Integração Google Agenda não encontrada.");
  }

  const token = await getValidAccessToken(integration);
  const calendarId = integration.calendarId || "primary";
  const encodedCal = encodeURIComponent(calendarId);

  const summary = {
    pulled: 0,
    importedFromGoogle: 0,
    errors: 0,
    errorMessages: [] as string[],
  };

  let nextSyncToken: string | undefined;
  let useSyncToken = Boolean(integration.syncToken);
  const allItems: GoogleEventResponse[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    let pageToken: string | undefined;
    allItems.length = 0;
    let resetRequired = false;

    do {
      const params = new URLSearchParams({
        singleEvents: "true",
        maxResults: "250",
        showDeleted: "true",
      });

      if (useSyncToken && integration.syncToken) {
        params.set("syncToken", integration.syncToken);
      } else {
        const timeMin = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const timeMax = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
        params.set("timeMin", timeMin.toISOString());
        params.set("timeMax", timeMax.toISOString());
      }

      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const res = await fetch(
        `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (res.status === 410 && useSyncToken) {
        // syncToken expired — fallback to full window sync
        useSyncToken = false;
        resetRequired = true;
        break;
      }

      if (!res.ok) {
        const errText = await res.text();
        await prisma.googleCalendarIntegration.update({
          where: { id: integration.id },
          data: {
            lastSyncStatus: "ERROR",
            lastSyncError: errText.slice(0, 500),
          },
        });
        throw new Error(`Erro ao ler eventos do Google Agenda: ${errText}`);
      }

      const data = (await res.json()) as {
        items?: GoogleEventResponse[];
        nextPageToken?: string;
        nextSyncToken?: string;
      };

      if (data.items) allItems.push(...data.items);
      pageToken = data.nextPageToken;
      if (data.nextSyncToken) {
        nextSyncToken = data.nextSyncToken;
      }
    } while (pageToken);

    if (!resetRequired) break;
  }

  for (const gEvent of allItems) {
    if (!gEvent.id) continue;
    summary.pulled++;

    try {
      const link = await prisma.googleCalendarEventLink.findFirst({
        where: {
          integrationId: integration.id,
          googleEventId: gEvent.id,
        },
      });

      const privateProps = gEvent.extendedProperties?.private;
      const entityType =
        (link?.entityType as SyncEntityType | undefined) ||
        (privateProps?.vitababyEntityType as SyncEntityType | undefined);
      const entityId = link?.entityId || privateProps?.vitababyEntityId;

      if (entityType && entityId) {
        if (gEvent.status === "cancelled") {
          if (entityType === "PLANNER_ITEM") {
            await prisma.plannerItem
              .update({
                where: { id: entityId },
                data: { status: "CANCELLED", isCompleted: false },
              })
              .catch(() => null);
          } else if (entityType === "BOOKING") {
            await prisma.booking
              .update({
                where: { id: entityId },
                data: { status: "CANCELLED" },
              })
              .catch(() => null);
          } else if (entityType === "ESCALA_SHIFT") {
            await prisma.clientScheduleShift
              .update({
                where: { id: entityId },
                data: { status: "CANCELLED" },
              })
              .catch(() => null);
          }
          if (link) {
            await prisma.googleCalendarEventLink.update({
              where: { id: link.id },
              data: { syncStatus: "DELETED", lastSyncedAt: new Date() },
            });
          }
          continue;
        }

        const parsedDates = parseGoogleDateFields(gEvent);
        if (parsedDates) {
          if (entityType === "PLANNER_ITEM") {
            const cleanTitle = gEvent.summary
              ? stripStatusPrefix(gEvent.summary)
              : undefined;
            await prisma.plannerItem
              .update({
                where: { id: entityId },
                data: {
                  ...(cleanTitle ? { title: cleanTitle } : {}),
                  date: parsedDates.date,
                  endDate: parsedDates.endDate,
                  startTime: parsedDates.startTime,
                  endTime: parsedDates.endTime,
                },
              })
              .catch(() => null);
          } else if (entityType === "BOOKING") {
            const booking = await prisma.booking.findUnique({
              where: { id: entityId },
              select: { scheduleSlotId: true },
            });
            if (booking?.scheduleSlotId) {
              await prisma.scheduleSlot
                .update({
                  where: { id: booking.scheduleSlotId },
                  data: {
                    date: parsedDates.date,
                    startTime: parsedDates.startTime,
                    endTime: parsedDates.endTime,
                  },
                })
                .catch(() => null);
            }
          } else if (entityType === "ESCALA_SHIFT") {
            await prisma.clientScheduleShift
              .update({
                where: { id: entityId },
                data: {
                  date: parsedDates.date,
                  startTime: parsedDates.startTime,
                  endTime: parsedDates.endTime,
                },
              })
              .catch(() => null);
          }
        }

        if (link) {
          await prisma.googleCalendarEventLink.update({
            where: { id: link.id },
            data: {
              etag: gEvent.etag || link.etag,
              googleHtmlLink: gEvent.htmlLink || link.googleHtmlLink,
              syncStatus: "SYNCED",
              lastSyncedAt: new Date(),
            },
          });
        }
        continue;
      }

      // Unlinked external Google Calendar event -> optionally import into Planner
      if (
        integration.importExternalEvents &&
        gEvent.status !== "cancelled" &&
        gEvent.summary
      ) {
        const parsedDates = parseGoogleDateFields(gEvent);
        if (!parsedDates) continue;

        const createdPlanner = await prisma.plannerItem.create({
          data: {
            title: gEvent.summary.trim(),
            description: gEvent.description?.trim() || null,
            type: "EVENT",
            status: "CONFIRMED",
            date: parsedDates.date,
            endDate: parsedDates.endDate,
            startTime: parsedDates.startTime,
            endTime: parsedDates.endTime,
            color: "#0284c7",
          },
        });

        await prisma.googleCalendarEventLink.create({
          data: {
            integrationId: integration.id,
            entityType: "PLANNER_ITEM",
            entityId: createdPlanner.id,
            googleEventId: gEvent.id,
            googleCalendarId: calendarId,
            googleHtmlLink: gEvent.htmlLink || null,
            etag: gEvent.etag || null,
            syncStatus: "SYNCED",
            lastSyncedAt: new Date(),
          },
        });
        summary.importedFromGoogle++;
      }
    } catch (err) {
      summary.errors++;
      summary.errorMessages.push(
        err instanceof Error ? err.message : "Erro ao processar evento Google",
      );
    }
  }

  await prisma.googleCalendarIntegration.update({
    where: { id: integration.id },
    data: {
      syncToken: nextSyncToken || integration.syncToken,
      lastSyncedAt: new Date(),
      lastSyncStatus: summary.errors > 0 ? "ERROR" : "OK",
      lastSyncError:
        summary.errors > 0
          ? summary.errorMessages.join(" | ").slice(0, 500)
          : null,
    },
  });

  revalidatePath("/admin/agenda");
  revalidatePath("/admin/escalas");
  revalidatePath("/admin/agendamentos");

  return summary;
}

export async function runFullBidirectionalSync(
  integrationId: string,
): Promise<BidirectionalSyncSummary> {
  const pullResult = await pullChangesFromGoogle(integrationId);

  const integration = await prisma.googleCalendarIntegration.findUnique({
    where: { id: integrationId },
    include: { links: true },
  });
  if (!integration) {
    throw new Error("Integração não encontrada.");
  }

  const syncedMap = new Map(
    integration.links.map((l) => [`${l.entityType}:${l.entityId}`, l]),
  );

  const minDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const maxDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

  const [plannerItems, bookings, shifts] = await Promise.all([
    prisma.plannerItem.findMany({
      where: {
        date: { gte: minDate, lte: maxDate },
        status: { not: "CANCELLED" },
      },
      select: { id: true },
    }),
    prisma.booking.findMany({
      where: {
        status: { not: "CANCELLED" },
        scheduleSlot: { date: { gte: minDate, lte: maxDate } },
      },
      select: { id: true },
    }),
    prisma.clientScheduleShift.findMany({
      where: {
        date: { gte: minDate, lte: maxDate },
        status: { not: "CANCELLED" },
      },
      select: { id: true },
    }),
  ]);

  let createdInGoogle = 0;
  let updatedInGoogle = 0;
  let errors = pullResult.errors;
  const errorMessages = [...pullResult.errorMessages];

  const queue: { type: SyncEntityType; id: string }[] = [
    ...plannerItems.map((p) => ({ type: "PLANNER_ITEM" as const, id: p.id })),
    ...bookings.map((b) => ({ type: "BOOKING" as const, id: b.id })),
    ...shifts.map((s) => ({ type: "ESCALA_SHIFT" as const, id: s.id })),
  ];

  for (const item of queue) {
    const existing = syncedMap.get(`${item.type}:${item.id}`);
    // Push unsynced or error items, or items already linked (to refresh updates)
    if (existing && existing.syncStatus === "DELETED") continue;
    try {
      const outcome = await syncEntityToGoogle(item.type, item.id, {
        force: true,
      });
      if (outcome === "created") createdInGoogle++;
      if (outcome === "updated") updatedInGoogle++;
    } catch (err) {
      errors++;
      errorMessages.push(
        err instanceof Error ? err.message : `Falha em ${item.type}`,
      );
    }
  }

  await prisma.googleCalendarIntegration.update({
    where: { id: integrationId },
    data: {
      lastSyncedAt: new Date(),
      lastSyncStatus: errors > 0 ? "ERROR" : "OK",
      lastSyncError:
        errors > 0 ? errorMessages.slice(0, 3).join(" | ").slice(0, 500) : null,
    },
  });

  revalidatePath("/admin/agenda");
  revalidatePath("/admin/escalas");
  revalidatePath("/admin/agendamentos");

  return {
    pulled: pullResult.pulled,
    importedFromGoogle: pullResult.importedFromGoogle,
    createdInGoogle,
    updatedInGoogle,
    errors,
    errorMessages,
  };
}

export async function registerGoogleWebhook(
  integration: GoogleCalendarIntegration,
): Promise<boolean> {
  const baseUrl = getAppBaseUrl();
  if (!baseUrl.startsWith("https://")) {
    // Google webhooks require a public HTTPS endpoint
    return false;
  }

  try {
    const token = await getValidAccessToken(integration);
    const channelId = `vitababy-${generateRandomToken(12)}`;
    const webhookToken = generateRandomToken(20);
    const calendarId = integration.calendarId || "primary";

    const res = await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/watch`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: channelId,
          type: "web_hook",
          address: `${baseUrl}/api/integrations/google-calendar/webhook`,
          token: webhookToken,
        }),
      },
    );

    if (!res.ok) return false;
    const data = (await res.json()) as {
      resourceId?: string;
      expiration?: string;
    };

    await prisma.googleCalendarIntegration.update({
      where: { id: integration.id },
      data: {
        webhookChannelId: channelId,
        webhookResourceId: data.resourceId || null,
        webhookToken,
        webhookExpiration: data.expiration
          ? new Date(Number(data.expiration))
          : null,
      },
    });
    return true;
  } catch (err) {
    console.error("[GoogleCalendar] Webhook não registrado:", err);
    return false;
  }
}

export async function stopGoogleWebhook(
  integration: GoogleCalendarIntegration,
): Promise<void> {
  if (!integration.webhookChannelId || !integration.webhookResourceId) return;
  try {
    const token = await getValidAccessToken(integration);
    await fetch(`${GOOGLE_CALENDAR_API}/channels/stop`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: integration.webhookChannelId,
        resourceId: integration.webhookResourceId,
      }),
    });
  } catch {
    // Best effort cleanup
  }
}

export async function getAllCalendarExportEvents(): Promise<
  CalendarExportEvent[]
> {
  const [plannerItems, bookings, shifts] = await Promise.all([
    prisma.plannerItem.findMany({
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    prisma.booking.findMany({
      include: {
        client: true,
        professional: true,
        packages: true,
        scheduleSlot: true,
      },
    }),
    prisma.clientScheduleShift.findMany({
      include: {
        schedule: { include: { client: true } },
        professional: true,
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
  ]);

  return [
    ...plannerItems.map((pi) => ({
      id: `planner-${pi.id}`,
      title: pi.title,
      description: [
        pi.description,
        pi.clientName ? `Cliente: ${pi.clientName}` : null,
        pi.reminderNote ? `Lembrete: ${pi.reminderNote}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      startDate: pi.date,
      endDate: pi.endDate,
      startTime: pi.startTime,
      endTime: pi.endTime,
      status: pi.status,
      reminderMinutes: pi.reminderMinutes,
    })),
    ...bookings.map((b) => ({
      id: `booking-${b.id}`,
      title: `${b.client.name} — ${b.packages.map((p) => p.name).join(" + ") || "Atendimento"}`,
      description: [
        `Assessora: ${b.professional.name}`,
        b.client.phone ? `Telefone: ${b.client.phone}` : null,
        b.additionalInfo ? `Obs: ${b.additionalInfo}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      location:
        [b.client.street, b.client.number, b.client.neighborhood, b.client.city]
          .filter(Boolean)
          .join(", ") || b.client.address,
      startDate: b.scheduleSlot.date,
      startTime: b.scheduleSlot.startTime,
      endTime: b.scheduleSlot.endTime,
      status: b.status,
      reminderMinutes: 60,
    })),
    ...shifts.map((s) => ({
      id: `shift-${s.id}`,
      title: `${s.schedule.client.name} — Plantão (${s.professional.name})`,
      description: `Escala: ${s.schedule.title || s.schedule.month}`,
      location:
        [
          s.schedule.client.street,
          s.schedule.client.number,
          s.schedule.client.neighborhood,
          s.schedule.client.city,
        ]
          .filter(Boolean)
          .join(", ") || s.schedule.client.address,
      startDate: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      status: s.status,
      reminderMinutes: 60,
    })),
  ];
}
