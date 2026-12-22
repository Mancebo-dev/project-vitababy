"use client";

import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Unlink,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  buildIcsDocument,
  type CalendarExportEvent,
  downloadIcsFile,
} from "@/utils/calendar-links";

export interface GoogleCalendarIntegrationDTO {
  id: string;
  googleEmail: string;
  calendarId: string;
  calendarName: string | null;
  autoSync: boolean;
  inviteAttendees: boolean;
  importExternalEvents: boolean;
  icsFeedToken: string;
  lastSyncedAt: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  webhookActive: boolean;
}

interface GoogleCalendarOption {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
}

export function GoogleCalendarPanel({
  isConfigured,
  initialIntegration,
  callbackUri,
  exportEvents,
  oauthNotice,
}: {
  isConfigured: boolean;
  initialIntegration: GoogleCalendarIntegrationDTO | null;
  callbackUri: string;
  exportEvents: CalendarExportEvent[];
  oauthNotice?: string | null;
}) {
  const router = useRouter();
  const [integration, setIntegration] =
    useState<GoogleCalendarIntegrationDTO | null>(initialIntegration);
  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [loadingCalendars, setLoadingCalendars] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(() => {
    if (!oauthNotice) return null;
    switch (oauthNotice) {
      case "connected":
        return {
          type: "success",
          text: "Conta Google Agenda conectada com sucesso! Clique em Sincronizar Agora para enviar e importar eventos.",
        };
      case "not_configured":
        return {
          type: "error",
          text: "Credenciais GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET não configuradas no ambiente.",
        };
      case "denied":
        return {
          type: "error",
          text: "Autorização cancelada ou negada no Google.",
        };
      case "invalid_state":
        return {
          type: "error",
          text: "Sessão de autenticação expirada ou inválida. Tente conectar novamente.",
        };
      case "no_refresh_token":
        return {
          type: "error",
          text: "O Google não retornou o token de renovação. Remova o acesso anterior na sua conta Google e reconecte.",
        };
      default:
        return {
          type: "error",
          text: "Não foi possível concluir a conexão com o Google Agenda.",
        };
    }
  });
  const [copiedFeed, setCopiedFeed] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const feedUrl =
    integration && typeof window !== "undefined"
      ? `${window.location.origin}/api/calendar/feed/${integration.icsFeedToken}`
      : integration
        ? `${callbackUri.replace(/\/api\/integrations\/google-calendar\/callback$/, "")}/api/calendar/feed/${integration.icsFeedToken}`
        : "";

  useEffect(() => {
    if (!integration) return;
    let active = true;
    setLoadingCalendars(true);
    fetch("/api/integrations/google-calendar/calendars")
      .then((res) => (res.ok ? res.json() : { calendars: [] }))
      .then((data: { calendars?: GoogleCalendarOption[] }) => {
        if (active && Array.isArray(data.calendars)) {
          setCalendars(data.calendars);
        }
      })
      .catch(() => {
        // Silent fallback
      })
      .finally(() => {
        if (active) setLoadingCalendars(false);
      });
    return () => {
      active = false;
    };
  }, [integration]);

  const handleUpdateSettings = async (
    patch: Partial<{
      calendarId: string;
      calendarName: string;
      autoSync: boolean;
      inviteAttendees: boolean;
      importExternalEvents: boolean;
      regenerateFeedToken: boolean;
    }>,
  ) => {
    if (!integration) return;
    setSavingSettings(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/integrations/google-calendar/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao salvar preferências.");
      }
      setIntegration((prev) =>
        prev
          ? {
              ...prev,
              ...data.integration,
              lastSyncedAt: data.integration.lastSyncedAt || prev.lastSyncedAt,
            }
          : prev,
      );
      setFeedback({
        type: "success",
        text: "Configurações do Google Agenda atualizadas.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Falha ao atualizar ajustes.",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/integrations/google-calendar/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Falha na sincronização.");
      }
      const s = data.summary as {
        pulled: number;
        importedFromGoogle: number;
        createdInGoogle: number;
        updatedInGoogle: number;
        errors: number;
      };
      setIntegration((prev) =>
        prev
          ? {
              ...prev,
              lastSyncedAt: new Date().toISOString(),
              lastSyncStatus: s.errors > 0 ? "ERROR" : "OK",
              lastSyncError:
                s.errors > 0
                  ? `${s.errors} item(ns) com erro durante sincronização.`
                  : null,
            }
          : prev,
      );
      setFeedback({
        type: s.errors > 0 ? "error" : "success",
        text: `Sincronização concluída! Google → Vita Baby: ${s.pulled} verificados (${s.importedFromGoogle} importados) • Vita Baby → Google: ${s.createdInGoogle} criados, ${s.updatedInGoogle} atualizados${s.errors > 0 ? ` • ${s.errors} erro(s)` : ""}.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Erro ao sincronizar agenda.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (
      !confirm(
        "Deseja desconectar a conta Google Agenda? Os eventos já criados no Google permanecerão lá, mas deixarão de sincronizar.",
      )
    ) {
      return;
    }
    setDisconnecting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/integrations/google-calendar/disconnect", {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error("Erro ao desconectar conta Google.");
      }
      setIntegration(null);
      setCalendars([]);
      setFeedback({
        type: "success",
        text: "Conta Google Agenda desconectada.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao desconectar conta.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCopy = async (text: string, type: "feed" | "callback") => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "feed") {
        setCopiedFeed(true);
        setTimeout(() => setCopiedFeed(false), 2500);
      } else {
        setCopiedCallback(true);
        setTimeout(() => setCopiedCallback(false), 2500);
      }
    } catch {
      alert("Não foi possível copiar. Copie manualmente o endereço exibido.");
    }
  };

  const handleDownloadFullIcs = () => {
    const ics = buildIcsDocument(exportEvents, "Vita Baby — Agenda & Escalas");
    downloadIcsFile("vitababy-agenda-completa.ics", ics);
    setFeedback({
      type: "success",
      text: `Arquivo .ics gerado com ${exportEvents.length} compromisso(s).`,
    });
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-sm flex items-start gap-2.5 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Google Calendar OAuth Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 font-heading">
                  Google Agenda (Sincronização Bidirecional)
                </h2>
                {integration ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Conectado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                    Desconectado
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-1">
                Sincronize eventos do Planner, atendimentos e plantões de
                escalas diretamente com a conta Google da administração — com
                edições, confirmações e lembretes nos dois sentidos.
              </p>
            </div>
          </div>

          {integration ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="bg-[#ae4d30] hover:bg-[#ae4d30]/90 text-white gap-1.5"
              >
                {syncing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                {syncing ? "Sincronizando..." : "Sincronizar Agora"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 gap-1.5"
              >
                <Unlink className="w-4 h-4" />
                Desconectar
              </Button>
            </div>
          ) : isConfigured ? (
            <a
              href="/api/integrations/google-calendar/connect"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#ae4d30] hover:bg-[#ae4d30]/90 text-white text-sm font-semibold shadow-xs transition-colors shrink-0"
            >
              <Calendar className="w-4 h-4" />
              Conectar Google Agenda
            </a>
          ) : null}
        </div>

        {/* Setup Guide when env vars are missing */}
        {!isConfigured && !integration && (
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-3 text-xs sm:text-sm text-amber-950">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              Configuração inicial necessária no Google Cloud
            </div>
            <p className="text-amber-900/90 leading-relaxed">
              Para ativar a sincronização automática bidirecional via OAuth 2.0,
              adicione as variáveis abaixo no arquivo <code>.env</code> da
              hospedagem/local e reinicie o servidor:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-amber-900/90">
              <li>
                Acesse o Google Cloud Console, crie/selecione um projeto e ative
                a <strong>Google Calendar API</strong>.
              </li>
              <li>
                Em <strong>Credenciais → ID do cliente OAuth 2.0</strong>{" "}
                (Aplicativo da Web), cadastre esta URI de redirecionamento:
                <div className="mt-1.5 flex items-center gap-2 bg-white rounded-lg border border-amber-200 px-3 py-2">
                  <code className="text-xs text-slate-800 break-all flex-1">
                    {callbackUri}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(callbackUri, "callback")}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
                  >
                    {copiedCallback ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCallback ? "Copiado" : "Copiar"}
                  </button>
                </div>
              </li>
              <li>
                Defina <code>GOOGLE_CLIENT_ID</code> e{" "}
                <code>GOOGLE_CLIENT_SECRET</code> no <code>.env</code>.
              </li>
            </ol>
            <p className="text-xs text-amber-800">
              Enquanto isso, você já pode usar os botões rápidos{" "}
              <strong>&quot;Google Agenda&quot;</strong> e{" "}
              <strong>&quot;Baixar .ics&quot;</strong> em cada evento,
              atendimento e escala.
            </p>
          </div>
        )}

        {/* Connected account settings */}
        {integration && (
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                  Conta Conectada
                </span>
                <span className="font-semibold text-slate-900 break-all mt-0.5 block">
                  {integration.googleEmail}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                  Última Sincronização
                </span>
                <span className="font-semibold text-slate-900 mt-0.5 block">
                  {integration.lastSyncedAt
                    ? format(
                        new Date(integration.lastSyncedAt),
                        "dd/MM/yyyy 'às' HH:mm",
                        { locale: ptBR },
                      )
                    : "Ainda não sincronizado"}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                  Webhook em Tempo Real
                </span>
                <span className="font-semibold text-slate-900 mt-0.5 block">
                  {integration.webhookActive
                    ? "Ativo (recebe edições do celular)"
                    : "Manual / via Sincronizar Agora (HTTPS p/ push)"}
                </span>
              </div>
            </div>

            {integration.lastSyncError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                <strong>Último aviso:</strong> {integration.lastSyncError}
              </div>
            )}

            {/* Target Calendar Selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="gcal-target-calendar"
                className="text-xs font-bold uppercase tracking-wider text-slate-700 block"
              >
                Agenda de destino no Google
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  id="gcal-target-calendar"
                  value={integration.calendarId}
                  disabled={loadingCalendars || savingSettings}
                  onChange={(e) => {
                    const selected = calendars.find(
                      (c) => c.id === e.target.value,
                    );
                    handleUpdateSettings({
                      calendarId: e.target.value,
                      calendarName: selected?.summary || e.target.value,
                    });
                  }}
                  className="flex h-10 w-full sm:max-w-md rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#ae4d30]/30"
                >
                  {calendars.length === 0 ? (
                    <option value={integration.calendarId}>
                      {integration.calendarName || integration.calendarId}
                    </option>
                  ) : (
                    calendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.summary}
                        {c.primary ? " (Principal)" : ""}
                      </option>
                    ))
                  )}
                </select>
                {loadingCalendars && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Carregando agendas...
                  </span>
                )}
              </div>
            </div>

            {/* Behavior Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-slate-900 block">
                    Sincronização automática
                  </span>
                  <span className="text-xs text-slate-500 block">
                    Envia criações, edições e cancelamentos automaticamente ao
                    salvar no painel.
                  </span>
                </div>
                <Switch
                  checked={integration.autoSync}
                  disabled={savingSettings}
                  onCheckedChange={(checked) =>
                    handleUpdateSettings({ autoSync: checked })
                  }
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-slate-900 block">
                    Convidar por e-mail
                  </span>
                  <span className="text-xs text-slate-500 block">
                    Adiciona assessora e cliente como convidados nos eventos do
                    Google Agenda.
                  </span>
                </div>
                <Switch
                  checked={integration.inviteAttendees}
                  disabled={savingSettings}
                  onCheckedChange={(checked) =>
                    handleUpdateSettings({ inviteAttendees: checked })
                  }
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-slate-900 block">
                    Importar eventos externos
                  </span>
                  <span className="text-xs text-slate-500 block">
                    Traz para o Planner eventos criados diretamente no app
                    Google Agenda.
                  </span>
                </div>
                <Switch
                  checked={integration.importExternalEvents}
                  disabled={savingSettings}
                  onCheckedChange={(checked) =>
                    handleUpdateSettings({ importExternalEvents: checked })
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Universal ICS / Export Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-heading">
              Exportação & Assinatura Universal (.ics)
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Compatível com Google Agenda, Apple Calendar (iPhone/Mac) e
              Outlook.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadFullIcs}
            className="gap-2 w-full sm:w-auto"
          >
            <Download className="w-4 h-4 text-[#ae4d30]" />
            Baixar Agenda Completa (.ics)
          </Button>
        </div>

        {integration && feedUrl && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
              Link privado de assinatura (webcal / .ics)
            </span>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                readOnly
                value={feedUrl}
                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-mono"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopy(feedUrl, "feed")}
                  className="gap-1.5 flex-1 sm:flex-initial"
                >
                  {copiedFeed ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedFeed ? "Copiado" : "Copiar Link"}
                </Button>
                <a
                  href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feedUrl.replace(/^https?:\/\//, "webcal://"))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 h-8 rounded-md text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Assinar
                </a>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Guarde este link com cuidado: qualquer pessoa com ele pode
              visualizar os compromissos da agenda. Você pode{" "}
              <button
                type="button"
                disabled={savingSettings}
                onClick={() =>
                  handleUpdateSettings({ regenerateFeedToken: true })
                }
                className="text-[#ae4d30] hover:underline font-medium cursor-pointer"
              >
                gerar um novo link
              </button>{" "}
              a qualquer momento.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
