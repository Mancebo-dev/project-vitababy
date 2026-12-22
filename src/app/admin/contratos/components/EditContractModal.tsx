"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type {
  Booking,
  Client,
  ClientSchedule,
  Contract,
  ContractTemplate,
  Professional,
  ScheduleSlot,
  Service,
  ServicePackage,
} from "@prisma/client";
import { AlertTriangle, Edit3, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { RichEditor } from "@/components/ui/rich-editor";
import { isValidContractDateRange } from "@/utils/contract-dates";
import { updateContract } from "../actions";

type ScheduleShiftPreview = {
  date: Date | string;
  startTime?: string | null;
  endTime?: string | null;
  professional?: { name: string } | null;
};

type ScheduleWithClient = ClientSchedule & {
  client: Client;
  shifts?: ScheduleShiftPreview[];
};

type BookingWithDetails = Booking & {
  client?: Client | null;
  professional?: Professional | null;
  packages?: (ServicePackage & { service: Service | null })[];
  scheduleSlot: ScheduleSlot & { professional?: Professional | null };
};

type ContractWithRelations = Contract & {
  client?: Client | null;
  booking?: BookingWithDetails | null;
  schedule?: (ClientSchedule & { client?: Client | null }) | null;
};

const editSchema = z
  .object({
    clientId: z.string().min(1, "Selecione um cliente"),
    bookingId: z.string().optional(),
    scheduleId: z.string().optional(),
    templateId: z.string().optional(),
    customContent: z.string().optional(),
    serviceName: z.string().optional(),
    serviceDetails: z.string().optional(),
    serviceDate: z.string().optional(),
    serviceEndDate: z.string().optional(),
    serviceTime: z.string().optional(),
    serviceProfessional: z.string().optional(),
    scale: z.string().optional(),
    extraNotes: z.string().optional(),
    addImageClause: z.boolean().optional(),
    totalValue: z.string().optional(),
    monthlyValue: z.string().optional(),
    dailyValue: z.string().optional(),
    validityDescription: z.string().optional(),
    workRegime: z.string().optional(),
  })
  .refine(
    (data) => isValidContractDateRange(data.serviceDate, data.serviceEndDate),
    {
      message: "A data final deve ser igual ou posterior à data de início.",
      path: ["serviceEndDate"],
    },
  );

type EditFormData = z.infer<typeof editSchema>;

function parseMoneyInput(val?: string): number | null {
  if (!val || !val.trim()) return null;
  const cleaned = val.replace(/[R$\s]/g, "").trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const parsed = Number.parseFloat(normalized);
  return Number.isNaN(parsed) ? null : parsed;
}

function toInputDateValue(d?: string | Date | null): string {
  if (!d) return "";
  if (typeof d === "string") {
    const trimmed = d.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
      const [day, month, year] = trimmed.split("/");
      return `${year}-${month}-${day}`;
    }
    return "";
  }
  const dateObj = new Date(d);
  if (Number.isNaN(dateObj.getTime())) return "";
  return dateObj.toISOString().split("T")[0];
}

function previewSyncedClause(
  htmlContent: string,
  workRegime?: string,
  validityDescription?: string,
): string {
  const regimeForClause =
    workRegime?.trim() || "regime e dias previamente acordados";
  const validityForClause =
    validityDescription?.trim() || "prazo acordado entre as partes";

  const syncedClause = htmlContent.replace(
    /Sendo em ([^.<]+?), em horários previamente acordados entre ambas as partes, tendo como validade o presente contrato por ([^.<]+?)\./gi,
    `Sendo em ${regimeForClause}, em horários previamente acordados entre ambas as partes, tendo como validade o presente contrato por ${validityForClause}.`,
  );

  const escalaLabel = workRegime?.trim() || "Conforme escala acordada";
  return syncedClause.replace(
    /(Escala de Trabalho:\s*<\/strong>\s*|Escala de Trabalho:\*\*\s*)([^<\n]+)/gi,
    `$1${escalaLabel}`,
  );
}

export function EditContractModal({
  contract,
  clients = [],
  professionals = [],
  templates = [],
  pendingBookings = [],
  clientSchedules = [],
  defaultDate,
  defaultTime,
  defaultProfessional,
}: {
  contract: ContractWithRelations;
  clients?: Client[];
  professionals?: Professional[];
  templates?: ContractTemplate[];
  pendingBookings?: BookingWithDetails[];
  clientSchedules?: ScheduleWithClient[];
  defaultDate?: string;
  defaultTime?: string;
  defaultProfessional?: string;
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditingTemplate, setIsEditingTemplate] = useState(false);
  const [customProfMode, setCustomProfMode] = useState(false);
  const wasOpenRef = useRef(false);
  const router = useRouter();

  const buildInitialValues = useCallback((): EditFormData => {
    const resolvedClientId =
      contract.clientId ||
      contract.booking?.clientId ||
      contract.schedule?.clientId ||
      "";

    const defaultSvcName =
      contract.serviceName !== null && contract.serviceName !== undefined
        ? contract.serviceName
        : contract.booking?.packages?.map((p) => p.name).join(" + ") ||
          contract.schedule?.title ||
          "";

    const initialProf =
      contract.serviceProfessional || defaultProfessional || "";

    return {
      clientId: resolvedClientId,
      bookingId: contract.bookingId || "",
      scheduleId: contract.scheduleId || "",
      templateId: "",
      customContent: contract.content || "",
      serviceName: defaultSvcName,
      serviceDetails: contract.serviceDetails || "",
      serviceDate: toInputDateValue(contract.serviceDate || defaultDate),
      serviceEndDate: toInputDateValue(contract.serviceEndDate),
      serviceTime: contract.serviceTime || defaultTime || "",
      serviceProfessional: initialProf,
      scale: "",
      extraNotes: "",
      addImageClause: /Cláusula de Uso de Imagem/i.test(contract.content || ""),
      totalValue:
        contract.totalValue !== null && contract.totalValue !== undefined
          ? String(contract.totalValue)
          : "",
      monthlyValue:
        contract.monthlyValue !== null && contract.monthlyValue !== undefined
          ? String(contract.monthlyValue)
          : "",
      dailyValue:
        contract.dailyValue !== null && contract.dailyValue !== undefined
          ? String(contract.dailyValue)
          : "",
      validityDescription: contract.validityDescription || "",
      workRegime: contract.workRegime || "",
    };
  }, [contract, defaultDate, defaultTime, defaultProfessional]);

  const form = useForm<EditFormData>({
    resolver: zodResolver(editSchema),
    defaultValues: buildInitialValues(),
  });

  // Only reset form state when modal transitions from closed -> open
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initVals = buildInitialValues();
      form.reset(initVals);
      setIsEditingTemplate(false);
      if (
        initVals.serviceProfessional &&
        professionals.length > 0 &&
        !professionals.some((p) => p.name === initVals.serviceProfessional)
      ) {
        setCustomProfMode(true);
      } else {
        setCustomProfMode(false);
      }
    }
    wasOpenRef.current = open;
  }, [open, buildInitialValues, form, professionals]);

  const selectedClientId = form.watch("clientId");
  const watchedServiceDate = form.watch("serviceDate");

  const availableBookings = useMemo(() => {
    const list = [...pendingBookings];
    if (contract.booking && !list.some((b) => b.id === contract.booking?.id)) {
      list.unshift(contract.booking);
    }
    return selectedClientId
      ? list.filter((b) => b.clientId === selectedClientId)
      : list;
  }, [pendingBookings, contract.booking, selectedClientId]);

  const filteredSchedules = useMemo(() => {
    const list = [...clientSchedules];
    if (
      contract.schedule?.client &&
      !list.some((s) => s.id === contract.schedule?.id)
    ) {
      list.unshift(contract.schedule as ClientSchedule & { client: Client });
    }
    return selectedClientId
      ? list.filter((s) => s.clientId === selectedClientId)
      : list;
  }, [clientSchedules, contract.schedule, selectedClientId]);

  const handleBookingChange = (bookingId: string) => {
    form.setValue("bookingId", bookingId);
    if (!bookingId) return;
    const booking = availableBookings.find((b) => b.id === bookingId);
    if (!booking) return;

    if (booking.clientId && !form.getValues("clientId")) {
      form.setValue("clientId", booking.clientId);
    }

    const pkgNames = booking.packages?.map((p) => p.name).join(" + ") || "";
    if (pkgNames) {
      form.setValue("serviceName", pkgNames);
    }

    const slotDate = toInputDateValue(booking.scheduleSlot?.date);
    if (slotDate) {
      form.setValue("serviceDate", slotDate);
    }

    const start = booking.scheduleSlot?.startTime || "";
    const end = booking.scheduleSlot?.endTime || "";
    if (start) {
      form.setValue("serviceTime", end ? `${start} às ${end}` : start);
    }

    const profName =
      booking.scheduleSlot?.professional?.name ||
      booking.professional?.name ||
      "";
    if (profName) {
      form.setValue("serviceProfessional", profName);
      if (
        professionals.length > 0 &&
        !professionals.some((p) => p.name === profName)
      ) {
        setCustomProfMode(true);
      } else {
        setCustomProfMode(false);
      }
    }

    const total =
      (booking.packages?.reduce((sum, p) => sum + (p.price || 0), 0) || 0) +
      (booking.transportFee || 0);
    if (total > 0 && !form.getValues("totalValue")) {
      form.setValue("totalValue", String(total));
    }
  };

  const handleScheduleChange = (scheduleId: string) => {
    form.setValue("scheduleId", scheduleId);
    if (!scheduleId) return;
    const sched = filteredSchedules.find((s) => s.id === scheduleId);
    if (!sched) return;

    if (sched.clientId && !form.getValues("clientId")) {
      form.setValue("clientId", sched.clientId);
    }
    if (!form.getValues("serviceName")) {
      form.setValue("serviceName", sched.title || `Escala ${sched.month}`);
    }

    if (sched.shifts && sched.shifts.length > 0) {
      const sortedShifts = [...sched.shifts].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      );
      const firstShift = sortedShifts[0];
      const lastShift = sortedShifts[sortedShifts.length - 1];
      const startStr = toInputDateValue(firstShift.date);
      const endStr = toInputDateValue(lastShift.date);

      if (startStr) {
        form.setValue("serviceDate", startStr);
      }
      if (endStr && endStr !== startStr) {
        form.setValue("serviceEndDate", endStr);
      }
      if (firstShift.startTime && !form.getValues("serviceTime")) {
        form.setValue(
          "serviceTime",
          firstShift.endTime
            ? `${firstShift.startTime} às ${firstShift.endTime}`
            : firstShift.startTime,
        );
      }
      if (
        firstShift.professional?.name &&
        !form.getValues("serviceProfessional")
      ) {
        form.setValue("serviceProfessional", firstShift.professional.name);
      }
    }
  };

  const handleOpenTextEditor = () => {
    const currentContent = form.getValues("customContent") || contract.content;
    const currentRegime =
      form.getValues("workRegime")?.trim() ||
      form.getValues("scale")?.trim() ||
      "";
    const currentValidity = form.getValues("validityDescription")?.trim() || "";

    if (!/\{\{[A-Z_]+\}\}/.test(currentContent)) {
      form.setValue(
        "customContent",
        previewSyncedClause(currentContent, currentRegime, currentValidity),
      );
    }
    setIsEditingTemplate(true);
  };

  const onSubmit = async (data: EditFormData) => {
    setIsSubmitting(true);
    try {
      const effectiveRegime =
        data.workRegime?.trim() || data.scale?.trim() || null;

      await updateContract(contract.id, {
        clientId: data.clientId,
        bookingId: data.bookingId?.trim() || null,
        scheduleId: data.scheduleId?.trim() || null,
        templateId: data.templateId || undefined,
        content: data.customContent ?? contract.content,
        serviceName: data.serviceName?.trim() || null,
        serviceDetails: data.serviceDetails?.trim() || null,
        serviceDate: data.serviceDate?.trim() || null,
        serviceEndDate: data.serviceEndDate?.trim() || null,
        serviceTime: data.serviceTime?.trim() || null,
        serviceProfessional: data.serviceProfessional?.trim() || null,
        scale: data.scale?.trim() || null,
        extraNotes: data.extraNotes?.trim() || null,
        addImageClause: data.addImageClause,
        totalValue: parseMoneyInput(data.totalValue),
        monthlyValue: parseMoneyInput(data.monthlyValue),
        dailyValue: parseMoneyInput(data.dailyValue),
        validityDescription: data.validityDescription?.trim() || null,
        workRegime: effectiveRegime,
      });

      setOpen(false);
      setIsEditingTemplate(false);
      router.refresh();
    } catch (error) {
      console.error(error);
      alert(
        error instanceof Error ? error.message : "Erro ao atualizar contrato.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSigned = Boolean(contract.signedByClient);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setIsEditingTemplate(false);
        }
      }}
    >
      <DialogTrigger className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-xs cursor-pointer min-h-[38px] w-full sm:w-auto">
        <Edit3 className="w-3.5 h-3.5 text-slate-500" />
        <span>Editar</span>
      </DialogTrigger>
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-2xl lg:max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>
            Editar Contrato de Cliente (Nº {contract.id.slice(-6).toUpperCase()}
            )
          </DialogTitle>
        </DialogHeader>

        {isSigned && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Contrato com assinatura registrada:</strong> As edições
              realizadas pela administração (como ajuste de Regime de
              Atendimento, datas, valores ou texto) atualizarão imediatamente o
              documento.
            </div>
          </div>
        )}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4 pt-2"
          >
            {isEditingTemplate ? (
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="customContent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Editar Texto do Contrato</FormLabel>
                      <FormControl>
                        <RichEditor
                          value={field.value || ""}
                          onChange={field.onChange}
                          a4Mode={true}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsEditingTemplate(false)}
                    className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Voltar aos Campos
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary rounded-md hover:bg-primary/90 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Salvando...
                      </>
                    ) : (
                      "Salvar Alterações"
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cliente / Paciente *</FormLabel>
                        <FormControl>
                          <select
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            {...field}
                          >
                            <option value="">Selecione um cliente...</option>
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="templateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Modelo Base (Template)</FormLabel>
                        <FormControl>
                          <select
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={field.value || ""}
                            onChange={(e) => {
                              const nextTmplId = e.target.value;
                              field.onChange(nextTmplId);
                              if (!nextTmplId) {
                                form.setValue(
                                  "customContent",
                                  contract.content || "",
                                );
                                return;
                              }
                              const tmpl = templates.find(
                                (t) => t.id === nextTmplId,
                              );
                              if (tmpl) {
                                form.setValue("customContent", tmpl.content);
                              }
                            }}
                          >
                            <option value="">
                              Manter texto atual do contrato
                            </option>
                            {templates.map((t) => (
                              <option key={t.id} value={t.id}>
                                Reaplicar modelo: {t.title}
                              </option>
                            ))}
                          </select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="bookingId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Agendamento (Opcional)</FormLabel>
                        <FormControl>
                          <select
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={field.value || ""}
                            onChange={(e) =>
                              handleBookingChange(e.target.value)
                            }
                          >
                            <option value="">Nenhum...</option>
                            {availableBookings.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.client?.name ? `${b.client.name} — ` : ""}
                                {new Date(
                                  b.scheduleSlot.date,
                                ).toLocaleDateString("pt-BR")}
                                {b.scheduleSlot.startTime
                                  ? ` às ${b.scheduleSlot.startTime}`
                                  : ""}{" "}
                                - {b.packages?.map((p) => p.name).join(" + ")}
                              </option>
                            ))}
                          </select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="scheduleId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Escala (Opcional)</FormLabel>
                        <FormControl>
                          <select
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={field.value || ""}
                            onChange={(e) =>
                              handleScheduleChange(e.target.value)
                            }
                          >
                            <option value="">Nenhuma...</option>
                            {filteredSchedules.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.client?.name ? `${s.client.name} — ` : ""}
                                {s.title || `Escala ${s.month}`} ({s.month})
                              </option>
                            ))}
                          </select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Objeto do Contrato: Serviço, Assessora, Data e Horário */}
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                    Objeto do Contrato (Serviço, Data, Horário e Assessora)
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="serviceName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            Nome do Serviço / Objeto Contratado
                          </FormLabel>
                          <FormControl>
                            <input
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              placeholder="Ex: Assistência Especializada - 6h de permanência"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="serviceProfessional"
                      render={({ field }) => (
                        <FormItem>
                          <div className="flex items-center justify-between">
                            <FormLabel>Assessora / Profissional</FormLabel>
                            <button
                              type="button"
                              onClick={() => setCustomProfMode(!customProfMode)}
                              className="text-[11px] text-primary hover:underline font-medium"
                            >
                              {customProfMode
                                ? "Selecionar da lista"
                                : "Digitar manualmente"}
                            </button>
                          </div>
                          <FormControl>
                            {customProfMode || professionals.length === 0 ? (
                              <input
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                placeholder="Digite o nome da profissional..."
                                {...field}
                              />
                            ) : (
                              <select
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                value={field.value || ""}
                                onChange={(e) => {
                                  if (e.target.value === "__custom__") {
                                    setCustomProfMode(true);
                                    field.onChange("");
                                  } else {
                                    field.onChange(e.target.value);
                                  }
                                }}
                              >
                                <option value="">
                                  Selecione a assessora (ou deixe em branco)...
                                </option>
                                {professionals.map((p) => (
                                  <option key={p.id} value={p.name}>
                                    {p.name}
                                  </option>
                                ))}
                                <option value="__custom__">
                                  Outro nome (digitar)...
                                </option>
                              </select>
                            )}
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="serviceDate"
                      render={({ field }) => (
                        <FormItem className="min-w-0">
                          <FormLabel>Data de Início</FormLabel>
                          <FormControl>
                            <input
                              type="date"
                              className="flex h-10 w-full min-w-0 max-w-full appearance-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-date-and-time-value]:text-left"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="serviceEndDate"
                      render={({ field }) => (
                        <FormItem className="min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <FormLabel>Data Final (Opcional)</FormLabel>
                            {field.value && (
                              <button
                                type="button"
                                onClick={() => field.onChange("")}
                                className="text-[11px] text-slate-500 hover:text-red-600 hover:underline font-medium"
                              >
                                Limpar
                              </button>
                            )}
                          </div>
                          <FormControl>
                            <input
                              type="date"
                              min={watchedServiceDate || undefined}
                              className="flex h-10 w-full min-w-0 max-w-full appearance-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-date-and-time-value]:text-left"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="serviceTime"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Horário do Atendimento (Horas)</FormLabel>
                          <FormControl>
                            <input
                              type="text"
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              placeholder="Ex: 19:00 ou 19:00 às 01:00"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="serviceDetails"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Detalhes Adicionais (Opcional)</FormLabel>
                          <FormControl>
                            <input
                              type="text"
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              placeholder="Ex: Plantão noturno domiciliar"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                {/* Competência e Regime */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <FormField
                    control={form.control}
                    name="validityDescription"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Competência / Validade</FormLabel>
                        <FormControl>
                          <input
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="Ex: 3 meses (outubro, novembro e dezembro de 2026)"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="workRegime"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel>Regime de Atendimento</FormLabel>
                          {field.value && (
                            <button
                              type="button"
                              onClick={() => field.onChange("")}
                              className="text-[11px] text-slate-500 hover:text-red-600 hover:underline font-medium"
                            >
                              Limpar
                            </button>
                          )}
                        </div>
                        <FormControl>
                          <input
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="Ex: dias úteis da semana (de segunda-feira à sexta-feira)"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Valores Financeiros */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <FormField
                    control={form.control}
                    name="totalValue"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor Total (R$)</FormLabel>
                        <FormControl>
                          <input
                            type="text"
                            inputMode="decimal"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="Ex: 3500.00"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="monthlyValue"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor Mensal (R$)</FormLabel>
                        <FormControl>
                          <input
                            type="text"
                            inputMode="decimal"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="Ex: 1200.00"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dailyValue"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor Diária (R$)</FormLabel>
                        <FormControl>
                          <input
                            type="text"
                            inputMode="decimal"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="Ex: 250.00"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="scale"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Observação de Escala (Opcional, ex: 12x36)
                      </FormLabel>
                      <FormControl>
                        <input
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          placeholder="Ex: 12x36, 24x48..."
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="extraNotes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Observações Extras (Opcional)</FormLabel>
                      <FormControl>
                        <textarea
                          className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          placeholder="Adicione cláusulas específicas para esta cliente..."
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="addImageClause"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 p-4 border rounded-md">
                      <FormControl>
                        <input
                          type="checkbox"
                          checked={Boolean(field.value)}
                          onChange={(e) => field.onChange(e.target.checked)}
                          className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>
                          Adicionar cláusula de uso de imagem
                        </FormLabel>
                      </div>
                    </FormItem>
                  )}
                />

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenTextEditor}
                    className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                  >
                    Editar Texto do Contrato
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary rounded-md hover:bg-primary/90 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Salvando...
                      </>
                    ) : (
                      "Salvar Alterações"
                    )}
                  </button>
                </div>
              </>
            )}
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
