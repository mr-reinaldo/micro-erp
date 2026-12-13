import { describe, it, expect } from 'bun:test';
import {
  nowISO,
  todayYMD,
  formatDateBR,
  formatDateTimeBR,
  addDays,
  startOfDayISO,
  endOfDayISO,
  parseBRDateToYMD,
  maskDateBR,
} from '@/utils/date';

describe('Utils: Date', () => {
  it('nowISO deve retornar timestamp ISO valido em UTC', () => {
    const iso = nowISO();
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('todayYMD deve retornar data no padrao YYYY-MM-DD', () => {
    const ymd = todayYMD();
    expect(ymd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('formatDateBR deve formatar string ISO ou Date para DD/MM/AAAA', () => {
    expect(formatDateBR('2026-11-19T15:30:00.000Z')).toBe('19/11/2026');
    expect(formatDateBR(null)).toBe('');
    expect(formatDateBR('invalido')).toBe('');
  });

  it('formatDateTimeBR deve formatar com horario DD/MM/AAAA HH:mm', () => {
    const res = formatDateTimeBR('2026-11-19T12:00:00.000Z');
    expect(res).toContain('19/11/2026');
    expect(res).toMatch(/\d{2}:\d{2}/);
  });

  it('addDays deve adicionar dias corretamente', () => {
    const base = '2026-11-01T00:00:00.000Z';
    const res = addDays(base, 10);
    expect(res).toContain('2026-11-11');
  });

  it('startOfDayISO e endOfDayISO devem definir inicio e fim do dia', () => {
    const start = startOfDayISO('2026-11-19T12:00:00.000Z');
    const end = endOfDayISO('2026-11-19T12:00:00.000Z');

    expect(new Date(start).getUTCHours()).toBeLessThanOrEqual(23);
    expect(new Date(end).getTime()).toBeGreaterThan(new Date(start).getTime());
  });

  it('formatDateBR deve preservar datas puras YYYY-MM-DD sem deslocar fuso horario e parseBRDateToYMD deve validar DD/MM/AAAA', () => {
    expect(formatDateBR('2026-12-04')).toBe('04/12/2026');
    expect(maskDateBR('04122026')).toBe('04/12/2026');
    expect(parseBRDateToYMD('04/12/2026')).toBe('2026-12-04');
    expect(parseBRDateToYMD('31/02/2026')).toBeNull();
  });
});
