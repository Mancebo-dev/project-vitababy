"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type DashboardChartPoint = {
  name: string;
  Agendamentos: number;
};

interface DashboardChartProps {
  currentYear: number;
  previousYear: number;
  currentYearData: DashboardChartPoint[];
  previousYearData: DashboardChartPoint[];
}

export function DashboardChart({
  currentYear,
  previousYear,
  currentYearData,
  previousYearData,
}: DashboardChartProps) {
  const [selectedYear, setSelectedYear] = useState<"current" | "previous">(
    "current",
  );

  const activeData =
    selectedYear === "current" ? currentYearData : previousYearData;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="font-bold text-lg text-slate-900">
            Atividade de Agendamentos
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Volume mensal de agendamentos registrados em{" "}
            {selectedYear === "current" ? currentYear : previousYear}
          </p>
        </div>

        <select
          aria-label="Selecionar ano do gráfico"
          value={selectedYear}
          onChange={(e) =>
            setSelectedYear(e.target.value as "current" | "previous")
          }
          className="bg-slate-50 border border-slate-200 text-sm font-medium text-slate-700 rounded-xl py-2 px-3 min-h-[40px] outline-none focus:border-[#ae4d30] focus:ring-1 focus:ring-[#ae4d30] w-full sm:w-auto cursor-pointer"
        >
          <option value="current">Este Ano ({currentYear})</option>
          <option value="previous">Ano Passado ({previousYear})</option>
        </select>
      </div>

      <div className="h-[260px] sm:h-[300px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={activeData}
            margin={{
              top: 12,
              right: 8,
              left: -12,
              bottom: 0,
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#f1f5f9"
            />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#64748b", fontSize: 12 }}
              dy={10}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#64748b", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "#f8fafc" }}
              contentStyle={{
                borderRadius: "12px",
                border: "none",
                boxShadow:
                  "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
              }}
              formatter={(value: unknown) => [
                `${Number(value) || 0} agendamentos`,
                "Total",
              ]}
            />
            <Bar
              dataKey="Agendamentos"
              fill="#ae4d30"
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
