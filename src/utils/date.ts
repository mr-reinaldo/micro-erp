/**
 * Utilitários para manipulação e formatação de datas.
 * Todas as datas persistidas no banco utilizam strings ISO 8601 em UTC.
 */

/**
 * Retorna o timestamp atual em formato ISO 8601 UTC com milissegundos.
 */
export function nowISO(): string {
  return new Date().toISOString();
}

/**
 * Retorna a data atual no formato YYYY-MM-DD.
 */
export function todayYMD(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * Formata uma data ISO ou Date para o padrão brasileiro (DD/MM/AAAA).
 */
export function formatDateBR(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR');
}

/**
 * Formata uma data ISO ou Date para o padrão brasileiro com horário (DD/MM/AAAA HH:mm).
 */
export function formatDateTimeBR(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return '';
  return `${date.toLocaleDateString('pt-BR')} ${date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

/**
 * Adiciona um número de dias a uma data e retorna em formato ISO 8601.
 */
export function addDays(baseDate: string | Date, days: number): string {
  const date = typeof baseDate === 'string' ? new Date(baseDate) : new Date(baseDate.getTime());
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

/**
 * Retorna o timestamp ISO do início do dia em UTC.
 */
export function startOfDayISO(dateInput?: string | Date): string {
  const d = dateInput ? (typeof dateInput === 'string' ? new Date(dateInput) : dateInput) : new Date();
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  return start.toISOString();
}

/**
 * Retorna o timestamp ISO do fim do dia em UTC.
 */
export function endOfDayISO(dateInput?: string | Date): string {
  const d = dateInput ? (typeof dateInput === 'string' ? new Date(dateInput) : dateInput) : new Date();
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}
