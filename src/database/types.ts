import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';

import type {
  appConfiguracoes,
  auditLog,
  categorias,
  clientes,
  contasPagar,
  contasReceber,
  fornecedores,
  livroCaixa,
  meiosPagamento,
  movimentacoesEstoque,
  produtos,
  registrosItens,
  registrosVendaOs,
  servicos,
} from './schema';

// ============================================================================
// Tipos de SELECT (leitura) — todos os campos, incluindo gerados pelo banco
// ============================================================================

export type Categoria = InferSelectModel<typeof categorias>;
export type MeioPagamento = InferSelectModel<typeof meiosPagamento>;
export type Cliente = InferSelectModel<typeof clientes>;
export type Fornecedor = InferSelectModel<typeof fornecedores>;
export type Produto = InferSelectModel<typeof produtos>;
export type Servico = InferSelectModel<typeof servicos>;
export type RegistroVendaOs = InferSelectModel<typeof registrosVendaOs>;
export type RegistroItem = InferSelectModel<typeof registrosItens>;
export type MovimentacaoEstoque = InferSelectModel<typeof movimentacoesEstoque>;
export type ContaReceber = InferSelectModel<typeof contasReceber>;
export type ContaPagar = InferSelectModel<typeof contasPagar>;
export type LancamentoCaixa = InferSelectModel<typeof livroCaixa>;
export type AppConfiguracao = InferSelectModel<typeof appConfiguracoes>;
export type AuditLogEntry = InferSelectModel<typeof auditLog>;
export type AuditLog = AuditLogEntry;

// ============================================================================
// Tipos de INSERT (escrita) — campos opcionais com default são opcionais
// ============================================================================

export type NewCategoria = InferInsertModel<typeof categorias>;
export type NewMeioPagamento = InferInsertModel<typeof meiosPagamento>;
export type NewCliente = InferInsertModel<typeof clientes>;
export type NewFornecedor = InferInsertModel<typeof fornecedores>;
export type NewProduto = InferInsertModel<typeof produtos>;
export type NewServico = InferInsertModel<typeof servicos>;
export type NewRegistroVendaOs = InferInsertModel<typeof registrosVendaOs>;
export type NewRegistroItem = InferInsertModel<typeof registrosItens>;
export type NewMovimentacaoEstoque = InferInsertModel<typeof movimentacoesEstoque>;
export type NewContaReceber = InferInsertModel<typeof contasReceber>;
export type NewContaPagar = InferInsertModel<typeof contasPagar>;
export type NewLancamentoCaixa = InferInsertModel<typeof livroCaixa>;
export type NewAuditLogEntry = InferInsertModel<typeof auditLog>;
