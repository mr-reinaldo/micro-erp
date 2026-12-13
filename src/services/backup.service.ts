import { sha256Hex } from '@/utils/sha256';
import { nowISO } from '@/utils/date';

export interface RawSqliteAdapter {
  execSql: (sql: string) => void;
  queryAll: <T = Record<string, unknown>>(sql: string) => T[];
}

export interface BackupTotais {
  categorias: number;
  meiosPagamento: number;
  fornecedores: number;
  clientes: number;
  produtos: number;
  servicos: number;
  registrosVendaOs: number;
  registrosItens: number;
  movimentacoesEstoque: number;
  contasReceber: number;
  contasPagar: number;
  livroCaixa: number;
  totalRegistros: number;
}

export interface MicroErpBackupPayloadV2 {
  app: 'Micro ERP Mobile';
  versaoApp: string;
  formatoBackupVersao: 2;
  dataExportacao: string;
  estabelecimento?: string;
  checksumSha256: string;
  totais: BackupTotais;
  dados: {
    appConfiguracoes: Record<string, unknown>[];
    categorias: Record<string, unknown>[];
    meiosPagamento: Record<string, unknown>[];
    fornecedores: Record<string, unknown>[];
    clientes: Record<string, unknown>[];
    produtos: Record<string, unknown>[];
    servicos: Record<string, unknown>[];
    registrosVendaOs: Record<string, unknown>[];
    registrosItens: Record<string, unknown>[];
    movimentacoesEstoque: Record<string, unknown>[];
    contasReceber: Record<string, unknown>[];
    contasPagar: Record<string, unknown>[];
    livroCaixa: Record<string, unknown>[];
  };
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '0';
    return String(val);
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function insertBatch(
  execSql: (sql: string) => void,
  tableName: string,
  columns: readonly string[],
  rows: Record<string, unknown>[],
  chunkSize = 250,
): number {
  if (!Array.isArray(rows) || rows.length === 0) return 0;

  let inserted = 0;
  const colList = columns.join(', ');

  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const valuesSql = slice
      .map((row) => `(${columns.map((col) => sqlLiteral(row[col])).join(', ')})`)
      .join(',\n');

    execSql(`INSERT INTO ${tableName} (${colList}) VALUES\n${valuesSql};`);
    inserted += slice.length;
  }

  return inserted;
}

const TRIGGER_BAIXA_ESTOQUE_SQL = `
CREATE TRIGGER IF NOT EXISTS trg_baixa_estoque_venda AFTER INSERT ON registros_itens
WHEN NEW.tipo_item = 'PRODUTO'
  AND (SELECT status FROM registros_venda_os WHERE id = NEW.registro_id) != 'ORCAMENTO'
  AND (SELECT controlar_estoque FROM produtos WHERE id = NEW.produto_id) = 1
BEGIN
    SELECT RAISE(ABORT, 'Estoque insuficiente para esta operação')
    WHERE (SELECT estoque_atual FROM produtos WHERE id = NEW.produto_id) < NEW.quantidade;

    INSERT INTO movimentacoes_estoque (
        produto_id, registro_venda_id, tipo_movimento, quantidade,
        saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo
    )
    SELECT
        p.id,
        NEW.registro_id,
        'SAIDA_VENDA',
        NEW.quantidade,
        p.estoque_atual,
        p.estoque_atual - NEW.quantidade,
        NEW.custo_unitario_centavos,
        'Baixa automática via registro #' || NEW.registro_id
    FROM produtos p WHERE p.id = NEW.produto_id;

    UPDATE produtos
    SET estoque_atual = estoque_atual - NEW.quantidade
    WHERE id = NEW.produto_id;
END;
`;

/**
 * Normaliza linhas vindas tanto do formato v2 (snake_case fiel ao SQLite)
 * quanto do antigo formato parcial v1 (camelCase Drizzle) para retrocompatibilidade.
 */
function pickVal(row: Record<string, unknown>, snakeKey: string, camelKey?: string, fallback: unknown = null): unknown {
  if (snakeKey in row && row[snakeKey] !== undefined) return row[snakeKey];
  if (camelKey && camelKey in row && row[camelKey] !== undefined) return row[camelKey];
  return fallback;
}

export const BackupService = {
  /**
   * Exporta integralmente todas as 13 tabelas operacionais e de configuração em JSON
   * assinado com checksum de integridade SHA-256 e grava registro em `audit_log`.
   */
  exportarSnapshotCompleto(
    adapter: RawSqliteAdapter,
    estabelecimento?: string,
  ): { json: string; payload: MicroErpBackupPayloadV2; nomeArquivoSugerido: string } {
    const appConfiguracoes = adapter.queryAll('SELECT chave, valor, updated_at FROM app_configuracoes ORDER BY chave ASC;');
    const categorias = adapter.queryAll('SELECT id, nome, tipo, cor_hex, icone, created_at, updated_at, deleted_at FROM categorias ORDER BY id ASC;');
    const meiosPagamento = adapter.queryAll('SELECT id, nome, tipo, taxa_percentual_bps, taxa_fixa_centavos, prazo_recebimento_dias, permite_parcelamento, ativo, created_at, updated_at, deleted_at FROM meios_pagamento ORDER BY id ASC;');
    const fornecedores = adapter.queryAll('SELECT id, nome, contato_nome, telefone, documento, chave_pix, observacoes, created_at, updated_at, deleted_at FROM fornecedores ORDER BY id ASC;');
    const clientes = adapter.queryAll('SELECT id, nome, apelido, telefone, documento, endereco, limite_fiado_centavos, observacoes, consentimento_lgpd_em, created_at, updated_at, deleted_at FROM clientes ORDER BY id ASC;');
    const produtos = adapter.queryAll('SELECT id, codigo_interno, codigo_barras, nome, descricao, categoria_id, fornecedor_padrao_id, unidade_medida, preco_custo_centavos, preco_venda_centavos, estoque_atual, estoque_minimo, controlar_estoque, created_at, updated_at, deleted_at FROM produtos ORDER BY id ASC;');
    const servicos = adapter.queryAll('SELECT id, codigo_interno, nome, descricao, categoria_id, valor_padrao_centavos, custo_estimado_centavos, garantia_dias, created_at, updated_at, deleted_at FROM servicos ORDER BY id ASC;');
    const registrosVendaOs = adapter.queryAll('SELECT id, codigo_registro, tipo_operacao, status, cliente_id, meio_pagamento_id, parcelas, subtotal_centavos, desconto_centavos, acrescimo_centavos, valor_total_centavos, custo_total_centavos, taxa_maquininha_centavos, valor_liquido_centavos, observacoes, data_registro, created_at, updated_at, deleted_at FROM registros_venda_os ORDER BY id ASC;');
    const registrosItens = adapter.queryAll('SELECT id, registro_id, tipo_item, produto_id, servico_id, descricao_snapshot, quantidade, preco_unitario_centavos, custo_unitario_centavos, desconto_item_centavos, subtotal_centavos, created_at FROM registros_itens ORDER BY id ASC;');
    const movimentacoesEstoque = adapter.queryAll('SELECT id, produto_id, fornecedor_id, registro_venda_id, tipo_movimento, quantidade, saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo, data_movimento, created_at FROM movimentacoes_estoque ORDER BY id ASC;');
    const contasReceber = adapter.queryAll('SELECT id, cliente_id, registro_venda_id, descricao, numero_parcela, total_parcelas, valor_original_centavos, valor_pago_centavos, status, data_vencimento, data_ultimo_pagamento, observacoes, created_at, updated_at, deleted_at FROM contas_receber ORDER BY id ASC;');
    const contasPagar = adapter.queryAll('SELECT id, fornecedor_id, categoria_id, descricao, valor_centavos, status, data_vencimento, data_pagamento, recorrente_mensal, observacoes, created_at, updated_at, deleted_at FROM contas_pagar ORDER BY id ASC;');
    const livroCaixa = adapter.queryAll('SELECT id, tipo, origem, descricao, meio_pagamento_id, categoria_id, registro_venda_id, conta_receber_id, conta_pagar_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at, deleted_at FROM livro_caixa ORDER BY id ASC;');

    const dados = {
      appConfiguracoes,
      categorias,
      meiosPagamento,
      fornecedores,
      clientes,
      produtos,
      servicos,
      registrosVendaOs,
      registrosItens,
      movimentacoesEstoque,
      contasReceber,
      contasPagar,
      livroCaixa,
    };

    const totalRegistros =
      categorias.length +
      meiosPagamento.length +
      fornecedores.length +
      clientes.length +
      produtos.length +
      servicos.length +
      registrosVendaOs.length +
      registrosItens.length +
      movimentacoesEstoque.length +
      contasReceber.length +
      contasPagar.length +
      livroCaixa.length;

    const checksumSha256 = sha256Hex(JSON.stringify(dados));
    const agora = nowISO();

    const payload: MicroErpBackupPayloadV2 = {
      app: 'Micro ERP Mobile',
      versaoApp: '1.0.0',
      formatoBackupVersao: 2,
      dataExportacao: agora,
      estabelecimento: estabelecimento || undefined,
      checksumSha256,
      totais: {
        categorias: categorias.length,
        meiosPagamento: meiosPagamento.length,
        fornecedores: fornecedores.length,
        clientes: clientes.length,
        produtos: produtos.length,
        servicos: servicos.length,
        registrosVendaOs: registrosVendaOs.length,
        registrosItens: registrosItens.length,
        movimentacoesEstoque: movimentacoesEstoque.length,
        contasReceber: contasReceber.length,
        contasPagar: contasPagar.length,
        livroCaixa: livroCaixa.length,
        totalRegistros,
      },
      dados,
    };

    try {
      const metaJson = JSON.stringify({ totalRegistros, checksumSha256, exportadoEm: agora });
      adapter.execSql(`
        INSERT INTO audit_log (tabela, registro_id, acao, dados_alterados, created_at)
        VALUES ('backup_completo', NULL, 'EXPORT', ${sqlLiteral(metaJson)}, ${sqlLiteral(agora)});
        INSERT INTO app_configuracoes (chave, valor, updated_at)
        VALUES ('ultimo_backup_em', ${sqlLiteral(agora)}, ${sqlLiteral(agora)})
        ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, updated_at = excluded.updated_at;
      `);
    } catch {
      // ignora erro não-fatal de auditoria em bancos somente-leitura
    }

    const stamp = agora.slice(0, 10);
    const nomeArquivoSugerido = `Backup_MicroERP_${stamp}.json`;

    return {
      json: JSON.stringify(payload, null, 2),
      payload,
      nomeArquivoSugerido,
    };
  },

  /**
   * Restaura de forma 100% atômica um arquivo JSON de backup (v2 integral ou v1 legado).
   * Verifica soma SHA-256 antes de iniciar a transação e suspende temporariamente o trigger
   * `trg_baixa_estoque_venda` dentro da transação para impedir baixa duplicada de saldos já consolidados.
   */
  restaurarSnapshotCompleto(
    adapter: RawSqliteAdapter,
    jsonRaw: string,
  ): { totalRestaurado: number; versaoDetectada: 1 | 2 } {
    let parsed: any;
    try {
      parsed = JSON.parse(jsonRaw.trim());
    } catch {
      throw new Error('O arquivo selecionado não contém um JSON válido.');
    }

    if (!parsed || typeof parsed !== 'object' || !parsed.dados || typeof parsed.dados !== 'object') {
      throw new Error('Estrutura incompatível: o arquivo não pertence ao Micro ERP.');
    }

    const isV2 = parsed.formatoBackupVersao === 2;

    if (isV2) {
      if (typeof parsed.checksumSha256 !== 'string' || parsed.checksumSha256.length !== 64) {
        throw new Error('Backup v2 sem assinatura de integridade SHA-256 válida.');
      }
      const calculado = sha256Hex(JSON.stringify(parsed.dados));
      if (calculado !== parsed.checksumSha256) {
        throw new Error(
          'Falha de integridade SHA-256: o arquivo de backup foi alterado ou está truncado/corrompido.',
        );
      }
    }

    const d = parsed.dados;
    const agora = nowISO();
    let totalRestaurado = 0;

    adapter.execSql('PRAGMA foreign_keys = ON;');
    adapter.execSql('BEGIN IMMEDIATE;');

    try {
      // Suspende temporariamente o trigger de baixa automática durante a reidratação histórica
      adapter.execSql('DROP TRIGGER IF EXISTS trg_baixa_estoque_venda;');

      // Limpa todas as tabelas operacionais na ordem reversa de FKs
      adapter.execSql(`
        DELETE FROM livro_caixa;
        DELETE FROM contas_pagar;
        DELETE FROM contas_receber;
        DELETE FROM movimentacoes_estoque;
        DELETE FROM registros_itens;
        DELETE FROM registros_venda_os;
        DELETE FROM servicos;
        DELETE FROM produtos;
        DELETE FROM clientes;
        DELETE FROM fornecedores;
        DELETE FROM categorias;
      `);

      // Se o backup contiver meios de pagamento completos (v2 ou formasPagamento v1), substitui preservando IDs
      const meiosInput: Record<string, unknown>[] = Array.isArray(d.meiosPagamento)
        ? d.meiosPagamento
        : Array.isArray(d.formasPagamento)
        ? d.formasPagamento
        : [];

      if (meiosInput.length > 0) {
        adapter.execSql('DELETE FROM meios_pagamento;');
        totalRestaurado += insertBatch(
          adapter.execSql,
          'meios_pagamento',
          [
            'id',
            'nome',
            'tipo',
            'taxa_percentual_bps',
            'taxa_fixa_centavos',
            'prazo_recebimento_dias',
            'permite_parcelamento',
            'ativo',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          meiosInput.map((m, idx) => ({
            id: pickVal(m, 'id', 'id', idx + 1),
            nome: String(pickVal(m, 'nome', 'nome', 'Meio')),
            tipo: String(pickVal(m, 'tipo', 'tipo', 'OUTRO')),
            taxa_percentual_bps: Number(pickVal(m, 'taxa_percentual_bps', 'taxaPercentualBps', 0)),
            taxa_fixa_centavos: Number(pickVal(m, 'taxa_fixa_centavos', 'taxaFixaCentavos', 0)),
            prazo_recebimento_dias: Number(pickVal(m, 'prazo_recebimento_dias', 'prazoRecebimentoDias', 0)),
            permite_parcelamento: pickVal(m, 'permite_parcelamento', 'permiteParcelamento', 0) ? 1 : 0,
            ativo: pickVal(m, 'ativo', 'ativo', 1) ? 1 : 0,
            created_at: pickVal(m, 'created_at', 'createdAt', agora),
            updated_at: pickVal(m, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(m, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.appConfiguracoes) && d.appConfiguracoes.length > 0) {
        for (const cfg of d.appConfiguracoes) {
          if (!cfg?.chave) continue;
          adapter.execSql(`
            INSERT INTO app_configuracoes (chave, valor, updated_at)
            VALUES (${sqlLiteral(cfg.chave)}, ${sqlLiteral(cfg.valor ?? '')}, ${sqlLiteral(cfg.updated_at ?? agora)})
            ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, updated_at = excluded.updated_at;
          `);
        }
      }

      if (Array.isArray(d.categorias) && d.categorias.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'categorias',
          ['id', 'nome', 'tipo', 'cor_hex', 'icone', 'created_at', 'updated_at', 'deleted_at'],
          d.categorias.map((c: Record<string, unknown>, idx: number) => ({
            id: pickVal(c, 'id', 'id', idx + 1),
            nome: String(pickVal(c, 'nome', 'nome', '')),
            tipo: String(pickVal(c, 'tipo', 'tipo', 'PRODUTO')),
            cor_hex: pickVal(c, 'cor_hex', 'corHex', '#0F6B73'),
            icone: pickVal(c, 'icone', 'icone', null),
            created_at: pickVal(c, 'created_at', 'createdAt', agora),
            updated_at: pickVal(c, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(c, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.fornecedores) && d.fornecedores.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'fornecedores',
          ['id', 'nome', 'contato_nome', 'telefone', 'documento', 'chave_pix', 'observacoes', 'created_at', 'updated_at', 'deleted_at'],
          d.fornecedores.map((f: Record<string, unknown>, idx: number) => ({
            id: pickVal(f, 'id', 'id', idx + 1),
            nome: String(pickVal(f, 'nome', 'nome', '')),
            contato_nome: pickVal(f, 'contato_nome', 'contatoNome', null),
            telefone: pickVal(f, 'telefone', 'telefone', null),
            documento: pickVal(f, 'documento', 'documento', null),
            chave_pix: pickVal(f, 'chave_pix', 'chavePix', null),
            observacoes: pickVal(f, 'observacoes', 'observacoes', null),
            created_at: pickVal(f, 'created_at', 'createdAt', agora),
            updated_at: pickVal(f, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(f, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.clientes) && d.clientes.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'clientes',
          ['id', 'nome', 'apelido', 'telefone', 'documento', 'endereco', 'limite_fiado_centavos', 'observacoes', 'consentimento_lgpd_em', 'created_at', 'updated_at', 'deleted_at'],
          d.clientes.map((c: Record<string, unknown>, idx: number) => ({
            id: pickVal(c, 'id', 'id', idx + 1),
            nome: String(pickVal(c, 'nome', 'nome', '')),
            apelido: pickVal(c, 'apelido', 'apelido', null),
            telefone: pickVal(c, 'telefone', 'telefone', null),
            documento: pickVal(c, 'documento', 'documento', null),
            endereco: pickVal(c, 'endereco', 'endereco', null),
            limite_fiado_centavos: Number(pickVal(c, 'limite_fiado_centavos', 'limiteFiadoCentavos', 0)),
            observacoes: pickVal(c, 'observacoes', 'observacoes', null),
            consentimento_lgpd_em: pickVal(c, 'consentimento_lgpd_em', 'consentimentoLgpdEm', null),
            created_at: pickVal(c, 'created_at', 'createdAt', agora),
            updated_at: pickVal(c, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(c, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.produtos) && d.produtos.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'produtos',
          [
            'id',
            'codigo_interno',
            'codigo_barras',
            'nome',
            'descricao',
            'categoria_id',
            'fornecedor_padrao_id',
            'unidade_medida',
            'preco_custo_centavos',
            'preco_venda_centavos',
            'estoque_atual',
            'estoque_minimo',
            'controlar_estoque',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          d.produtos.map((p: Record<string, unknown>, idx: number) => ({
            id: pickVal(p, 'id', 'id', idx + 1),
            codigo_interno: pickVal(p, 'codigo_interno', 'codigoInterno', null),
            codigo_barras: pickVal(p, 'codigo_barras', 'codigoBarras', null),
            nome: String(pickVal(p, 'nome', 'nome', '')),
            descricao: pickVal(p, 'descricao', 'descricao', null),
            categoria_id: pickVal(p, 'categoria_id', 'categoriaId', null),
            fornecedor_padrao_id: pickVal(p, 'fornecedor_padrao_id', 'fornecedorPadraoId', null),
            unidade_medida: String(pickVal(p, 'unidade_medida', 'unidadeMedida', 'UN')),
            preco_custo_centavos: Number(pickVal(p, 'preco_custo_centavos', 'precoCustoCentavos', 0)),
            preco_venda_centavos: Number(pickVal(p, 'preco_venda_centavos', 'precoVendaCentavos', 0)),
            estoque_atual: Number(pickVal(p, 'estoque_atual', 'estoqueAtual', 0)),
            estoque_minimo: Number(pickVal(p, 'estoque_minimo', 'estoqueMinimo', 0)),
            controlar_estoque: pickVal(p, 'controlar_estoque', 'controlarEstoque', 1) ? 1 : 0,
            created_at: pickVal(p, 'created_at', 'createdAt', agora),
            updated_at: pickVal(p, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(p, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.servicos) && d.servicos.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'servicos',
          [
            'id',
            'codigo_interno',
            'nome',
            'descricao',
            'categoria_id',
            'valor_padrao_centavos',
            'custo_estimado_centavos',
            'garantia_dias',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          d.servicos.map((s: Record<string, unknown>, idx: number) => ({
            id: pickVal(s, 'id', 'id', idx + 1),
            codigo_interno: pickVal(s, 'codigo_interno', 'codigoInterno', null),
            nome: String(pickVal(s, 'nome', 'nome', '')),
            descricao: pickVal(s, 'descricao', 'descricao', null),
            categoria_id: pickVal(s, 'categoria_id', 'categoriaId', null),
            valor_padrao_centavos: Number(pickVal(s, 'valor_padrao_centavos', 'valorPadraoCentavos', 0)),
            custo_estimado_centavos: Number(pickVal(s, 'custo_estimado_centavos', 'custoEstimadoCentavos', 0)),
            garantia_dias: Number(pickVal(s, 'garantia_dias', 'garantiaDias', 0)),
            created_at: pickVal(s, 'created_at', 'createdAt', agora),
            updated_at: pickVal(s, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(s, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.registrosVendaOs) && d.registrosVendaOs.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'registros_venda_os',
          [
            'id',
            'codigo_registro',
            'tipo_operacao',
            'status',
            'cliente_id',
            'meio_pagamento_id',
            'parcelas',
            'subtotal_centavos',
            'desconto_centavos',
            'acrescimo_centavos',
            'valor_total_centavos',
            'custo_total_centavos',
            'taxa_maquininha_centavos',
            'valor_liquido_centavos',
            'observacoes',
            'data_registro',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          d.registrosVendaOs,
        );
      }

      if (Array.isArray(d.registrosItens) && d.registrosItens.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'registros_itens',
          [
            'id',
            'registro_id',
            'tipo_item',
            'produto_id',
            'servico_id',
            'descricao_snapshot',
            'quantidade',
            'preco_unitario_centavos',
            'custo_unitario_centavos',
            'desconto_item_centavos',
            'subtotal_centavos',
            'created_at',
          ],
          d.registrosItens,
        );
      }

      if (Array.isArray(d.movimentacoesEstoque) && d.movimentacoesEstoque.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'movimentacoes_estoque',
          [
            'id',
            'produto_id',
            'fornecedor_id',
            'registro_venda_id',
            'tipo_movimento',
            'quantidade',
            'saldo_anterior',
            'saldo_posterior',
            'custo_unitario_centavos',
            'motivo',
            'data_movimento',
            'created_at',
          ],
          d.movimentacoesEstoque,
        );
      }

      if (Array.isArray(d.contasReceber) && d.contasReceber.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'contas_receber',
          [
            'id',
            'cliente_id',
            'registro_venda_id',
            'descricao',
            'numero_parcela',
            'total_parcelas',
            'valor_original_centavos',
            'valor_pago_centavos',
            'status',
            'data_vencimento',
            'data_ultimo_pagamento',
            'observacoes',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          d.contasReceber.map((cr: Record<string, unknown>, idx: number) => ({
            id: pickVal(cr, 'id', 'id', idx + 1),
            cliente_id: Number(pickVal(cr, 'cliente_id', 'clienteId')),
            registro_venda_id: pickVal(cr, 'registro_venda_id', 'registroVendaId', null),
            descricao: String(pickVal(cr, 'descricao', 'descricao', 'Parcela')),
            numero_parcela: Number(pickVal(cr, 'numero_parcela', 'numeroParcela', 1)),
            total_parcelas: Number(pickVal(cr, 'total_parcelas', 'totalParcelas', 1)),
            valor_original_centavos: Number(pickVal(cr, 'valor_original_centavos', 'valorOriginalCentavos', 0)),
            valor_pago_centavos: Number(pickVal(cr, 'valor_pago_centavos', 'valorPagoCentavos', 0)),
            status: String(pickVal(cr, 'status', 'status', 'ABERTO')),
            data_vencimento: String(pickVal(cr, 'data_vencimento', 'dataVencimento', agora.slice(0, 10))),
            data_ultimo_pagamento: pickVal(cr, 'data_ultimo_pagamento', 'dataUltimoPagamento', null),
            observacoes: pickVal(cr, 'observacoes', 'observacoes', null),
            created_at: pickVal(cr, 'created_at', 'createdAt', agora),
            updated_at: pickVal(cr, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(cr, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.contasPagar) && d.contasPagar.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'contas_pagar',
          [
            'id',
            'fornecedor_id',
            'categoria_id',
            'descricao',
            'valor_centavos',
            'status',
            'data_vencimento',
            'data_pagamento',
            'recorrente_mensal',
            'observacoes',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          d.contasPagar.map((cp: Record<string, unknown>, idx: number) => ({
            id: pickVal(cp, 'id', 'id', idx + 1),
            fornecedor_id: pickVal(cp, 'fornecedor_id', 'fornecedorId', null),
            categoria_id: pickVal(cp, 'categoria_id', 'categoriaId', null),
            descricao: String(pickVal(cp, 'descricao', 'descricao', 'Despesa')),
            valor_centavos: Number(pickVal(cp, 'valor_centavos', 'valorCentavos', 0)),
            status: String(pickVal(cp, 'status', 'status', 'ABERTO')),
            data_vencimento: String(pickVal(cp, 'data_vencimento', 'dataVencimento', agora.slice(0, 10))),
            data_pagamento: pickVal(cp, 'data_pagamento', 'dataPagamento', null),
            recorrente_mensal: pickVal(cp, 'recorrente_mensal', 'recorrenteMensal', 0) ? 1 : 0,
            observacoes: pickVal(cp, 'observacoes', 'observacoes', null),
            created_at: pickVal(cp, 'created_at', 'createdAt', agora),
            updated_at: pickVal(cp, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(cp, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      if (Array.isArray(d.livroCaixa) && d.livroCaixa.length > 0) {
        totalRestaurado += insertBatch(
          adapter.execSql,
          'livro_caixa',
          [
            'id',
            'tipo',
            'origem',
            'descricao',
            'meio_pagamento_id',
            'categoria_id',
            'registro_venda_id',
            'conta_receber_id',
            'conta_pagar_id',
            'valor_bruto_centavos',
            'taxa_centavos',
            'valor_liquido_centavos',
            'data_lancamento',
            'created_at',
            'updated_at',
            'deleted_at',
          ],
          d.livroCaixa.map((lc: Record<string, unknown>, idx: number) => ({
            id: pickVal(lc, 'id', 'id', idx + 1),
            tipo: String(pickVal(lc, 'tipo', 'tipo', 'ENTRADA')),
            origem: String(pickVal(lc, 'origem', 'origem', 'VENDA_AVISTA')),
            descricao: String(pickVal(lc, 'descricao', 'descricao', 'Lançamento')),
            meio_pagamento_id: Number(pickVal(lc, 'meio_pagamento_id', 'meioPagamentoId', 1)),
            categoria_id: pickVal(lc, 'categoria_id', 'categoriaId', null),
            registro_venda_id: pickVal(lc, 'registro_venda_id', 'registroVendaId', null),
            conta_receber_id: pickVal(lc, 'conta_receber_id', 'contaReceberId', null),
            conta_pagar_id: pickVal(lc, 'conta_pagar_id', 'contaPagarId', null),
            valor_bruto_centavos: Number(pickVal(lc, 'valor_bruto_centavos', 'valorBrutoCentavos', 0)),
            taxa_centavos: Number(pickVal(lc, 'taxa_centavos', 'taxaCentavos', 0)),
            valor_liquido_centavos: Number(pickVal(lc, 'valor_liquido_centavos', 'valorLiquidoCentavos', 0)),
            data_lancamento: String(pickVal(lc, 'data_lancamento', 'dataLancamento', agora)),
            created_at: pickVal(lc, 'created_at', 'createdAt', agora),
            updated_at: pickVal(lc, 'updated_at', 'updatedAt', agora),
            deleted_at: pickVal(lc, 'deleted_at', 'deletedAt', null),
          })),
        );
      }

      // Reativa o trigger de baixa automática de estoque antes do COMMIT
      adapter.execSql(TRIGGER_BAIXA_ESTOQUE_SQL);

      const metaRestore = JSON.stringify({
        acao: 'RESTAURACAO_BACKUP',
        versaoFormato: isV2 ? 2 : 1,
        totalRestaurado,
        restauradoEm: agora,
      });
      adapter.execSql(`
        INSERT INTO audit_log (tabela, registro_id, acao, dados_alterados, created_at)
        VALUES ('backup_completo', NULL, 'INSERT', ${sqlLiteral(metaRestore)}, ${sqlLiteral(agora)});
      `);

      adapter.execSql('COMMIT;');
      return {
        totalRestaurado,
        versaoDetectada: isV2 ? 2 : 1,
      };
    } catch (err) {
      try {
        adapter.execSql('ROLLBACK;');
      } catch {
        // ignora erro secundário de rollback
      }
      throw err;
    }
  },
};
