/**
 * Utilitários para formatação e validação de números de telefone brasileiros.
 */

/**
 * Remove caracteres não numéricos de uma string de telefone.
 */
export function cleanPhone(telefone: string | null | undefined): string {
  if (!telefone) return '';
  return telefone.replace(/\D/g, '');
}

/**
 * Valida se um número de telefone tem 10 (fixo) ou 11 (celular com 9) dígitos.
 */
export function isValidPhone(telefone: string | null | undefined): boolean {
  const limpo = cleanPhone(telefone);
  if (limpo.length !== 10 && limpo.length !== 11) return false;

  // Validação simples de DDD (11 a 99)
  const ddd = parseInt(limpo.substring(0, 2), 10);
  if (ddd < 11 || ddd > 99) return false;

  // Celulares com 11 dígitos no Brasil iniciam com o dígito 9 após o DDD
  if (limpo.length === 11 && limpo.charAt(2) !== '9') {
    return false;
  }

  return true;
}

/**
 * Formata um telefone nos padrões (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.
 */
export function formatPhone(telefone: string | null | undefined): string {
  const limpo = cleanPhone(telefone);
  if (limpo.length === 11) {
    return limpo.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  }
  if (limpo.length === 10) {
    return limpo.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  }
  return limpo;
}
