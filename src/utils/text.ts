/**
 * Utilitários de texto para busca tolerante a acentos (Postel).
 */

export function normalizarTextoBusca(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
