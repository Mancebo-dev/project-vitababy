/**
 * Normaliza uma string de data (YYYY-MM-DD ou DD/MM/YYYY) para exibição em DD/MM/YYYY.
 */
export function formatContractDateDisplay(rawDate?: string | null): string {
  if (!rawDate) return "";
  const trimmed = rawDate.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-");
    return `${d}/${m}/${y}`;
  }
  return trimmed;
}

/**
 * Converte YYYY-MM-DD ou DD/MM/YYYY em chave comparável YYYY-MM-DD.
 * Retorna null se o formato não for reconhecido.
 */
export function toComparableDateKey(rawDate?: string | null): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    const [d, m, y] = trimmed.split("/");
    return `${y}-${m}-${d}`;
  }
  return null;
}

/**
 * Formata o período de atendimento (data de início e data final opcional).
 */
export function formatServicePeriod(
  startDate?: string | null,
  endDate?: string | null,
): string {
  const start = formatContractDateDisplay(startDate);
  const end = formatContractDateDisplay(endDate);

  if (start && end && end !== start) {
    return `${start} a ${end}`;
  }
  if (start) {
    return start;
  }
  if (end) {
    return `Até ${end}`;
  }
  return "";
}

/**
 * Valida se a data final é igual ou posterior à data de início (quando ambas forem informadas).
 */
export function isValidContractDateRange(
  startDate?: string | null,
  endDate?: string | null,
): boolean {
  const startKey = toComparableDateKey(startDate);
  const endKey = toComparableDateKey(endDate);
  if (!startKey || !endKey) return true;
  return endKey >= startKey;
}
