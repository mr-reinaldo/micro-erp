/**
 * Utilitários para manipulação e formatação de datas.
 * Todas as datas completas persistidas no banco utilizam strings ISO 8601 em UTC,
 * e datas puras de vencimento utilizam YYYY-MM-DD.
 */

export type FiltroPeriodo = 'HOJE' | '7D' | 'MES' | 'TUDO';

/**
 * Retorna o timestamp atual em formato ISO 8601 UTC com milissegundos.
 */
export function nowISO(): string {
  return new Date().toISOString();
}

/**
 * Retorna a data local atual no formato YYYY-MM-DD (evitando salto de dia em UTC-3 à noite).
 */
export function todayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formata uma data ISO, YYYY-MM-DD ou Date para o padrão brasileiro (DD/MM/AAAA).
 * Strings puras YYYY-MM-DD são formatadas diretamente sem deslocamento de fuso horário.
 */
export function formatDateBR(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '';
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymdMatch) {
      return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
    }
    const date = new Date(trimmed);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('pt-BR');
  }
  if (isNaN(dateInput.getTime())) return '';
  return dateInput.toLocaleDateString('pt-BR');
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
 * Adiciona um número de dias a uma data e retorna em formato ISO 8601 (ou YYYY-MM-DD se a entrada for YYYY-MM-DD).
 */
export function addDays(baseDate: string | Date, days: number): string {
  if (typeof baseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(baseDate.trim())) {
    const [y, m, d] = baseDate.trim().split('-').map(Number);
    const localDate = new Date(y, m - 1, d + days, 12, 0, 0);
    const ry = localDate.getFullYear();
    const rm = String(localDate.getMonth() + 1).padStart(2, '0');
    const rd = String(localDate.getDate()).padStart(2, '0');
    return `${ry}-${rm}-${rd}`;
  }
  const date = typeof baseDate === 'string' ? new Date(baseDate) : new Date(baseDate.getTime());
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

/**
 * Retorna o timestamp ISO do início do dia.
 */
export function startOfDayISO(dateInput?: string | Date): string {
  const d = dateInput ? (typeof dateInput === 'string' ? new Date(dateInput) : dateInput) : new Date();
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  return start.toISOString();
}

/**
 * Retorna o timestamp ISO do fim do dia.
 */
export function endOfDayISO(dateInput?: string | Date): string {
  const d = dateInput ? (typeof dateInput === 'string' ? new Date(dateInput) : dateInput) : new Date();
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}

/**
 * Aplica máscara DD/MM/AAAA em dígitos digitados pelo usuário.
 */
export function maskDateBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Converte uma string DD/MM/AAAA válida para YYYY-MM-DD (ou retorna null se inválida).
 */
export function parseBRDateToYMD(brDate: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(brDate.trim());
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Adiciona meses a uma data YYYY-MM-DD preservando o fim do mês com segurança
 * (ex.: 2026-01-31 + 1 mês -> 2026-02-28).
 */
export function addMonthsYMD(ymdInput: string, months = 1): string {
  const clean = ymdInput.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) {
    return addDays(clean, months * 30).slice(0, 10);
  }
  const year = parseInt(match[1], 10);
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);

  const targetMonthTotal = year * 12 + monthIdx + months;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;

  const maxDaysInTarget = new Date(targetYear, targetMonth + 1, 0).getDate();
  const safeDay = Math.min(day, maxDaysInTarget);

  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

/**
 * Calcula dataInicio e dataFim ISO para filtros analíticos (Hoje, 7 dias, Mês atual ou Tudo).
 */
export function getPeriodRangeISO(periodo: FiltroPeriodo): { dataInicio?: string; dataFim?: string } {
  if (periodo === 'TUDO') return {};
  const agora = new Date();
  const fim = endOfDayISO(agora);

  if (periodo === 'HOJE') {
    return { dataInicio: startOfDayISO(agora), dataFim: fim };
  }
  if (periodo === '7D') {
    const seteDiasAtras = new Date(agora);
    seteDiasAtras.setDate(seteDiasAtras.getDate() - 6);
    return { dataInicio: startOfDayISO(seteDiasAtras), dataFim: fim };
  }
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
  return { dataInicio: startOfDayISO(inicioMes), dataFim: fim };
}
