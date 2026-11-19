/**
 * Utilitários para validação e formatação de documentos brasileiros (CPF e CNPJ).
 */

/**
 * Remove todos os caracteres não numéricos de um documento.
 */
export function cleanDocument(documento: string | null | undefined): string {
  if (!documento) return '';
  return documento.replace(/\D/g, '');
}

/**
 * Valida se uma string é um CPF válido através do algoritmo de dígito verificador.
 */
export function isValidCPF(cpf: string | null | undefined): boolean {
  const limpo = cleanDocument(cpf);
  if (limpo.length !== 11) return false;

  // Rejeita sequências de números iguais conhecidas (ex: 111.111.111-11)
  if (/^(\d)\1{10}$/.test(limpo)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += parseInt(limpo.charAt(i), 10) * (10 - i);
  }
  let resto = 11 - (soma % 11);
  let digito1 = resto >= 10 ? 0 : resto;
  if (digito1 !== parseInt(limpo.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += parseInt(limpo.charAt(i), 10) * (11 - i);
  }
  resto = 11 - (soma % 11);
  let digito2 = resto >= 10 ? 0 : resto;
  return digito2 === parseInt(limpo.charAt(10), 10);
}

/**
 * Valida se uma string é um CNPJ válido através do algoritmo de dígitos verificadores.
 */
export function isValidCNPJ(cnpj: string | null | undefined): boolean {
  const limpo = cleanDocument(cnpj);
  if (limpo.length !== 14) return false;

  // Rejeita sequências de números iguais
  if (/^(\d)\1{13}$/.test(limpo)) return false;

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let soma = 0;
  for (let i = 0; i < 12; i++) {
    soma += parseInt(limpo.charAt(i), 10) * pesos1[i];
  }
  let resto = soma % 11;
  let digito1 = resto < 2 ? 0 : 11 - resto;
  if (digito1 !== parseInt(limpo.charAt(12), 10)) return false;

  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  soma = 0;
  for (let i = 0; i < 13; i++) {
    soma += parseInt(limpo.charAt(i), 10) * pesos2[i];
  }
  resto = soma % 11;
  let digito2 = resto < 2 ? 0 : 11 - resto;
  return digito2 === parseInt(limpo.charAt(13), 10);
}

/**
 * Valida se o documento informado é um CPF ou CNPJ válido.
 */
export function isValidDocument(doc: string | null | undefined): boolean {
  const limpo = cleanDocument(doc);
  if (limpo.length === 11) return isValidCPF(limpo);
  if (limpo.length === 14) return isValidCNPJ(limpo);
  return false;
}

/**
 * Retorna o tipo de pessoa com base na quantidade de dígitos ('F' = Física / 'J' = Jurídica).
 */
export function getDocumentType(doc: string | null | undefined): 'F' | 'J' | null {
  const limpo = cleanDocument(doc);
  if (limpo.length === 11) return 'F';
  if (limpo.length === 14) return 'J';
  return null;
}

/**
 * Formata um CPF no padrão 000.000.000-00.
 */
export function formatCPF(cpf: string | null | undefined): string {
  const limpo = cleanDocument(cpf);
  if (limpo.length !== 11) return limpo;
  return limpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

/**
 * Formata um CNPJ no padrão 00.000.000/0000-00.
 */
export function formatCNPJ(cnpj: string | null | undefined): string {
  const limpo = cleanDocument(cnpj);
  if (limpo.length !== 14) return limpo;
  return limpo.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
}

/**
 * Formata qualquer documento (CPF ou CNPJ) com máscara padrão.
 */
export function formatDocument(doc: string | null | undefined): string {
  const limpo = cleanDocument(doc);
  if (limpo.length === 11) return formatCPF(limpo);
  if (limpo.length === 14) return formatCNPJ(limpo);
  return limpo;
}
