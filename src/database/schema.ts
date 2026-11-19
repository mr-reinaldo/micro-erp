import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { relations, sql } from 'drizzle-orm';

// ============================================================================
// Enums — valores válidos (usados no schema + app layer)
// ============================================================================

export const TIPO_CATEGORIA = ['PRODUTO', 'SERVICO', 'DESPESA', 'RECEITA'] as const;
export const TIPO_PAGAMENTO = ['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO', 'FIADO', 'OUTRO'] as const;
export const UNIDADE_MEDIDA = ['UN', 'KG', 'G', 'L', 'ML', 'M', 'CX', 'PCT'] as const;
export const TIPO_OPERACAO = ['VENDA', 'SERVICO', 'MISTO'] as const;
export const STATUS_REGISTRO = ['ORCAMENTO', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO'] as const;
export const TIPO_ITEM = ['PRODUTO', 'SERVICO'] as const;
export const TIPO_MOVIMENTO = [
  'ENTRADA_COMPRA',
  'SAIDA_VENDA',
  'AJUSTE_POSITIVO',
  'AJUSTE_NEGATIVO',
  'ESTORNO',
] as const;
export const STATUS_CONTA_RECEBER = ['ABERTO', 'PARCIAL', 'PAGO', 'CANCELADO'] as const;
export const STATUS_CONTA_PAGAR = ['ABERTO', 'PAGO', 'CANCELADO'] as const;
export const TIPO_CAIXA = ['ENTRADA', 'SAIDA'] as const;
export const ORIGEM_CAIXA = [
  'VENDA_AVISTA',
  'RECEBIMENTO_FIADO',
  'PAGAMENTO_CONTA',
  'DESPESA_AVULSA',
  'APORTE',
  'SANGRIA',
] as const;
export const ACAO_AUDIT = ['INSERT', 'UPDATE', 'DELETE', 'EXPORT'] as const;

// Default SQL para timestamps ISO 8601 com milissegundos em UTC
const TS_DEFAULT = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

// ============================================================================
// 1. CATEGORIAS (Produtos, Serviços e Despesas/Receitas)
// ============================================================================

export const categorias = sqliteTable('categorias', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  tipo: text('tipo', { enum: TIPO_CATEGORIA }).notNull(),
  corHex: text('cor_hex').default('#64748B'),
  icone: text('icone'),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const categoriasRelations = relations(categorias, ({ many }) => ({
  produtos: many(produtos),
  servicos: many(servicos),
  contasPagar: many(contasPagar),
  livrosCaixa: many(livroCaixa),
}));

// ============================================================================
// 2. MEIOS DE PAGAMENTO E TAXAS DA MAQUININHA
// ============================================================================

export const meiosPagamento = sqliteTable('meios_pagamento', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  tipo: text('tipo', { enum: TIPO_PAGAMENTO }).notNull(),
  taxaPercentualBps: integer('taxa_percentual_bps').notNull().default(0),
  taxaFixaCentavos: integer('taxa_fixa_centavos').notNull().default(0),
  prazoRecebimentoDias: integer('prazo_recebimento_dias').notNull().default(0),
  permiteParcelamento: integer('permite_parcelamento', { mode: 'boolean' }).notNull().default(false),
  ativo: integer('ativo', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const meiosPagamentoRelations = relations(meiosPagamento, ({ many }) => ({
  registros: many(registrosVendaOs),
  livrosCaixa: many(livroCaixa),
}));

// ============================================================================
// 3. CLIENTES (CRM & Controle de Fiado)
// ============================================================================

export const clientes = sqliteTable('clientes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  apelido: text('apelido'),
  telefone: text('telefone'),
  documento: text('documento'),
  endereco: text('endereco'),
  limiteFiadoCentavos: integer('limite_fiado_centavos').notNull().default(0),
  observacoes: text('observacoes'),
  /** LGPD — Registro de quando o titular consentiu a coleta de dados pessoais */
  consentimentoLgpdEm: text('consentimento_lgpd_em'),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const clientesRelations = relations(clientes, ({ many }) => ({
  registros: many(registrosVendaOs),
  contasReceber: many(contasReceber),
}));

// ============================================================================
// 4. FORNECEDORES
// ============================================================================

export const fornecedores = sqliteTable('fornecedores', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  contatoNome: text('contato_nome'),
  telefone: text('telefone'),
  documento: text('documento'),
  chavePix: text('chave_pix'),
  observacoes: text('observacoes'),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const fornecedoresRelations = relations(fornecedores, ({ many }) => ({
  produtos: many(produtos),
  movimentacoesEstoque: many(movimentacoesEstoque),
  contasPagar: many(contasPagar),
}));

// ============================================================================
// 5. PRODUTOS (Catálogo + Estoque + Código Automático + Código de Barras)
// ============================================================================

export const produtos = sqliteTable('produtos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  codigoInterno: text('codigo_interno').unique(),
  codigoBarras: text('codigo_barras'),
  nome: text('nome').notNull(),
  descricao: text('descricao'),
  categoriaId: integer('categoria_id').references(() => categorias.id, { onDelete: 'set null' }),
  fornecedorPadraoId: integer('fornecedor_padrao_id').references(() => fornecedores.id, {
    onDelete: 'set null',
  }),
  unidadeMedida: text('unidade_medida', { enum: UNIDADE_MEDIDA }).notNull().default('UN'),
  precoCustoCentavos: integer('preco_custo_centavos').notNull().default(0),
  precoVendaCentavos: integer('preco_venda_centavos').notNull(),
  estoqueAtual: real('estoque_atual').notNull().default(0),
  estoqueMinimo: real('estoque_minimo').notNull().default(0),
  controlarEstoque: integer('controlar_estoque', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const produtosRelations = relations(produtos, ({ one, many }) => ({
  categoria: one(categorias, {
    fields: [produtos.categoriaId],
    references: [categorias.id],
  }),
  fornecedorPadrao: one(fornecedores, {
    fields: [produtos.fornecedorPadraoId],
    references: [fornecedores.id],
  }),
  itensVenda: many(registrosItens),
  movimentacoes: many(movimentacoesEstoque),
}));

// ============================================================================
// 6. SERVIÇOS (Catálogo de Mão de Obra)
// ============================================================================

export const servicos = sqliteTable('servicos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  codigoInterno: text('codigo_interno').unique(),
  nome: text('nome').notNull(),
  descricao: text('descricao'),
  categoriaId: integer('categoria_id').references(() => categorias.id, { onDelete: 'set null' }),
  valorPadraoCentavos: integer('valor_padrao_centavos').notNull().default(0),
  custoEstimadoCentavos: integer('custo_estimado_centavos').notNull().default(0),
  garantiaDias: integer('garantia_dias').notNull().default(0),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const servicosRelations = relations(servicos, ({ one, many }) => ({
  categoria: one(categorias, {
    fields: [servicos.categoriaId],
    references: [categorias.id],
  }),
  itensVenda: many(registrosItens),
}));

// ============================================================================
// 7. VENDAS E ORDENS DE SERVIÇO (Cabeçalho do Registro)
// ============================================================================

export const registrosVendaOs = sqliteTable('registros_venda_os', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  codigoRegistro: text('codigo_registro').unique(),
  tipoOperacao: text('tipo_operacao', { enum: TIPO_OPERACAO }).notNull(),
  status: text('status', { enum: STATUS_REGISTRO }).notNull().default('CONCLUIDO'),
  clienteId: integer('cliente_id').references(() => clientes.id, { onDelete: 'restrict' }),
  meioPagamentoId: integer('meio_pagamento_id')
    .notNull()
    .references(() => meiosPagamento.id, { onDelete: 'restrict' }),
  parcelas: integer('parcelas').notNull().default(1),
  subtotalCentavos: integer('subtotal_centavos').notNull().default(0),
  descontoCentavos: integer('desconto_centavos').notNull().default(0),
  acrescimoCentavos: integer('acrescimo_centavos').notNull().default(0),
  valorTotalCentavos: integer('valor_total_centavos').notNull().default(0),
  custoTotalCentavos: integer('custo_total_centavos').notNull().default(0),
  taxaMaquininhaCentavos: integer('taxa_maquininha_centavos').notNull().default(0),
  valorLiquidoCentavos: integer('valor_liquido_centavos').notNull().default(0),
  observacoes: text('observacoes'),
  dataRegistro: text('data_registro').notNull().default(TS_DEFAULT),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const registrosVendaOsRelations = relations(registrosVendaOs, ({ one, many }) => ({
  cliente: one(clientes, {
    fields: [registrosVendaOs.clienteId],
    references: [clientes.id],
  }),
  meioPagamento: one(meiosPagamento, {
    fields: [registrosVendaOs.meioPagamentoId],
    references: [meiosPagamento.id],
  }),
  itens: many(registrosItens),
  movimentacoesEstoque: many(movimentacoesEstoque),
  contasReceber: many(contasReceber),
  lancamentosCaixa: many(livroCaixa),
}));

// ============================================================================
// 8. ITENS DA VENDA / ORDEM DE SERVIÇO
// ============================================================================

export const registrosItens = sqliteTable('registros_itens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registroId: integer('registro_id')
    .notNull()
    .references(() => registrosVendaOs.id, { onDelete: 'cascade' }),
  tipoItem: text('tipo_item', { enum: TIPO_ITEM }).notNull(),
  produtoId: integer('produto_id').references(() => produtos.id, { onDelete: 'restrict' }),
  servicoId: integer('servico_id').references(() => servicos.id, { onDelete: 'restrict' }),
  descricaoSnapshot: text('descricao_snapshot').notNull(),
  quantidade: real('quantidade').notNull(),
  precoUnitarioCentavos: integer('preco_unitario_centavos').notNull(),
  custoUnitarioCentavos: integer('custo_unitario_centavos').notNull().default(0),
  descontoItemCentavos: integer('desconto_item_centavos').notNull().default(0),
  subtotalCentavos: integer('subtotal_centavos').notNull(),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
});

export const registrosItensRelations = relations(registrosItens, ({ one }) => ({
  registro: one(registrosVendaOs, {
    fields: [registrosItens.registroId],
    references: [registrosVendaOs.id],
  }),
  produto: one(produtos, {
    fields: [registrosItens.produtoId],
    references: [produtos.id],
  }),
  servico: one(servicos, {
    fields: [registrosItens.servicoId],
    references: [servicos.id],
  }),
}));

// ============================================================================
// 9. MOVIMENTAÇÕES DE ESTOQUE (Kardex / Auditoria)
// ============================================================================

export const movimentacoesEstoque = sqliteTable('movimentacoes_estoque', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  produtoId: integer('produto_id')
    .notNull()
    .references(() => produtos.id, { onDelete: 'restrict' }),
  fornecedorId: integer('fornecedor_id').references(() => fornecedores.id, {
    onDelete: 'set null',
  }),
  registroVendaId: integer('registro_venda_id').references(() => registrosVendaOs.id, {
    onDelete: 'set null',
  }),
  tipoMovimento: text('tipo_movimento', { enum: TIPO_MOVIMENTO }).notNull(),
  quantidade: real('quantidade').notNull(),
  saldoAnterior: real('saldo_anterior').notNull(),
  saldoPosterior: real('saldo_posterior').notNull(),
  custoUnitarioCentavos: integer('custo_unitario_centavos').notNull().default(0),
  motivo: text('motivo'),
  dataMovimento: text('data_movimento').notNull().default(TS_DEFAULT),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
});

export const movimentacoesEstoqueRelations = relations(movimentacoesEstoque, ({ one }) => ({
  produto: one(produtos, {
    fields: [movimentacoesEstoque.produtoId],
    references: [produtos.id],
  }),
  fornecedor: one(fornecedores, {
    fields: [movimentacoesEstoque.fornecedorId],
    references: [fornecedores.id],
  }),
  registroVenda: one(registrosVendaOs, {
    fields: [movimentacoesEstoque.registroVendaId],
    references: [registrosVendaOs.id],
  }),
}));

// ============================================================================
// 10. CONTAS A RECEBER (Fiado e Parcelamentos)
// ============================================================================

export const contasReceber = sqliteTable('contas_receber', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  clienteId: integer('cliente_id')
    .notNull()
    .references(() => clientes.id, { onDelete: 'restrict' }),
  registroVendaId: integer('registro_venda_id').references(() => registrosVendaOs.id, {
    onDelete: 'set null',
  }),
  descricao: text('descricao').notNull(),
  numeroParcela: integer('numero_parcela').notNull().default(1),
  totalParcelas: integer('total_parcelas').notNull().default(1),
  valorOriginalCentavos: integer('valor_original_centavos').notNull(),
  valorPagoCentavos: integer('valor_pago_centavos').notNull().default(0),
  status: text('status', { enum: STATUS_CONTA_RECEBER }).notNull().default('ABERTO'),
  dataVencimento: text('data_vencimento').notNull(),
  dataUltimoPagamento: text('data_ultimo_pagamento'),
  observacoes: text('observacoes'),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const contasReceberRelations = relations(contasReceber, ({ one, many }) => ({
  cliente: one(clientes, {
    fields: [contasReceber.clienteId],
    references: [clientes.id],
  }),
  registroVenda: one(registrosVendaOs, {
    fields: [contasReceber.registroVendaId],
    references: [registrosVendaOs.id],
  }),
  lancamentosCaixa: many(livroCaixa),
}));

// ============================================================================
// 11. CONTAS A PAGAR (Despesas Fixas, Variáveis e Fornecedores)
// ============================================================================

export const contasPagar = sqliteTable('contas_pagar', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fornecedorId: integer('fornecedor_id').references(() => fornecedores.id, {
    onDelete: 'set null',
  }),
  categoriaId: integer('categoria_id').references(() => categorias.id, { onDelete: 'set null' }),
  descricao: text('descricao').notNull(),
  valorCentavos: integer('valor_centavos').notNull(),
  status: text('status', { enum: STATUS_CONTA_PAGAR }).notNull().default('ABERTO'),
  dataVencimento: text('data_vencimento').notNull(),
  dataPagamento: text('data_pagamento'),
  recorrenteMensal: integer('recorrente_mensal', { mode: 'boolean' }).notNull().default(false),
  observacoes: text('observacoes'),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const contasPagarRelations = relations(contasPagar, ({ one, many }) => ({
  fornecedor: one(fornecedores, {
    fields: [contasPagar.fornecedorId],
    references: [fornecedores.id],
  }),
  categoria: one(categorias, {
    fields: [contasPagar.categoriaId],
    references: [categorias.id],
  }),
  lancamentosCaixa: many(livroCaixa),
}));

// ============================================================================
// 12. LIVRO CAIXA (Extrato Cronológico Unificado)
// ============================================================================

export const livroCaixa = sqliteTable('livro_caixa', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tipo: text('tipo', { enum: TIPO_CAIXA }).notNull(),
  origem: text('origem', { enum: ORIGEM_CAIXA }).notNull(),
  descricao: text('descricao').notNull(),
  meioPagamentoId: integer('meio_pagamento_id')
    .notNull()
    .references(() => meiosPagamento.id, { onDelete: 'restrict' }),
  categoriaId: integer('categoria_id').references(() => categorias.id, { onDelete: 'set null' }),
  registroVendaId: integer('registro_venda_id').references(() => registrosVendaOs.id, {
    onDelete: 'set null',
  }),
  contaReceberId: integer('conta_receber_id').references(() => contasReceber.id, {
    onDelete: 'set null',
  }),
  contaPagarId: integer('conta_pagar_id').references(() => contasPagar.id, {
    onDelete: 'set null',
  }),
  valorBrutoCentavos: integer('valor_bruto_centavos').notNull(),
  taxaCentavos: integer('taxa_centavos').notNull().default(0),
  valorLiquidoCentavos: integer('valor_liquido_centavos').notNull(),
  dataLancamento: text('data_lancamento').notNull().default(TS_DEFAULT),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
  deletedAt: text('deleted_at'),
});

export const livroCaixaRelations = relations(livroCaixa, ({ one }) => ({
  meioPagamento: one(meiosPagamento, {
    fields: [livroCaixa.meioPagamentoId],
    references: [meiosPagamento.id],
  }),
  categoria: one(categorias, {
    fields: [livroCaixa.categoriaId],
    references: [categorias.id],
  }),
  registroVenda: one(registrosVendaOs, {
    fields: [livroCaixa.registroVendaId],
    references: [registrosVendaOs.id],
  }),
  contaReceber: one(contasReceber, {
    fields: [livroCaixa.contaReceberId],
    references: [contasReceber.id],
  }),
  contaPagar: one(contasPagar, {
    fields: [livroCaixa.contaPagarId],
    references: [contasPagar.id],
  }),
}));

// ============================================================================
// 13. METADADOS DO SISTEMA E CONTROLE DE BACKUP
// ============================================================================

export const appConfiguracoes = sqliteTable('app_configuracoes', {
  chave: text('chave').primaryKey(),
  valor: text('valor').notNull(),
  updatedAt: text('updated_at').notNull().default(TS_DEFAULT),
});

// ============================================================================
// 14. AUDIT LOG — Conformidade LGPD (Art. 37)
// ============================================================================
//
// Registra operações de escrita e exportação em tabelas com dados pessoais.
// A inserção é feita pela camada de repositório, não por trigger,
// porque triggers não capturam o contexto da ação (ex: "exportação para PDF").
// ============================================================================

export const auditLog = sqliteTable('audit_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** Nome da tabela afetada (ex: 'clientes', 'fornecedores') */
  tabela: text('tabela').notNull(),
  /** ID do registro afetado (NULL para operações em lote) */
  registroId: integer('registro_id'),
  /** Tipo da operação */
  acao: text('acao', { enum: ACAO_AUDIT }).notNull(),
  /** JSON com os campos alterados (antes/depois) ou exportados */
  dadosAlterados: text('dados_alterados'),
  createdAt: text('created_at').notNull().default(TS_DEFAULT),
});
