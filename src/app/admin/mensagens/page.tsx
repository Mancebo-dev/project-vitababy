import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CheckCircle2,
  Circle,
  Mail,
  MessageCircle,
  MessageSquare,
  Trash2,
} from "lucide-react";
import type { Metadata } from "next";
import { prisma } from "@/infrastructure/db/prisma";
import { buildWhatsAppLink } from "@/utils/whatsapp";
import { deleteMessage, markAsRead, markAsUnread } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mensagens | Vita Baby Dashboard",
};

export default async function MensagensPage() {
  const messages = await prisma.contactMessage.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-slate-900">
          Mensagens
        </h1>
        <p className="text-slate-500 mt-1 text-sm sm:text-base">
          Gerencie os contatos recebidos pelo formulário do site.
        </p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {messages.length === 0 ? (
          <div className="p-10 sm:p-12 text-center flex flex-col items-center">
            <Mail className="w-12 h-12 text-slate-300 mb-4" />
            <h2 className="text-lg font-medium text-slate-900">
              Nenhuma mensagem
            </h2>
            <p className="text-slate-500 max-w-sm text-sm mt-1">
              Você ainda não recebeu nenhuma mensagem pelo formulário de contato
              do site.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-4 sm:p-6 transition-colors ${
                  msg.status === "UNREAD"
                    ? "bg-amber-50/30"
                    : "hover:bg-slate-50/50"
                }`}
              >
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3 mb-4">
                  <div className="flex items-start gap-3 min-w-0 w-full sm:w-auto">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        msg.status === "UNREAD"
                          ? "bg-amber-100 text-amber-600"
                          : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-bold text-slate-900 text-base sm:text-lg flex items-center gap-2 break-words">
                        <span>{msg.name}</span>
                        {msg.status === "UNREAD" && (
                          <span className="inline-block w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        )}
                      </h2>
                      <p className="text-slate-500 text-xs sm:text-sm break-words">
                        {msg.email} • {msg.phone}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto shrink-0">
                    <span className="text-xs text-slate-400 font-medium">
                      {format(
                        new Date(msg.createdAt),
                        "dd 'de' MMMM 'às' HH:mm",
                        { locale: ptBR },
                      )}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {msg.phone && (
                        <a
                          href={buildWhatsAppLink(
                            msg.phone,
                            `Olá, ${msg.name}! Recebemos sua mensagem no site da Vita Baby.`,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 rounded-lg transition-colors min-h-[36px]"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          WhatsApp
                        </a>
                      )}

                      {msg.status === "UNREAD" ? (
                        <form action={markAsRead.bind(null, msg.id)}>
                          <button
                            type="submit"
                            className="text-xs font-medium inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100 px-2.5 py-1.5 rounded-lg transition-colors min-h-[36px]"
                            title="Marcar como lida"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" /> Lida
                          </button>
                        </form>
                      ) : (
                        <form action={markAsUnread.bind(null, msg.id)}>
                          <button
                            type="submit"
                            className="text-xs font-medium inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors min-h-[36px]"
                            title="Marcar como não lida"
                          >
                            <Circle className="w-4 h-4 shrink-0" /> Não lida
                          </button>
                        </form>
                      )}

                      <form action={deleteMessage.bind(null, msg.id)}>
                        <button
                          type="submit"
                          aria-label="Excluir mensagem"
                          className="text-xs inline-flex items-center justify-center gap-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition-colors min-h-[36px] min-w-[36px]"
                          title="Excluir mensagem"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </form>
                    </div>
                  </div>
                </div>

                {msg.service && (
                  <div className="mb-3">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#af4d30]/10 text-[#af4d30]">
                      Interesse: {msg.service}
                    </span>
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 text-slate-700 text-sm whitespace-pre-wrap break-words">
                  {msg.message}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
