/**
 * Tokens da marca micro-erp ("Tinta & Brasa").
 * Combine com `src/constants/theme.ts` do template: use `brand.light` / `brand.dark`
 * como base das cores de destaque, superfície e texto.
 */
export const palette = {
  /** Verde-petróleo da marca (ação principal). */
  primary: '#0F6B73',
  /** Fundo mais profundo — splash, cabeçalhos escuros. */
  primaryDeep: '#06252B',
  /** Destaque "brasa" — usar com parcimônia (alertas positivos, CTA secundário, a "conta" dos ícones). */
  accent: '#FF7043',
  /** Marfim — texto e ícones sobre fundo escuro. */
  ivory: '#FFF4DC',
  /** Tinta — texto e ícones sobre fundo claro. */
  ink: '#0B1B1E',
} as const;

export const brand = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F7F7',
    text: palette.ink,
    textMuted: '#4B5E62',
    tint: palette.primary,
    accent: palette.accent,
    icon: palette.ink,
    border: '#D6E2E4',
  },
  dark: {
    background: '#041417',
    surface: '#0A2A30',
    text: palette.ivory,
    textMuted: '#9FB7BB',
    tint: '#2DB7C2',
    accent: palette.accent,
    icon: palette.ivory,
    border: '#14444C',
  },
} as const;

/** Gradiente do tile/ícone do app (use com expo-linear-gradient ou Skia, se desejar). */
export const brandGradient = [palette.primary, palette.primaryDeep] as const;

/**
 * Mapa módulo → ícone, alinhado ao guia do projeto (seção 8 e tabelas da seção 6).
 * Use com `<AppIcon name={moduleIcons.estoque} />`.
 */
export const moduleIcons = {
  dashboard: 'painel',
  pdv: 'pdv',
  vendas: 'venda',
  ordemServico: 'ordem-servico',
  orcamento: 'orcamento',
  livroCaixa: 'livro-caixa',
  estoque: 'estoque',
  kardex: 'kardex',
  estoqueCritico: 'estoque-critico',
  financeiro: 'financeiro',
  fiado: 'fiado',
  contasReceber: 'contas-receber',
  contasPagar: 'contas-pagar',
  clientes: 'clientes',
  fornecedores: 'fornecedores',
  produtos: 'produtos',
  servicos: 'servicos',
  categorias: 'categorias',
  meiosPagamento: 'meios-pagamento',
  scanner: 'scanner',
  backup: 'backup',
  restaurar: 'restaurar',
  biometria: 'biometria',
  protecaoTela: 'protecao-tela',
  lgpd: 'privacidade',
  consentimento: 'consentimento',
  auditoria: 'auditoria',
  configuracoes: 'configuracoes',
  bancoCifrado: 'cofre',
  offline: 'offline',
  entradaCaixa: 'entrada',
  saidaCaixa: 'saida',
  estorno: 'estorno',
  taxas: 'taxas',
  garantia: 'garantia',
  compra: 'compra',
  vencimentos: 'vencimentos',
  notificacoes: 'notificacoes',
} as const;
