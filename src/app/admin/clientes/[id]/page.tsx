import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Phone,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { prisma } from "@/infrastructure/db/prisma";
import { buildWhatsAppLink } from "@/utils/whatsapp";
import { ClientFilesTab } from "../components/ClientFilesTab";
import { ClientModal } from "../components/ClientModal";
import { ClientNotesTab } from "../components/ClientNotesTab";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Perfil do Cliente | Vita Baby Dashboard",
};

function formatPaymentMethod(method?: string | null): string {
  switch (method) {
    case "PIX":
      return "PIX";
    case "CREDIT":
      return "Cartão de Crédito";
    case "DEBIT":
      return "Cartão de Débito";
    case "MONEY":
    case "DINHEIRO":
      return "Dinheiro";
    case "TRANSFER":
    case "TRANSFERENCIA":
      return "Transferência";
    default:
      return method || "Não informado";
  }
}

export default async function ClientProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      notes: {
        include: { professional: true },
        orderBy: { date: "desc" },
      },
      bookings: {
        include: {
          packages: { include: { service: true } },
          scheduleSlot: true,
          contract: true,
          payments: true,
        },
        orderBy: { createdAt: "desc" },
      },
      files: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const professionals = await prisma.professional.findMany({
    where: { active: true },
  });

  if (!client) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 sm:gap-4">
        <Link
          href="/admin/clientes"
          aria-label="Voltar para clientes"
          className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2 bg-white rounded-full border shadow-sm hover:bg-slate-50 transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-slate-900 break-words">
            {client.name}
          </h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">
            Perfil e Histórico do Cliente
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Client Info Card */}
        <div className="md:col-span-1 space-y-6 min-w-0">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-6 relative">
            <div className="absolute top-4 right-4">
              <ClientModal
                client={client}
                trigger={
                  <button
                    type="button"
                    className="text-sm font-medium text-primary hover:underline min-h-[36px] px-2"
                  >
                    Editar
                  </button>
                }
              />
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-primary/10 text-primary flex items-center justify-center text-2xl sm:text-3xl font-bold uppercase mb-4">
              {client.name.charAt(0)}
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-6 break-words">
              {client.name}
            </h2>

            <div className="space-y-4">
              <div className="flex items-start gap-3 text-sm min-w-0">
                <Phone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    Telefone / WhatsApp
                  </p>
                  {client.phone ? (
                    <a
                      href={buildWhatsAppLink(
                        client.phone,
                        `Olá, ${client.name}! Equipe Vita Baby aqui.`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:text-emerald-800 font-medium inline-flex items-center gap-1 hover:underline break-all"
                    >
                      {client.phone}
                    </a>
                  ) : (
                    <p className="text-slate-400">Não informado</p>
                  )}
                </div>
              </div>

              {client.email && (
                <div className="flex items-start gap-3 text-sm min-w-0">
                  <Mail className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">E-mail</p>
                    <p className="text-slate-600 break-all">{client.email}</p>
                  </div>
                </div>
              )}

              {client.cpf && (
                <div className="flex items-start gap-3 text-sm min-w-0">
                  <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">CPF</p>
                    <p className="text-slate-600 break-words">{client.cpf}</p>
                  </div>
                </div>
              )}

              {client.address && (
                <div className="flex items-start gap-3 text-sm min-w-0">
                  <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">Endereço</p>
                    <p className="text-slate-600 break-words">
                      {client.address}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* History & Notes Area */}
        <div className="md:col-span-2 space-y-6 min-w-0">
          <Tabs defaultValue="historico" className="w-full">
            <TabsList className="mb-6 w-full max-w-full overflow-x-auto justify-start">
              <TabsTrigger value="historico" className="shrink-0">
                Histórico de Serviços
              </TabsTrigger>
              <TabsTrigger value="prontuario" className="shrink-0">
                Prontuário / Evolução
              </TabsTrigger>
              <TabsTrigger value="arquivos" className="shrink-0">
                Exames e Arquivos
              </TabsTrigger>
            </TabsList>

            <TabsContent value="historico">
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-slate-400 shrink-0" />
                  <h3 className="text-lg font-bold text-slate-900">
                    Histórico de Serviços
                  </h3>
                </div>

                <div className="p-0">
                  {client.bookings.length === 0 ? (
                    <div className="p-8 text-center text-slate-500">
                      <p>Este cliente ainda não possui agendamentos.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {client.bookings.map((booking) => (
                        <div
                          key={booking.id}
                          className="p-4 sm:p-6 hover:bg-slate-50/50 transition-colors"
                        >
                          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 mb-4">
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-900 text-base sm:text-lg break-words">
                                {booking.packages
                                  ?.map((p) => p.name)
                                  .join(" + ")}
                              </h4>
                              <p className="text-slate-500 text-sm break-words">
                                {booking.packages
                                  ?.map((p) => p.service?.name)
                                  .filter(Boolean)
                                  .join(" + ")}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium w-fit shrink-0 ${
                                booking.status === "CONFIRMED"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : booking.status === "CANCELLED"
                                    ? "bg-rose-100 text-rose-800"
                                    : booking.status === "COMPLETED"
                                      ? "bg-blue-100 text-blue-800"
                                      : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {booking.status === "CONFIRMED"
                                ? "Confirmado"
                                : booking.status === "CANCELLED"
                                  ? "Cancelado"
                                  : booking.status === "COMPLETED"
                                    ? "Concluído"
                                    : "Pendente"}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-sm">
                            <div className="bg-slate-50 p-3 rounded-lg min-w-0">
                              <p className="text-slate-500 mb-1">Horário</p>
                              {booking.scheduleSlot ? (
                                <p className="font-medium text-slate-900">
                                  {format(
                                    new Date(booking.scheduleSlot.date),
                                    "dd/MM/yyyy",
                                    { locale: ptBR },
                                  )}{" "}
                                  às {booking.scheduleSlot.startTime}
                                </p>
                              ) : (
                                <p className="text-slate-400 italic">
                                  Não agendado
                                </p>
                              )}
                            </div>

                            <div className="bg-slate-50 p-3 rounded-lg min-w-0">
                              <p className="text-slate-500 mb-1">Contrato</p>
                              {booking.contract ? (
                                <Link
                                  href={`/contrato/${booking.contract.id}`}
                                  target="_blank"
                                  className="font-medium text-primary hover:underline inline-flex items-center gap-1"
                                >
                                  Ver Contrato{" "}
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              ) : (
                                <p className="text-slate-400 italic">
                                  Sem contrato
                                </p>
                              )}
                            </div>
                          </div>

                          {booking.payments && booking.payments.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-slate-100">
                              <p className="text-sm font-medium text-slate-900 mb-2">
                                Pagamentos Vinculados
                              </p>
                              <div className="space-y-2">
                                {booking.payments.map((payment) => (
                                  <div
                                    key={payment.id}
                                    className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5 text-sm bg-slate-50 p-2.5 sm:p-3 rounded-lg"
                                  >
                                    <span className="text-slate-600 break-words">
                                      {payment.description ||
                                        "Pagamento de Serviço"}
                                    </span>
                                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                      <span className="font-medium text-emerald-600">
                                        {new Intl.NumberFormat("pt-BR", {
                                          style: "currency",
                                          currency: "BRL",
                                        }).format(payment.amount)}
                                      </span>
                                      <span className="text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded text-xs">
                                        {formatPaymentMethod(payment.method)}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="prontuario">
              <ClientNotesTab
                clientId={client.id}
                notes={client.notes}
                professionals={professionals}
              />
            </TabsContent>

            <TabsContent value="arquivos">
              <ClientFilesTab clientId={client.id} files={client.files} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
