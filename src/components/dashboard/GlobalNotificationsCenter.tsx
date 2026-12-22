"use client";

import {
  Bell,
  BellRing,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageCircle,
  Settings2,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type {
  AdminNotificationItem,
  AdminNotificationsPayload,
  NotificationCategory,
  NotificationPreferenceDTO,
} from "@/domain/services/AdminNotificationService";
import { buildWhatsAppLink } from "@/utils/whatsapp";

type FilterCategory = "ALL" | NotificationCategory;
type PermissionState = NotificationPermission | "unsupported";

interface NotificationsContextValue {
  data: AdminNotificationsPayload | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  unreadCount: number;
  refresh: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null,
);

const NOTIFIED_STORAGE_KEY = "vitababy_browser_notified_keys_v1";

function loadNotifiedKeys(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed.slice(-200) : []);
  } catch {
    return new Set();
  }
}

function saveNotifiedKeys(keys: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      NOTIFIED_STORAGE_KEY,
      JSON.stringify(Array.from(keys).slice(-200)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function AdminNotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [data, setData] = useState<AdminNotificationsPayload | null>(null);
  const [open, setOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterCategory>("ALL");
  const [showPrefs, setShowPrefs] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [permission, setPermission] = useState<PermissionState>("default");
  const [toastItem, setToastItem] = useState<AdminNotificationItem | null>(
    null,
  );
  const notifiedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === "undefined") return;
    notifiedRef.current = loadNotifiedKeys();
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const payload = (await res.json()) as AdminNotificationsPayload;
      setData(payload);

      // Fire native browser alert + in-app toast for urgent/due unread items
      const dueUrgent = payload.items.find(
        (i) =>
          !i.isRead &&
          (i.isOverdue || i.isUrgent) &&
          !notifiedRef.current.has(i.key),
      );
      if (dueUrgent && payload.preferences.browserEnabled) {
        notifiedRef.current.add(dueUrgent.key);
        saveNotifiedKeys(notifiedRef.current);
        setToastItem(dueUrgent);
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(`Vita Baby: ${dueUrgent.title}`, {
              body: `${dueUrgent.subtitle} — ${dueUrgent.message}`,
            });
          } catch {
            // Browser may block Notification constructor
          }
        }
      }
    } catch {
      // Silent network failure during polling
    }
  }, []);

  // Single global polling loop across all /admin pages
  useEffect(() => {
    refresh();
    const intervalId = window.setInterval(refresh, 60_000);
    const handleFocus = () => refresh();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refresh]);

  // Auto-hide toast after 8s
  useEffect(() => {
    if (!toastItem) return;
    const t = window.setTimeout(() => setToastItem(null), 8000);
    return () => window.clearTimeout(t);
  }, [toastItem]);

  const sendAction = async (
    payload: Record<string, unknown>,
    keyForBusy: string,
  ) => {
    setBusyKey(keyForBusy);
    try {
      const res = await fetch("/api/admin/notifications/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Falha ao atualizar notificação.");
      await refresh();
    } catch {
      alert("Não foi possível concluir esta ação agora.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdatePrefs = async (
    patch: Partial<NotificationPreferenceDTO>,
  ) => {
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/admin/notifications/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_PREFERENCES",
          preferences: patch,
        }),
      });
      if (res.ok) await refresh();
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRequestOrTestPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      alert("Este navegador não suporta notificações do sistema.");
      return;
    }
    if (Notification.permission === "granted") {
      setPermission("granted");
      try {
        new Notification("Vita Baby — Notificações Ativas", {
          body: "Você receberá alertas de eventos, atendimentos e plantões de escalas.",
        });
      } catch {
        alert("Permissão ativa, mas o navegador bloqueou o teste visual.");
      }
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") {
      try {
        new Notification("Vita Baby — Alertas Ativados!", {
          body: "Central global de eventos, atendimentos e escalas pronta.",
        });
      } catch {
        // Ignore
      }
    }
  };

  const filteredItems = useMemo(() => {
    const items = data?.items || [];
    if (activeFilter === "ALL") return items;
    return items.filter((item) => item.category === activeFilter);
  }, [data, activeFilter]);

  const unreadCount = data?.unreadCount ?? 0;
  const counts = data?.countsByCategory ?? {
    all: 0,
    EVENT: 0,
    BOOKING: 0,
    ESCALA: 0,
  };
  const prefs = data?.preferences;

  const getCategoryMeta = (category: NotificationCategory) => {
    switch (category) {
      case "BOOKING":
        return {
          label: "Atendimento",
          icon: CalendarDays,
          badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
        };
      case "ESCALA":
        return {
          label: "Escala",
          icon: CalendarRange,
          badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
        };
      default:
        return {
          label: "Evento",
          icon: Calendar,
          badgeClass: "bg-[#ae4d30]/10 text-[#ae4d30] border-[#ae4d30]/20",
        };
    }
  };

  return (
    <NotificationsContext.Provider
      value={{ data, open, setOpen, unreadCount, refresh }}
    >
      {children}

      {/* Subtle in-app toast alert */}
      {toastItem && !open && (
        <div className="fixed bottom-4 right-4 z-[60] max-w-sm w-[calc(100%-2rem)] bg-white border border-slate-200 border-l-4 border-l-[#ae4d30] rounded-xl shadow-xl p-3.5 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4">
          <BellRing className="w-5 h-5 text-[#ae4d30] shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate">
              {toastItem.title}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {toastItem.subtitle}
            </p>
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setToastItem(null);
              }}
              className="text-[11px] font-semibold text-[#ae4d30] hover:underline mt-1 cursor-pointer"
            >
              Abrir central de notificações
            </button>
          </div>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setToastItem(null)}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Global Notifications Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-2xl max-h-[88vh] flex flex-col p-4 sm:p-6 overflow-hidden">
          <DialogHeader className="pb-3 border-b border-slate-100 shrink-0">
            <div className="flex items-start justify-between gap-2 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2 text-slate-900 font-heading text-lg sm:text-xl">
                  <BellRing className="w-5 h-5 text-[#ae4d30]" />
                  Central de Notificações
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs sm:text-sm">
                  {counts.all === 0
                    ? "Tudo em dia! Nenhum alerta pendente de eventos, atendimentos ou escalas."
                    : `${unreadCount} não lida(s) • ${counts.all} alerta(s) ativo(s) no total.`}
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPrefs((prev) => !prev)}
                className="gap-1.5 text-xs shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Preferências</span>
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-4 pt-3 pr-0.5">
            {/* Browser Permission Banner */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-slate-600">
                {permission === "granted" && (
                  <span className="font-medium text-emerald-700">
                    Alertas do navegador ativados para eventos, atendimentos e
                    escalas.
                  </span>
                )}
                {permission === "default" && (
                  <span>
                    Ative alertas no navegador para ser avisada mesmo em outras
                    abas.
                  </span>
                )}
                {permission === "denied" && (
                  <span className="text-rose-700">
                    Notificações bloqueadas nas configurações do navegador.
                  </span>
                )}
                {permission === "unsupported" && (
                  <span>Notificações do navegador não suportadas aqui.</span>
                )}
              </div>
              {permission !== "unsupported" && permission !== "denied" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRequestOrTestPermission}
                  className="text-xs shrink-0 bg-white w-full sm:w-auto"
                >
                  <Bell className="w-3.5 h-3.5 mr-1.5" />
                  {permission === "granted"
                    ? "Testar alerta"
                    : "Ativar alertas"}
                </Button>
              )}
            </div>

            {/* Preferences Panel */}
            {showPrefs && prefs && (
              <div className="rounded-xl border border-[#ae4d30]/20 bg-[#fbf9f5] p-3.5 space-y-3 text-xs">
                <div className="font-bold uppercase tracking-wider text-slate-700">
                  Configurações de Alerta
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <label
                      htmlFor="notif-pref-browser"
                      className="font-medium text-slate-800 cursor-pointer"
                    >
                      Notificar no navegador
                    </label>
                    <Switch
                      id="notif-pref-browser"
                      checked={prefs.browserEnabled}
                      disabled={savingPrefs}
                      onCheckedChange={(v) =>
                        handleUpdatePrefs({ browserEnabled: v })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <label
                      htmlFor="notif-pref-events"
                      className="font-medium text-slate-800 cursor-pointer"
                    >
                      Eventos & Lembretes
                    </label>
                    <Switch
                      id="notif-pref-events"
                      checked={prefs.notifyEvents}
                      disabled={savingPrefs}
                      onCheckedChange={(v) =>
                        handleUpdatePrefs({ notifyEvents: v })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <label
                      htmlFor="notif-pref-bookings"
                      className="font-medium text-slate-800 cursor-pointer"
                    >
                      Atendimentos
                    </label>
                    <Switch
                      id="notif-pref-bookings"
                      checked={prefs.notifyBookings}
                      disabled={savingPrefs}
                      onCheckedChange={(v) =>
                        handleUpdatePrefs({ notifyBookings: v })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <label
                      htmlFor="notif-pref-escalas"
                      className="font-medium text-slate-800 cursor-pointer"
                    >
                      Plantões de Escalas
                    </label>
                    <Switch
                      id="notif-pref-escalas"
                      checked={prefs.notifyEscalas}
                      disabled={savingPrefs}
                      onCheckedChange={(v) =>
                        handleUpdatePrefs({ notifyEscalas: v })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <span className="text-slate-600 font-medium block">
                      Antecedência p/ Atendimentos
                    </span>
                    <select
                      value={prefs.bookingLeadHours}
                      disabled={savingPrefs}
                      onChange={(e) =>
                        handleUpdatePrefs({
                          bookingLeadHours: Number(e.target.value),
                        })
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      <option value={6}>6 horas antes</option>
                      <option value={12}>12 horas antes</option>
                      <option value={24}>24 horas antes (1 dia)</option>
                      <option value={48}>48 horas antes (2 dias)</option>
                      <option value={72}>72 horas antes (3 dias)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-600 font-medium block">
                      Antecedência p/ Escalas
                    </span>
                    <select
                      value={prefs.escalaLeadHours}
                      disabled={savingPrefs}
                      onChange={(e) =>
                        handleUpdatePrefs({
                          escalaLeadHours: Number(e.target.value),
                        })
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      <option value={6}>6 horas antes</option>
                      <option value={12}>12 horas antes</option>
                      <option value={24}>24 horas antes (1 dia)</option>
                      <option value={48}>48 horas antes (2 dias)</option>
                      <option value={72}>72 horas antes (3 dias)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Category Filter Chips + Mark all read */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "ALL", label: "Todos", count: counts.all },
                    { id: "EVENT", label: "Eventos", count: counts.EVENT },
                    {
                      id: "BOOKING",
                      label: "Atendimentos",
                      count: counts.BOOKING,
                    },
                    { id: "ESCALA", label: "Escalas", count: counts.ESCALA },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      activeFilter === chip.id
                        ? "bg-[#ae4d30] text-white border-[#ae4d30]"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {chip.label} ({chip.count})
                  </button>
                ))}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={busyKey === "READ_ALL"}
                  onClick={() =>
                    sendAction(
                      {
                        action: "READ_ALL",
                        notificationKeys: (data?.items || [])
                          .filter((i) => !i.isRead)
                          .map((i) => i.key),
                      },
                      "READ_ALL",
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#ae4d30] hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Marcar todas como lidas
                </button>
              )}
            </div>

            {/* Notification Cards */}
            {filteredItems.length === 0 ? (
              <div className="text-center py-10 px-4 border border-dashed border-slate-200 rounded-xl text-slate-500 text-sm">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
                Nenhuma notificação nesta categoria agora.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredItems.map((item) => {
                  const meta = getCategoryMeta(item.category);
                  const Icon = meta.icon;
                  const isBusy = busyKey === item.key;

                  return (
                    <div
                      key={item.key}
                      className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                        item.isRead
                          ? "bg-slate-50/60 border-slate-200"
                          : "bg-white border-slate-200 shadow-2xs ring-1 ring-[#ae4d30]/10"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                            >
                              <Icon className="w-3 h-3" />
                              {meta.label}
                            </span>
                            {item.status === "PENDING" && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                                Pendente
                              </span>
                            )}
                            {item.status === "POSTPONED" && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 inline-flex items-center gap-0.5">
                                <CalendarClock className="w-3 h-3" /> Adiado
                              </span>
                            )}
                            {item.isOverdue && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                Vencido
                              </span>
                            )}
                            {!item.isRead && (
                              <span className="w-2 h-2 rounded-full bg-[#ae4d30]" />
                            )}
                          </div>

                          <h4 className="font-semibold text-sm text-slate-900">
                            {item.title}
                          </h4>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {item.subtitle}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label="Dispensar notificação"
                          disabled={isBusy}
                          onClick={() =>
                            sendAction(
                              { action: "DISMISS", notificationKey: item.key },
                              item.key,
                            )
                          }
                          className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
                          title="Dispensar"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5">
                        {item.message}
                      </p>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              sendAction(
                                {
                                  action: "SNOOZE",
                                  notificationKey: item.key,
                                  minutes: 60,
                                },
                                item.key,
                              )
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          >
                            Adiar 1h
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              sendAction(
                                {
                                  action: "SNOOZE",
                                  notificationKey: item.key,
                                  minutes: 1440,
                                },
                                item.key,
                              )
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          >
                            Amanhã
                          </button>
                          {!item.isRead && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                sendAction(
                                  {
                                    action: "READ",
                                    notificationKey: item.key,
                                  },
                                  item.key,
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Lida
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.clientPhone && (
                            <a
                              href={buildWhatsAppLink(
                                item.clientPhone,
                                item.whatsappMessage,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                          )}

                          {item.googleHtmlLink && (
                            <a
                              href={item.googleHtmlLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Google
                            </a>
                          )}

                          <Link
                            href={item.actionUrl}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                          >
                            Abrir
                          </Link>

                          {item.category === "BOOKING" &&
                            item.status === "PENDING" && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  sendAction(
                                    {
                                      action: "CONFIRM_BOOKING",
                                      entityId: item.entityId,
                                    },
                                    item.key,
                                  )
                                }
                                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  "Confirmar"
                                )}
                              </Button>
                            )}

                          {item.category === "EVENT" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                sendAction(
                                  {
                                    action: "COMPLETE_PLANNER",
                                    entityId: item.entityId,
                                  },
                                  item.key,
                                )
                              }
                              className="h-7 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                "Concluir"
                              )}
                            </Button>
                          )}

                          {item.category === "ESCALA" &&
                            item.status === "SCHEDULED" && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  sendAction(
                                    {
                                      action: "CONFIRM_SHIFT",
                                      entityId: item.entityId,
                                    },
                                    item.key,
                                  )
                                }
                                className="h-7 text-xs bg-sky-600 hover:bg-sky-700 text-white"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  "Confirmar"
                                )}
                              </Button>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </NotificationsContext.Provider>
  );
}

export function GlobalNotificationBell({
  className = "",
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const ctx = useContext(NotificationsContext);
  const unreadCount = ctx?.unreadCount ?? 0;

  return (
    <button
      type="button"
      onClick={() => ctx?.setOpen(true)}
      aria-label={`Central de notificações (${unreadCount} não lidas)`}
      className={`relative inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
        className ||
        "p-2.5 bg-white border border-slate-200 rounded-full text-slate-600 hover:bg-slate-50 hover:text-slate-900 shadow-xs"
      }`}
    >
      <Bell className="w-5 h-5 shrink-0" />
      {showLabel && (
        <span className="text-xs sm:text-sm font-semibold">Notificações</span>
      )}
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 flex items-center justify-center rounded-full bg-rose-500 text-white text-[10px] font-bold shadow-xs ring-2 ring-white">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </button>
  );
}
