"use client";

import type { PlannerItem } from "@prisma/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { buildWhatsAppLink } from "@/utils/whatsapp";
import { togglePlannerItemCompleted } from "../actions";
import { normalizeCalendarDate } from "./MonthGrid";

type PermissionState = NotificationPermission | "unsupported";

export function AgendaNotificationsPopover({
  items,
}: {
  items: PlannerItem[];
}) {
  const [open, setOpen] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [permission, setPermission] = useState<PermissionState>("default");
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const pendingItems = useMemo(() => {
    const filtered = (items || []).filter(
      (pi) =>
        !pi.isCompleted &&
        pi.status !== "COMPLETED" &&
        pi.status !== "CANCELLED" &&
        (pi.type === "REMINDER" ||
          Boolean(pi.notifyAt) ||
          pi.status === "POSTPONED"),
    );

    return filtered.sort((a, b) => {
      const aTime = a.notifyAt
        ? new Date(a.notifyAt).getTime()
        : normalizeCalendarDate(a.date).getTime();
      const bTime = b.notifyAt
        ? new Date(b.notifyAt).getTime()
        : normalizeCalendarDate(b.date).getTime();
      return aTime - bTime;
    });
  }, [items]);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (permission !== "granted") return;

    const checkDueReminders = () => {
      const now = Date.now();
      for (const item of pendingItems) {
        if (!item.notifyAt) continue;
        const notifyTime = new Date(item.notifyAt).getTime();
        if (
          notifyTime <= now &&
          now - notifyTime <= 24 * 60 * 60 * 1000 &&
          !notifiedIdsRef.current.has(item.id)
        ) {
          notifiedIdsRef.current.add(item.id);
          try {
            new Notification(`Vita Baby: ${item.title}`, {
              body:
                item.reminderNote ||
                item.description ||
                "Você tem um lembrete agendado para agora.",
            });
          } catch {
            // Browser may block Notification constructor in certain contexts
          }
        }
      }
    };

    checkDueReminders();
    const intervalId = window.setInterval(checkDueReminders, 60_000);
    return () => window.clearInterval(intervalId);
  }, [pendingItems, permission]);

  const handleRequestOrTestPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      alert("Este navegador não suporta notificações do sistema.");
      return;
    }

    if (Notification.permission === "granted") {
      setPermission("granted");
      try {
        new Notification("Vita Baby — Notificações Ativas", {
          body: "Seus lembretes de agenda aparecerão aqui no horário programado.",
        });
      } catch {
        alert("Notificações permitidas, mas o navegador bloqueou o teste.");
      }
      return;
    }

    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") {
      try {
        new Notification("Vita Baby — Notificações Ativadas!", {
          body: "Você receberá alertas de lembretes e plantões programados.",
        });
      } catch {
        // Ignore if constructor throws
      }
    }
  };

  const handleComplete = async (id: string) => {
    setTogglingId(id);
    try {
      await togglePlannerItemCompleted(id, true);
    } catch (error) {
      console.error(error);
      alert("Não foi possível concluir o lembrete.");
    } finally {
      setTogglingId(null);
    }
  };

  const pendingCount = pendingItems.length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button
            type="button"
            aria-label={`Lembretes e notificações (${pendingCount} pendentes)`}
            className="relative p-2.5 sm:p-3 bg-white border border-slate-200 rounded-full text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-xs cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 flex items-center justify-center rounded-full bg-rose-500 text-white text-[10px] font-bold shadow-xs ring-2 ring-white">
                {pendingCount > 9 ? "9+" : pendingCount}
              </span>
            )}
          </button>
        }
      />
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-lg max-h-[85vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900 font-heading">
            <BellRing className="w-5 h-5 text-[#ae4d30]" />
            Lembretes & Notificações
          </DialogTitle>
          <DialogDescription>
            {pendingCount === 0
              ? "Nenhum lembrete ou evento adiado pendente no momento."
              : `${pendingCount} ${pendingCount === 1 ? "item pendente" : "itens pendentes"} na sua agenda.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Browser notification status / test */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-slate-600">
              {permission === "granted" && (
                <span className="font-medium text-emerald-700">
                  Notificações do navegador ativadas.
                </span>
              )}
              {permission === "default" && (
                <span>
                  Ative alertas no navegador para ser avisada na hora dos
                  lembretes.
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
                className="text-xs shrink-0 w-full sm:w-auto"
              >
                <Bell className="w-3.5 h-3.5 mr-1.5" />
                {permission === "granted"
                  ? "Testar alerta"
                  : "Ativar notificações"}
              </Button>
            )}
          </div>

          {/* Pending list */}
          {pendingItems.length === 0 ? (
            <div className="text-center py-8 px-4 border border-dashed border-slate-200 rounded-xl text-slate-500 text-sm">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              Tudo em dia! Seus lembretes e pendências aparecerão aqui.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-0.5">
              {pendingItems.map((item) => {
                const isPostponed = item.status === "POSTPONED";
                const dueDate = item.notifyAt
                  ? new Date(item.notifyAt)
                  : normalizeCalendarDate(item.date);
                const isOverdue =
                  item.notifyAt !== null &&
                  new Date(item.notifyAt).getTime() < Date.now();
                const waText = `Olá${item.clientName ? ` ${item.clientName}` : ""}! Lembrete Vita Baby: *${item.title}* em ${format(normalizeCalendarDate(item.date), "dd/MM/yyyy", { locale: ptBR })}${item.startTime ? ` às ${item.startTime}` : ""}.`;

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: item.color || "#ae4d30",
                            }}
                          />
                          <h4 className="font-semibold text-sm text-slate-900 truncate">
                            {item.title}
                          </h4>
                          {isPostponed && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                              Adiado
                            </span>
                          )}
                          {isOverdue && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              Vencido
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {item.notifyAt
                              ? `Notificar: ${format(dueDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`
                              : `Data: ${format(dueDate, "dd/MM/yyyy", { locale: ptBR })}${item.startTime ? ` (${item.startTime})` : ""}`}
                          </span>
                          {item.clientName && (
                            <span className="text-slate-600 font-medium">
                              Cliente: {item.clientName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {(item.reminderNote || item.description) && (
                      <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5">
                        {item.reminderNote || item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {item.clientPhone && (
                        <a
                          href={buildWhatsAppLink(item.clientPhone, waText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={togglingId === item.id}
                        onClick={() => handleComplete(item.id)}
                        className="text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                      >
                        {togglingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        )}
                        Marcar concluído
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
