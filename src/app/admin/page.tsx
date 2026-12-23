import { format } from "date-fns";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  ChevronRight,
  Clock,
  DollarSign,
  FileText,
  TrendingUp,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/infrastructure/db/prisma";
import { DashboardChart } from "./components/DashboardChart";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Início | Admin Vita Baby",
};

const MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

export default async function AdminHomePage() {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const previousYear = currentYear - 1;
  const startDate = new Date(currentYear, currentMonth, 1);
  const endDate = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59);

  // Fetch real metrics in parallel to improve performance
  const [
    totalClients,
    pendingBookings,
    paymentsThisMonth,
    upcomingBookings,
    latestClients,
    bookingsTwoYears,
  ] = await Promise.all([
    prisma.client.count(),
    prisma.booking.count({ where: { status: "PENDING" } }),
    prisma.payment.findMany({
      where: {
        date: { gte: startDate, lte: endDate },
        type: "INCOME",
        status: "PAID",
      },
    }),
    prisma.booking.findMany({
      where: {
        scheduleSlot: { date: { gte: now } },
        status: "CONFIRMED",
      },
      include: {
        client: true,
        packages: { include: { service: true } },
        scheduleSlot: { include: { professional: true } },
      },
      orderBy: { scheduleSlot: { date: "asc" } },
      take: 5,
    }),
    prisma.client.findMany({
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.booking.findMany({
      where: {
        createdAt: {
          gte: new Date(previousYear, 0, 1),
          lte: new Date(currentYear, 11, 31, 23, 59, 59),
        },
      },
      select: { createdAt: true },
    }),
  ]);

  const revenueThisMonth = paymentsThisMonth.reduce(
    (acc, curr) => acc + curr.amount,
    0,
  );

  const buildYearSeries = (year: number) =>
    MONTHS.map((month, index) => ({
      name: month,
      Agendamentos: bookingsTwoYears.filter((b) => {
        const created = new Date(b.createdAt);
        return created.getFullYear() === year && created.getMonth() === index;
      }).length,
    }));

  const currentYearData = buildYearSeries(currentYear);
  const previousYearData = buildYearSeries(previousYear);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-slate-900">
          Visão Geral
        </h1>
        <p className="text-slate-500 mt-1 text-sm sm:text-base">
          Acompanhe o desempenho e a agenda da Vita Baby.
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-sm relative overflow-hidden flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-50 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <p className="text-slate-500 font-medium text-xs sm:text-sm">
              Receita (Mês)
            </p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 break-words">
              {new Intl.NumberFormat("pt-BR", {
                style: "currency",
                currency: "BRL",
              }).format(revenueThisMonth)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-sm relative overflow-hidden flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-50 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 sm:w-7 sm:h-7 text-blue-600" />
          </div>
          <div className="min-w-0">
            <p className="text-slate-500 font-medium text-xs sm:text-sm">
              Total de Clientes
            </p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              {totalClients}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-sm relative overflow-hidden flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-50 flex items-center justify-center shrink-0">
            <CalendarIcon className="w-6 h-6 sm:w-7 sm:h-7 text-amber-600" />
          </div>
          <div className="min-w-0">
            <p className="text-slate-500 font-medium text-xs sm:text-sm">
              Aguardando Confirmação
            </p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              {pendingBookings}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content Area (Chart + Clients) */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <DashboardChart
            currentYear={currentYear}
            previousYear={previousYear}
            currentYearData={currentYearData}
            previousYearData={previousYearData}
          />

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex justify-between items-center gap-3">
              <h2 className="font-bold text-lg text-slate-900">
                Últimas Clientes
              </h2>
              <Link
                href="/admin/clientes"
                className="text-sm font-medium text-[#ae4d30] hover:underline inline-flex items-center gap-1 min-h-[36px] shrink-0"
              >
                Ver todas <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {latestClients.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-sm">
                Nenhuma cliente cadastrada ainda.
              </div>
            ) : (
              <>
                {/* Mobile & Portrait Tablet View: Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {latestClients.map((client) => (
                    <Link
                      key={client.id}
                      href={`/admin/clientes/${client.id}`}
                      className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50 transition-colors min-h-[56px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#ae4d30]/10 text-[#ae4d30] flex items-center justify-center font-bold uppercase text-xs shrink-0">
                          {client.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 text-sm truncate">
                            {client.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {client.phone} ·{" "}
                            {format(new Date(client.createdAt), "dd/MM/yyyy")}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>

                {/* Desktop View: Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50/70 text-slate-500 font-medium border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-3.5">Nome</th>
                        <th className="px-6 py-3.5">Contato</th>
                        <th className="px-6 py-3.5">Data de Cadastro</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {latestClients.map((client) => (
                        <tr
                          key={client.id}
                          className="hover:bg-slate-50/60 transition-colors"
                        >
                          <td className="px-6 py-4">
                            <Link
                              href={`/admin/clientes/${client.id}`}
                              className="flex items-center gap-3 group"
                            >
                              <div className="w-8 h-8 rounded-full bg-[#ae4d30]/10 text-[#ae4d30] flex items-center justify-center font-bold uppercase text-xs shrink-0">
                                {client.name.charAt(0)}
                              </div>
                              <span className="font-medium text-slate-900 group-hover:text-[#ae4d30] transition-colors">
                                {client.name}
                              </span>
                            </Link>
                          </td>
                          <td className="px-6 py-4 text-slate-600">
                            {client.phone}
                          </td>
                          <td className="px-6 py-4 text-slate-500">
                            {format(new Date(client.createdAt), "dd/MM/yyyy")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sidebar Area (Upcoming Bookings + Quick Access) */}
        <div className="lg:col-span-1 space-y-6 min-w-0">
          <div className="bg-[#ae4d30] rounded-2xl border border-[#ae4d30] shadow-sm overflow-hidden text-white">
            <div className="p-5 sm:p-6 border-b border-white/10 flex justify-between items-center">
              <h2 className="font-bold text-lg">Próximos Atendimentos</h2>
            </div>
            <div className="p-4 sm:p-5 space-y-3.5 bg-white text-slate-900 rounded-t-[20px]">
              {upcomingBookings.length === 0 ? (
                <div className="text-center py-10 text-slate-500">
                  <CalendarIcon className="w-10 h-10 mx-auto text-slate-200 mb-3" />
                  <p className="text-sm">
                    Nenhum atendimento confirmado para os próximos dias.
                  </p>
                </div>
              ) : (
                upcomingBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="p-4 rounded-xl border border-slate-100 shadow-xs hover:shadow-md transition-shadow relative overflow-hidden"
                  >
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#ae4d30]" />
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 text-sm break-words">
                          {booking.client.name}
                        </p>
                        <div className="flex flex-col gap-0.5 mt-1">
                          {booking.packages && booking.packages.length > 0 ? (
                            booking.packages.map((pkg) => (
                              <div
                                key={pkg.id}
                                className="flex flex-wrap items-center gap-1.5"
                              >
                                <span className="text-xs font-semibold text-slate-700">
                                  {pkg.name}
                                </span>
                                {pkg.service && (
                                  <>
                                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                                    <span className="text-[11px] text-slate-500">
                                      {pkg.service.name}
                                    </span>
                                  </>
                                )}
                              </div>
                            ))
                          ) : (
                            <span className="text-xs text-slate-500">
                              Sem pacote
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="bg-[#ae4d30]/10 text-[#ae4d30] text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full shrink-0">
                        {format(new Date(booking.scheduleSlot.date), "dd/MM")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl min-w-0">
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">
                          {booking.scheduleSlot.startTime || "--:--"}
                        </span>
                      </div>
                      <div className="w-1 h-1 rounded-full bg-slate-300 shrink-0" />
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <div className="w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center uppercase text-[9px] font-bold text-slate-600 shrink-0">
                          {booking.scheduleSlot.professional.name.charAt(0)}
                        </div>
                        <span className="truncate min-w-0">
                          {booking.scheduleSlot.professional.name}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}

              <Link
                href="/admin/agendamentos"
                className="w-full mt-2 bg-slate-50 hover:bg-slate-100 text-slate-700 py-3 px-4 rounded-xl font-medium text-sm transition-colors flex items-center justify-center gap-2 min-h-[44px]"
              >
                Ver todos os agendamentos
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-lg text-slate-900">
                Acesso Rápido
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atalhos diretos para rotinas frequentes do painel
              </p>
            </div>

            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
              <Link
                href="/admin/agenda"
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#ae4d30]/40 hover:bg-[#fbf9f5] text-slate-700 hover:text-[#411f03] transition-colors min-h-[48px] text-xs sm:text-sm font-medium"
              >
                <CalendarIcon className="w-4 h-4 text-[#ae4d30] shrink-0" />
                <span className="truncate">Agenda & Escalas</span>
              </Link>
              <Link
                href="/admin/contratos"
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#ae4d30]/40 hover:bg-[#fbf9f5] text-slate-700 hover:text-[#411f03] transition-colors min-h-[48px] text-xs sm:text-sm font-medium"
              >
                <FileText className="w-4 h-4 text-[#ae4d30] shrink-0" />
                <span className="truncate">Novo Contrato</span>
              </Link>
              <Link
                href="/admin/clientes"
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#ae4d30]/40 hover:bg-[#fbf9f5] text-slate-700 hover:text-[#411f03] transition-colors min-h-[48px] text-xs sm:text-sm font-medium"
              >
                <Users className="w-4 h-4 text-[#ae4d30] shrink-0" />
                <span className="truncate">Clientes</span>
              </Link>
              <Link
                href="/admin/financeiro"
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#ae4d30]/40 hover:bg-[#fbf9f5] text-slate-700 hover:text-[#411f03] transition-colors min-h-[48px] text-xs sm:text-sm font-medium"
              >
                <DollarSign className="w-4 h-4 text-[#ae4d30] shrink-0" />
                <span className="truncate">Financeiro</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
