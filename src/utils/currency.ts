/**
 * Utilitários para cálculos monetários e precisão contábil.
 *
 * REGRA CRÍTICA:
 * Nunca armazene ou calcule dinheiro com ponto flutuante (float/double).
 * Todos os valores monetários são expressos como inteiros em CENTAVOS (R$ 10,50 = 1050).
 * Taxas são expressas em basis points (bps), onde 100 bps = 1,00% (ex: 3,49% = 349).
 */

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Converte um valor em centavos inteiros para uma string formatada em Real (ex: 15000 -> "R$ 150,00").
 */
export function formatCentavosToBRL(centavos: number | null | undefined): string {
  if (centavos == null || isNaN(centavos)) {
    return BRL_FORMATTER.format(0);
  }
  return BRL_FORMATTER.format(centavos / 100);
}

/**
 * Converte uma entrada de texto (ex: "150,50", "R$ 1.500,00" ou "150") para centavos inteiros.
 */
export function parseBRLToCentavos(valor: string | number | null | undefined): number {
  if (valor == null) return 0;
  if (typeof valor === 'number') {
    return Math.round(valor * 100);
  }

  const textoLimpo = valor.trim().replace(/[R$\s]/g, '');
  if (!textoLimpo.includes(',') && /^-?\d+\.\d{1,2}$/.test(textoLimpo)) {
    const num = parseFloat(textoLimpo);
    return isNaN(num) ? 0 : Math.round(num * 100);
  }

  // Remove caracteres que não sejam dígitos, sinal negativo ou vírgula/ponto
  const limpo = valor.trim().replace(/[^\d,-]/g, '').replace(',', '.');
  const numero = parseFloat(limpo);

  if (isNaN(numero)) {
    return 0;
  }

  return Math.round(numero * 100);
}

/**
 * Calcula a taxa percentual em basis points sobre um valor em centavos.
 * @param valorCentavos Valor base em centavos.
 * @param taxaBps Taxa em basis points (100 bps = 1,00%).
 * @returns Desconto/taxa calculada em centavos inteiros (arredondado).
 */
export function calcularTaxaBps(valorCentavos: number, taxaBps: number): number {
  if (valorCentavos <= 0 || taxaBps <= 0) return 0;
  return Math.round((valorCentavos * taxaBps) / 10000);
}

/**
 * Calcula o valor líquido após desconto da taxa percentual da maquininha e taxa fixa.
 */
export function calcularValorLiquido(
  valorCentavos: number,
  taxaPercentualBps: number = 0,
  taxaFixaCentavos: number = 0,
): number {
  const taxaPercentual = calcularTaxaBps(valorCentavos, taxaPercentualBps);
  const liquido = valorCentavos - taxaPercentual - taxaFixaCentavos;
  return Math.max(0, liquido);
}

/**
 * Converte uma taxa em percentual decimal/string para basis points (ex: 3.49 -> 349).
 */
export function percentualToBps(percentual: number | string): number {
  const num = typeof percentual === 'string' ? parseFloat(percentual.replace(',', '.')) : percentual;
  if (isNaN(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

/**
 * Converte basis points para percentual formatado (ex: 349 -> "3,49%").
 */
export function formatBpsToPercentual(taxaBps: number | null | undefined): string {
  if (taxaBps == null || isNaN(taxaBps)) return '0,00%';
  const valor = (taxaBps / 100).toFixed(2).replace('.', ',');
  return `${valor}%`;
}

/**
 * Calcula a margem de lucro em basis points a partir do preço de custo e preço de venda.
 */
export function calcularMargemLucroBps(custoCentavos: number, vendaCentavos: number): number {
  if (custoCentavos <= 0 || vendaCentavos <= custoCentavos) return 0;
  const lucro = vendaCentavos - custoCentavos;
  return Math.round((lucro / custoCentavos) * 10000);
}
