/**
 * Utilitários para formatação e exportação de relatórios em CSV
 * compatíveis com Microsoft Excel e Google Sheets (com suporte a UTF-8 BOM e pontuação pt-BR).
 */

const CSV_FORMULA_PREFIX_REGEX = /^(?:\s*[=+\-@]|[\t\r])/;

/**
 * Escapa valores para o padrão CSV (RFC 4180) e neutraliza payloads
 * de CSV Formula / DDE Injection ao abrir em planilhas (Excel, Sheets, Calc).
 */
function escapeCSV(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? String(valor) : '0';
  }
  const raw = String(valor);
  const str = CSV_FORMULA_PREFIX_REGEX.test(raw) ? `'${raw}` : raw;
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Converte centavos inteiros para string decimal formatada (ex: 1250 -> "12,50")
 */
function formatCentavosParaDecimal(centavos: number): string {
  const num = (centavos / 100).toFixed(2);
  return num.replace('.', ',');
}

export interface CsvVendaItem {
  codigoRegistro?: string | null;
  createdAt: string;
  clienteNome?: string | null;
  meioPagamentoNome?: string | null;
  valorTotalCentavos: number;
  taxaMaquininhaCentavos: number;
  valorLiquidoCentavos: number;
  status: string;
}

/**
 * Gera CSV de Vendas
 */
export function gerarCsvVendas(vendas: CsvVendaItem[]): string {
  const cabecalhos = [
    'Código',
    'Data/Hora',
    'Cliente',
    'Forma de Pagamento',
    'Valor Bruto (R$)',
    'Taxa (R$)',
    'Valor Líquido (R$)',
    'Status',
  ];

  const linhas = vendas.map((v) => [
    escapeCSV(v.codigoRegistro || ''),
    escapeCSV(v.createdAt),
    escapeCSV(v.clienteNome || 'Consumidor'),
    escapeCSV(v.meioPagamentoNome || ''),
    formatCentavosParaDecimal(v.valorTotalCentavos),
    formatCentavosParaDecimal(v.taxaMaquininhaCentavos),
    formatCentavosParaDecimal(v.valorLiquidoCentavos),
    escapeCSV(v.status),
  ]);

  return '\uFEFF' + [cabecalhos.join(';'), ...linhas.map((l) => l.join(';'))].join('\n');
}

export interface CsvLivroCaixaItem {
  id: number;
  dataLancamento: string;
  tipo: string;
  origem: string;
  descricao: string;
  valorBrutoCentavos: number;
  taxaCentavos: number;
  valorLiquidoCentavos: number;
}

/**
 * Gera CSV do Livro-Caixa
 */
export function gerarCsvLivroCaixa(lancamentos: CsvLivroCaixaItem[]): string {
  const cabecalhos = [
    'ID',
    'Data/Hora',
    'Tipo',
    'Origem',
    'Descrição',
    'Valor Bruto (R$)',
    'Taxa (R$)',
    'Valor Líquido (R$)',
  ];

  const linhas = lancamentos.map((l) => [
    escapeCSV(l.id),
    escapeCSV(l.dataLancamento),
    escapeCSV(l.tipo),
    escapeCSV(l.origem),
    escapeCSV(l.descricao),
    formatCentavosParaDecimal(l.valorBrutoCentavos),
    formatCentavosParaDecimal(l.taxaCentavos),
    formatCentavosParaDecimal(l.valorLiquidoCentavos),
  ]);

  return '\uFEFF' + [cabecalhos.join(';'), ...linhas.map((l) => l.join(';'))].join('\n');
}

export interface CsvEstoqueItem {
  nome: string;
  codigoBarras?: string | null;
  categoriaNome?: string | null;
  estoqueAtual: number;
  unidadeMedida: string;
  precoCustoCentavos: number;
  precoVendaCentavos: number;
}

/**
 * Gera CSV de Posição de Estoque
 */
export function gerarCsvEstoque(produtos: CsvEstoqueItem[]): string {
  const cabecalhos = [
    'Produto',
    'Código de Barras',
    'Categoria',
    'Estoque Atual',
    'Unidade',
    'Preço Custo (R$)',
    'Preço Venda (R$)',
  ];

  const linhas = produtos.map((p) => [
    escapeCSV(p.nome),
    escapeCSV(p.codigoBarras || ''),
    escapeCSV(p.categoriaNome || 'Geral'),
    escapeCSV(String(p.estoqueAtual).replace('.', ',')),
    escapeCSV(p.unidadeMedida),
    formatCentavosParaDecimal(p.precoCustoCentavos),
    formatCentavosParaDecimal(p.precoVendaCentavos),
  ]);

  return '\uFEFF' + [cabecalhos.join(';'), ...linhas.map((l) => l.join(';'))].join('\n');
}
