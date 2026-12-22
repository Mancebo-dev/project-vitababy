"use client";

import type { Prisma } from "@prisma/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  buildGoogleCalendarTemplateUrl,
  buildIcsDocument,
  downloadIcsFile,
} from "@/utils/calendar-links";
import { approveBooking, deleteBooking, rejectBooking } from "../actions";

type BookingWithDetails = Prisma.BookingGetPayload<{
  include: {
    client: true;
    packages: { include: { service: true } };
    scheduleSlot: true;
  };
}>;

export function BookingDetailsModal({
  booking,
}: {
  booking: BookingWithDetails;
}) {
  const [open, setOpen] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (
      !confirm(
        "Tem certeza que deseja excluir este agendamento? Esta ação não pode ser desfeita.",
      )
    ) {
      return;
    }
    setLoading(true);
    try {
      await deleteBooking(booking.id);
      setOpen(false);
    } catch (error) {
      console.error(error);
      alert("Erro ao excluir agendamento.");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    setLoading(true);
    try {
      await approveBooking(booking.id);
      setOpen(false);
    } catch (error) {
      console.error(error);
      alert("Erro ao aprovar");
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason) {
      alert("Por favor, informe o motivo da recusa.");
      return;
    }
    setLoading(true);
    try {
      await rejectBooking(booking.id, rejectReason);
      setOpen(false);
      setIsRejecting(false);
      setRejectReason("");
    } catch (error) {
      console.error(error);
      alert("Erro ao recusar");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = () => {
    switch (booking.status) {
      case "CONFIRMED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3 h-3" /> Confirmado
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
            <XCircle className="w-3 h-3" /> Cancelado
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <Clock className="w-3 h-3" /> Pendente
          </span>
        );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="font-medium text-xs">
            <Eye className="w-4 h-4 mr-1" /> Ver Detalhes
          </Button>
        }
      />
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[600px] max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex justify-between items-center pr-8">
            Detalhes do Agendamento
            {getStatusBadge()}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-sm">
            <div className="bg-slate-50 p-4 rounded-lg">
              <h4 className="font-semibold text-slate-900 mb-2">Cliente</h4>
              <p className="text-slate-600">{booking.client?.name}</p>
              <p className="text-slate-600">{booking.client?.phone}</p>
              <p className="text-slate-600">{booking.client?.email}</p>
            </div>
            <div className="bg-slate-50 p-4 rounded-lg">
              <h4 className="font-semibold text-slate-900 mb-2">Serviço</h4>
              <p className="font-medium text-slate-900 mt-1">
                {booking.packages?.map((p) => p.name).join(" + ")}
              </p>
              <p className="text-slate-600">
                {booking.packages
                  ?.map((p) => p.service?.name)
                  .filter(Boolean)
                  .join(" + ")}
              </p>
              {booking.scheduleSlot && (
                <div className="mt-2 text-primary font-medium">
                  {format(new Date(booking.scheduleSlot.date), "dd/MM/yyyy", {
                    locale: ptBR,
                  })}{" "}
                  às {booking.scheduleSlot.startTime}
                </div>
              )}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-2">
              Observações do Cliente
            </h4>
            <div className="bg-slate-50 p-4 rounded-lg text-sm text-slate-600 min-h-[80px]">
              {booking.additionalInfo || "Nenhuma observação informada."}
            </div>
          </div>

          {booking.scheduleSlot && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/50 p-3">
              <a
                href={buildGoogleCalendarTemplateUrl({
                  id: `booking-${booking.id}`,
                  title: `${booking.client?.name || "Cliente"} — ${booking.packages?.map((p) => p.name).join(" + ") || "Atendimento"}`,
                  description: [
                    booking.client?.phone
                      ? `Telefone: ${booking.client.phone}`
                      : null,
                    booking.additionalInfo
                      ? `Obs: ${booking.additionalInfo}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join("\n"),
                  startDate: booking.scheduleSlot.date,
                  startTime: booking.scheduleSlot.startTime,
                  endTime: booking.scheduleSlot.endTime,
                  status: booking.status,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-sky-200 text-xs font-semibold text-sky-700 hover:bg-sky-50 transition-colors"
              >
                <Calendar className="w-3.5 h-3.5" />
                Adicionar no Google Agenda
              </a>
              <button
                type="button"
                onClick={() => {
                  if (!booking.scheduleSlot) return;
                  const ics = buildIcsDocument(
                    [
                      {
                        id: `booking-${booking.id}`,
                        title: `${booking.client?.name || "Cliente"} — ${booking.packages?.map((p) => p.name).join(" + ") || "Atendimento"}`,
                        description: booking.additionalInfo,
                        startDate: booking.scheduleSlot.date,
                        startTime: booking.scheduleSlot.startTime,
                        endTime: booking.scheduleSlot.endTime,
                        status: booking.status,
                        reminderMinutes: 60,
                      },
                    ],
                    "Vita Baby — Atendimento",
                  );
                  downloadIcsFile(
                    `vitababy-atendimento-${booking.id.slice(-6)}.ics`,
                    ics,
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#ae4d30]" />
                Baixar .ics
              </button>
            </div>
          )}

          {booking.status === "CANCELLED" && booking.cancelReason && (
            <div className="bg-rose-50 p-4 rounded-lg flex gap-3 text-rose-800 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <div>
                <p className="font-semibold mb-1">Motivo do Cancelamento</p>
                <p>{booking.cancelReason}</p>
              </div>
            </div>
          )}

          {booking.status === "PENDING" && !isRejecting && (
            <div className="flex justify-end gap-3 pt-4 border-t">
              <button
                type="button"
                onClick={() => setIsRejecting(true)}
                className="px-4 py-2 text-sm font-medium text-rose-600 bg-rose-50 rounded-md hover:bg-rose-100 transition-colors"
              >
                Recusar
              </button>
              <button
                type="button"
                onClick={handleApprove}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                {loading ? "Aprovando..." : "Aprovar Agendamento"}
              </button>
            </div>
          )}

          {isRejecting && (
            <div className="bg-rose-50 p-4 rounded-lg space-y-3">
              <h4 className="font-semibold text-rose-900 text-sm">
                Motivo da Recusa
              </h4>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explique ao cliente o motivo da recusa..."
                className="w-full text-sm rounded-md border-rose-200 bg-white p-2 focus:ring-rose-500 focus:border-rose-500"
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRejecting(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={loading}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-md hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirmar Recusa
                </button>
              </div>
            </div>
          )}
          {booking.status !== "PENDING" && !isRejecting && (
            <div className="flex justify-between items-center pt-4 border-t">
              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="px-3 py-1.5 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
              >
                Excluir Agendamento
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
