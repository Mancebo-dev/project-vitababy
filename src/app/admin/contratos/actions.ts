"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/infrastructure/auth/auth";
import { prisma } from "@/infrastructure/db/prisma";
import {
  formatContractDateDisplay,
  formatServicePeriod,
  isValidContractDateRange,
} from "@/utils/contract-dates";

async function requireAdminSession() {
  const headersList = await headers();
  const session = await auth.api.getSession({ headers: headersList });
  if (!session?.user) {
    throw new Error("Acesso não autorizado.");
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user?.role !== "admin") {
    throw new Error("Apenas administradores podem gerenciar contratos.");
  }
  return session;
}

const IMAGE_CLAUSE_HTML = `
  <h4>Cláusula de Uso de Imagem</h4>
  <p>O(A) CONTRATANTE autoriza expressamente o(a) CONTRATADO(A) a utilizar sua imagem, voz e som, bem como de seu bebê, captadas durante a prestação dos serviços, para fins de divulgação em redes sociais, site e materiais promocionais, de forma gratuita e por prazo indeterminado.</p>
`;

export async function getContractTemplates() {
  return await prisma.contractTemplate.findMany({
    orderBy: { createdAt: "desc" },
  });
}

export async function createContractTemplate(data: {
  title: string;
  content: string;
}) {
  await requireAdminSession();
  await prisma.contractTemplate.create({
    data,
  });
  revalidatePath("/admin/contratos");
}

export async function updateContractTemplate(
  id: string,
  data: { title: string; content: string },
) {
  await requireAdminSession();
  await prisma.contractTemplate.update({
    where: { id },
    data,
  });
  revalidatePath("/admin/contratos");
}

export async function deleteContractTemplate(id: string) {
  await requireAdminSession();
  await prisma.contractTemplate.delete({
    where: { id },
  });
  revalidatePath("/admin/contratos");
}

export async function getPendingBookings() {
  return await prisma.booking.findMany({
    where: {
      contract: null,
      status: { in: ["CONFIRMED", "PENDING"] },
    },
    include: {
      client: true,
      professional: true,
      packages: {
        include: { service: true },
      },
      scheduleSlot: {
        include: { professional: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

function formatDateDisplay(rawDate?: string | null): string {
  return formatContractDateDisplay(rawDate);
}

function formatCurrencyBRL(val: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(val);
}

function interpolateContractVariables(
  rawContent: string,
  params: {
    clientName?: string | null;
    clientCpf?: string | null;
    clientAddress?: string | null;
    serviceName?: string | null;
    totalValue?: number | null;
    monthlyValue?: number | null;
    dailyValue?: number | null;
    validityMonths?: number | null;
    validityDescription?: string | null;
    workRegime?: string | null;
    serviceDate?: string | null;
    serviceEndDate?: string | null;
    serviceTime?: string | null;
    serviceProfessional?: string | null;
  },
): string {
  const cleanValidity = params.validityDescription?.trim() || null;
  const cleanRegime = params.workRegime?.trim() || null;

  const validityForClause =
    cleanValidity ||
    (params.validityMonths
      ? `${params.validityMonths} meses`
      : "prazo acordado entre as partes");
  const regimeForClause = cleanRegime || "regime e dias previamente acordados";

  const clausulaObjeto = `O presente instrumento tem por objeto a prestação de serviços de assessoria materno-infantil pela VITA BABY ASSESSORIA, conforme o plano descrito neste documento. Sendo em ${regimeForClause}, em horários previamente acordados entre ambas as partes, tendo como validade o presente contrato por ${validityForClause}.`;

  const resolvedDate = formatDateDisplay(params.serviceDate);
  const resolvedEndDate = formatDateDisplay(params.serviceEndDate);
  const resolvedPeriod = formatServicePeriod(resolvedDate, resolvedEndDate);
  const resolvedTime = params.serviceTime?.trim() || "";
  const resolvedProf = params.serviceProfessional?.trim() || "";

  let contentWithVars = rawContent
    .replace(/\{\{NOME_CLIENTE\}\}/g, params.clientName || "")
    .replace(/\{\{CPF_CLIENTE\}\}/g, params.clientCpf || "")
    .replace(/\{\{ENDERECO_CLIENTE\}\}/g, params.clientAddress || "")
    .replace(
      /\{\{SERVICO\}\}/g,
      params.serviceName?.trim() || "Assessoria Materno-Infantil",
    )
    .replace(
      /\{\{VALOR\}\}/g,
      params.totalValue && params.totalValue > 0
        ? formatCurrencyBRL(params.totalValue)
        : "",
    )
    .replace(
      /\{\{VALOR_MENSAL\}\}/g,
      params.monthlyValue && params.monthlyValue > 0
        ? formatCurrencyBRL(params.monthlyValue)
        : "",
    )
    .replace(
      /\{\{VALOR_DIARIA\}\}/g,
      params.dailyValue && params.dailyValue > 0
        ? formatCurrencyBRL(params.dailyValue)
        : "",
    )
    .replace(/\{\{VALIDADE\}\}/g, validityForClause)
    .replace(/\{\{REGIME\}\}/g, regimeForClause)
    .replace(/\{\{CLAUSULA_OBJETO\}\}/g, clausulaObjeto)
    .replace(/\{\{NOME_ASSESSORA\}\}/g, resolvedProf || "Equipe Vita Baby")
    .replace(/\{\{ESCALA\}\}/g, cleanRegime || "Conforme escala acordada")
    .replace(/\{\{DATA_INICIO\}\}/g, resolvedDate || "A definir")
    .replace(/\{\{DATA_FIM\}\}/g, resolvedEndDate || "");

  if (resolvedPeriod) {
    contentWithVars = contentWithVars.replace(
      /\{\{DATA_AGENDAMENTO\}\}/g,
      resolvedTime ? `${resolvedPeriod} (${resolvedTime})` : resolvedPeriod,
    );
  } else {
    contentWithVars = contentWithVars.replace(
      /\{\{DATA_AGENDAMENTO\}\}/g,
      "Conforme escala acordada",
    );
  }

  return contentWithVars;
}

function syncRenderedClauseFields(
  htmlContent: string,
  params: {
    workRegimeUpdated: boolean;
    validityUpdated: boolean;
    workRegime: string | null;
    validityMonths: number | null;
    validityDescription: string | null;
  },
): string {
  if (!params.workRegimeUpdated && !params.validityUpdated) {
    return htmlContent;
  }

  const regimeForClause =
    params.workRegime?.trim() || "regime e dias previamente acordados";
  const validityForClause =
    params.validityDescription?.trim() ||
    (params.validityMonths
      ? `${params.validityMonths} meses`
      : "prazo acordado entre as partes");

  let synced = htmlContent.replace(
    /Sendo em ([^.<]+?), em horários previamente acordados entre ambas as partes, tendo como validade o presente contrato por ([^.<]+?)\./gi,
    (_match, currentRegime: string, currentValidity: string) => {
      const nextReg = params.workRegimeUpdated
        ? regimeForClause
        : currentRegime;
      const nextVal = params.validityUpdated
        ? validityForClause
        : currentValidity;
      return `Sendo em ${nextReg}, em horários previamente acordados entre ambas as partes, tendo como validade o presente contrato por ${nextVal}.`;
    },
  );

  if (params.workRegimeUpdated) {
    const escalaLabel = params.workRegime?.trim() || "Conforme escala acordada";
    synced = synced.replace(
      /(Escala de Trabalho:\s*<\/strong>\s*|Escala de Trabalho:\*\*\s*)([^<\n]+)/gi,
      `$1${escalaLabel}`,
    );
  }

  return synced;
}

export async function createContract(data: {
  clientId: string;
  bookingId?: string;
  scheduleId?: string;
  templateId?: string;
  customContent?: string;
  serviceName?: string | null;
  serviceDetails?: string | null;
  serviceDate?: string | null;
  serviceEndDate?: string | null;
  serviceTime?: string | null;
  serviceProfessional?: string | null;
  scale?: string | null;
  extraNotes?: string | null;
  addImageClause?: boolean;
  totalValue?: number | null;
  monthlyValue?: number | null;
  dailyValue?: number | null;
  validityMonths?: number | null;
  validityDescription?: string | null;
  workRegime?: string | null;
}) {
  await requireAdminSession();

  let templateContent = data.customContent?.trim() || "";

  if (!templateContent && data.templateId) {
    const template = await prisma.contractTemplate.findUnique({
      where: { id: data.templateId },
    });
    if (!template) throw new Error("Template não encontrado.");
    templateContent = template.content;
  }

  if (!templateContent) throw new Error("Conteúdo do contrato é obrigatório.");

  const client = await prisma.client.findUnique({
    where: { id: data.clientId },
  });
  if (!client) throw new Error("Cliente não encontrado.");

  let booking = null;
  if (data.bookingId) {
    booking = await prisma.booking.findUnique({
      where: { id: data.bookingId },
      include: {
        professional: true,
        packages: { include: { service: true } },
        scheduleSlot: { include: { professional: true } },
        contract: true,
      },
    });
  }

  const calculatedPrice =
    data.totalValue ??
    (booking
      ? booking.packages.reduce((sum, p) => sum + (p.price || 0), 0) +
        (booking.transportFee || 0)
      : 0);

  const defaultBookingServiceName =
    booking?.packages.map((p) => p.name).join(" + ") || "";

  const finalServiceName =
    data.serviceName !== undefined
      ? data.serviceName?.trim() || null
      : defaultBookingServiceName || "Assessoria Materno-Infantil";

  const fullAddress = [
    client.street,
    client.number,
    client.complement,
    client.neighborhood,
    client.city,
    client.state,
  ]
    .filter(Boolean)
    .join(", ");

  const cleanValidity = data.validityDescription?.trim() || null;
  const cleanRegime = data.workRegime?.trim() || data.scale?.trim() || null;

  let resolvedDate = formatDateDisplay(data.serviceDate);
  const resolvedEndDate = formatDateDisplay(data.serviceEndDate);
  let resolvedTime = data.serviceTime?.trim() || "";
  let resolvedProf = data.serviceProfessional?.trim() || "";

  if (!isValidContractDateRange(resolvedDate, resolvedEndDate)) {
    throw new Error(
      "A data final deve ser igual ou posterior à data de início.",
    );
  }

  if (booking?.scheduleSlot) {
    if (!resolvedDate) {
      const d = new Date(booking.scheduleSlot.date);
      resolvedDate = new Intl.DateTimeFormat("pt-BR").format(d);
    }
    if (!resolvedTime && booking.scheduleSlot.startTime) {
      resolvedTime = booking.scheduleSlot.endTime
        ? `${booking.scheduleSlot.startTime} às ${booking.scheduleSlot.endTime}`
        : booking.scheduleSlot.startTime;
    }
    if (!resolvedProf) {
      resolvedProf =
        booking.scheduleSlot.professional?.name ||
        booking.professional?.name ||
        "";
    }
  }

  const finalTotalValue =
    data.totalValue !== undefined &&
    data.totalValue !== null &&
    !Number.isNaN(data.totalValue)
      ? data.totalValue
      : calculatedPrice > 0
        ? calculatedPrice
        : null;

  const finalMonthlyValue =
    data.monthlyValue !== undefined &&
    data.monthlyValue !== null &&
    !Number.isNaN(data.monthlyValue)
      ? data.monthlyValue
      : null;

  const finalDailyValue =
    data.dailyValue !== undefined &&
    data.dailyValue !== null &&
    !Number.isNaN(data.dailyValue)
      ? data.dailyValue
      : null;

  let contentWithVars = interpolateContractVariables(templateContent, {
    clientName: client.name,
    clientCpf: client.cpf,
    clientAddress: fullAddress || client.address,
    serviceName: finalServiceName,
    totalValue: finalTotalValue,
    monthlyValue: finalMonthlyValue,
    dailyValue: finalDailyValue,
    validityMonths: data.validityMonths,
    validityDescription: cleanValidity,
    workRegime: cleanRegime,
    serviceDate: resolvedDate,
    serviceEndDate: resolvedEndDate,
    serviceTime: resolvedTime,
    serviceProfessional: resolvedProf,
  });

  if (
    data.addImageClause &&
    !/Cláusula de Uso de Imagem/i.test(contentWithVars)
  ) {
    contentWithVars += IMAGE_CLAUSE_HTML;
  }

  const finalContent = data.extraNotes?.trim()
    ? `${contentWithVars}<h4>Observações Adicionais</h4><p>${data.extraNotes.trim()}</p>`
    : contentWithVars;

  // Avoid unique constraint collision if booking already had a contract
  const safeBookingId = booking && !booking.contract ? booking.id : undefined;

  const contract = await prisma.contract.create({
    data: {
      clientId: data.clientId,
      bookingId: safeBookingId,
      scheduleId: data.scheduleId || undefined,
      content: finalContent,
      serviceName: finalServiceName,
      serviceDetails: data.serviceDetails?.trim() || null,
      serviceDate: resolvedDate || null,
      serviceEndDate: resolvedEndDate || null,
      serviceTime: resolvedTime || null,
      serviceProfessional: resolvedProf || null,
      totalValue: finalTotalValue,
      monthlyValue: finalMonthlyValue,
      dailyValue: finalDailyValue,
      validityMonths: data.validityMonths ?? null,
      validityDescription: cleanValidity,
      workRegime: cleanRegime,
    },
  });

  if (client.email) {
    try {
      const { EmailService } = await import("@/domain/services/EmailService");
      const contractUrl = process.env.NEXT_PUBLIC_APP_URL
        ? `${process.env.NEXT_PUBLIC_APP_URL}/portal/contratos`
        : "https://vitababy.com.br/portal/contratos";

      await EmailService.sendContractReady(
        client.email,
        client.name,
        contractUrl,
      );
    } catch (err) {
      console.error("Erro ao enviar email do contrato:", err);
    }
  }

  revalidatePath("/admin/contratos");
  revalidatePath("/portal/contratos");
  return contract;
}

export async function updateContract(
  id: string,
  data: {
    clientId?: string;
    bookingId?: string | null;
    scheduleId?: string | null;
    templateId?: string;
    content?: string;
    serviceName?: string | null;
    serviceDetails?: string | null;
    serviceDate?: string | null;
    serviceEndDate?: string | null;
    serviceTime?: string | null;
    serviceProfessional?: string | null;
    scale?: string | null;
    extraNotes?: string | null;
    addImageClause?: boolean;
    totalValue?: number | null;
    monthlyValue?: number | null;
    dailyValue?: number | null;
    validityMonths?: number | null;
    validityDescription?: string | null;
    workRegime?: string | null;
  },
) {
  await requireAdminSession();

  const existing = await prisma.contract.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new Error("Contrato não encontrado.");
  }

  const parseSafeFloat = (
    val: number | null | undefined,
    fallback: number | null,
  ) => {
    if (val === undefined) return fallback;
    if (val === null || Number.isNaN(val)) return null;
    return val;
  };

  const nextClientId = data.clientId?.trim() || existing.clientId;
  const client = nextClientId
    ? await prisma.client.findUnique({ where: { id: nextClientId } })
    : null;

  let nextBookingId: string | null | undefined;
  if (data.bookingId !== undefined) {
    const trimmedBooking = data.bookingId?.trim() || "";
    if (!trimmedBooking) {
      nextBookingId = null;
    } else if (trimmedBooking === existing.bookingId) {
      nextBookingId = existing.bookingId;
    } else {
      const targetBooking = await prisma.booking.findUnique({
        where: { id: trimmedBooking },
        include: { contract: true },
      });
      nextBookingId =
        targetBooking &&
        (!targetBooking.contract || targetBooking.contract.id === id)
          ? targetBooking.id
          : existing.bookingId;
    }
  } else {
    nextBookingId = existing.bookingId;
  }

  const nextScheduleId =
    data.scheduleId !== undefined
      ? data.scheduleId?.trim() || null
      : existing.scheduleId;

  const nextServiceName =
    data.serviceName !== undefined
      ? data.serviceName?.trim() || null
      : existing.serviceName;

  const nextServiceDetails =
    data.serviceDetails !== undefined
      ? data.serviceDetails?.trim() || null
      : existing.serviceDetails;

  const nextServiceDate =
    data.serviceDate !== undefined
      ? formatDateDisplay(data.serviceDate) || null
      : existing.serviceDate;

  const nextServiceEndDate =
    data.serviceEndDate !== undefined
      ? formatDateDisplay(data.serviceEndDate) || null
      : existing.serviceEndDate;

  if (!isValidContractDateRange(nextServiceDate, nextServiceEndDate)) {
    throw new Error(
      "A data final deve ser igual ou posterior à data de início.",
    );
  }

  const nextServiceTime =
    data.serviceTime !== undefined
      ? data.serviceTime?.trim() || null
      : existing.serviceTime;

  const nextServiceProfessional =
    data.serviceProfessional !== undefined
      ? data.serviceProfessional?.trim() || null
      : existing.serviceProfessional;

  const nextTotalValue = parseSafeFloat(data.totalValue, existing.totalValue);
  const nextMonthlyValue = parseSafeFloat(
    data.monthlyValue,
    existing.monthlyValue,
  );
  const nextDailyValue = parseSafeFloat(data.dailyValue, existing.dailyValue);

  const nextValidityMonths =
    data.validityMonths !== undefined
      ? data.validityMonths
      : existing.validityMonths;

  const nextValidityDescription =
    data.validityDescription !== undefined
      ? data.validityDescription?.trim() || null
      : existing.validityDescription;

  const nextWorkRegime =
    data.workRegime !== undefined
      ? data.workRegime?.trim() || data.scale?.trim() || null
      : data.scale?.trim()
        ? data.scale.trim()
        : existing.workRegime;

  let baseContent =
    data.content !== undefined ? data.content : existing.content;

  if (!baseContent.trim() && data.templateId) {
    const tmpl = await prisma.contractTemplate.findUnique({
      where: { id: data.templateId },
    });
    if (tmpl) {
      baseContent = tmpl.content;
    }
  }

  const fullAddress = client
    ? [
        client.street,
        client.number,
        client.complement,
        client.neighborhood,
        client.city,
        client.state,
      ]
        .filter(Boolean)
        .join(", ") ||
      client.address ||
      ""
    : "";

  if (/\{\{[A-Z_]+\}\}/.test(baseContent)) {
    baseContent = interpolateContractVariables(baseContent, {
      clientName: client?.name,
      clientCpf: client?.cpf,
      clientAddress: fullAddress,
      serviceName: nextServiceName,
      totalValue: nextTotalValue,
      monthlyValue: nextMonthlyValue,
      dailyValue: nextDailyValue,
      validityMonths: nextValidityMonths,
      validityDescription: nextValidityDescription,
      workRegime: nextWorkRegime,
      serviceDate: nextServiceDate,
      serviceEndDate: nextServiceEndDate,
      serviceTime: nextServiceTime,
      serviceProfessional: nextServiceProfessional,
    });
  } else {
    baseContent = syncRenderedClauseFields(baseContent, {
      workRegimeUpdated:
        data.workRegime !== undefined || Boolean(data.scale?.trim()),
      validityUpdated: data.validityDescription !== undefined,
      workRegime: nextWorkRegime,
      validityMonths: nextValidityMonths,
      validityDescription: nextValidityDescription,
    });
  }

  if (data.addImageClause !== undefined) {
    const hasImageClause = /Cláusula de Uso de Imagem/i.test(baseContent);
    if (data.addImageClause && !hasImageClause) {
      baseContent += IMAGE_CLAUSE_HTML;
    } else if (!data.addImageClause && hasImageClause) {
      baseContent = baseContent.replace(
        /<h[234][^>]*>\s*Cláusula de Uso de Imagem\s*<\/h[234]>\s*<p>[\s\S]*?<\/p>/gi,
        "",
      );
    }
  }

  if (data.extraNotes?.trim()) {
    baseContent = `${baseContent}<h4>Observações Adicionais</h4><p>${data.extraNotes.trim()}</p>`;
  }

  const updated = await prisma.contract.update({
    where: { id },
    data: {
      clientId: nextClientId,
      bookingId: nextBookingId,
      scheduleId: nextScheduleId,
      content: baseContent,
      serviceName: nextServiceName,
      serviceDetails: nextServiceDetails,
      serviceDate: nextServiceDate,
      serviceEndDate: nextServiceEndDate,
      serviceTime: nextServiceTime,
      serviceProfessional: nextServiceProfessional,
      totalValue: nextTotalValue,
      monthlyValue: nextMonthlyValue,
      dailyValue: nextDailyValue,
      validityMonths: nextValidityMonths,
      validityDescription: nextValidityDescription,
      workRegime: nextWorkRegime,
    },
  });

  revalidatePath("/admin/contratos");
  revalidatePath(`/contrato/${id}`);
  revalidatePath("/portal/contratos");
  if (existing.signToken) {
    revalidatePath(`/assinar/${existing.signToken}`);
  }
  return updated;
}

export async function deleteContract(id: string) {
  await requireAdminSession();
  const existing = await prisma.contract.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new Error("Contrato não encontrado.");
  }

  await prisma.contract.delete({
    where: { id },
  });

  revalidatePath("/admin/contratos");
}

export async function getContracts() {
  return await prisma.contract.findMany({
    include: {
      client: true,
      schedule: {
        include: { client: true },
      },
      booking: {
        include: {
          client: true,
          professional: true,
          packages: { include: { service: true } },
          scheduleSlot: { include: { professional: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function generateSignLink(contractId: string) {
  await requireAdminSession();
  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true,
      signedByClient: true,
      signToken: true,
      signTokenExpiresAt: true,
    },
  });

  if (!contract) {
    throw new Error("Contrato não encontrado.");
  }

  if (contract.signedByClient) {
    throw new Error("Este contrato já foi assinado pelo cliente.");
  }

  const crypto = await import("node:crypto");
  const token = crypto.randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12 horas de validade

  await prisma.contract.update({
    where: { id: contractId },
    data: {
      signToken: token,
      signTokenExpiresAt: expiresAt,
    },
  });

  revalidatePath("/admin/contratos");
  return { success: true, token, expiresAt };
}
