import { describe, expect, test } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { StressSeedService } from '@/services/stress-seed.service';
import { BackupService, type RawSqliteAdapter } from '@/services/backup.service';

function makeAdapter(sqlite: ReturnType<typeof createTestDatabase>['sqlite']): RawSqliteAdapter {
  return {
    execSql: (sql) => sqlite.exec(sql),
    queryAll: <T = Record<string, unknown>>(sql: string) => sqlite.query(sql).all() as T[],
  };
}

describe('Service: BackupService (Exportação SHA-256 & Restauração Atômica 14 Tabelas)', () => {
  test('deve exportar todas as tabelas com SHA-256 válido e restaurar 100% dos saldos, Kardex, vendas e caixa em novo banco', () => {
    const origem = createTestDatabase();
    const adapterOrigem = makeAdapter(origem.sqlite);

    // Popula base densa completa (~27.000 registros) com vendas concluídas, canceladas, fiado, contas e Kardex
    const carga = StressSeedService.executarCargaMassiva({ execSql: adapterOrigem.execSql });

    const saldoCaixaOriginal =
      (
        origem.sqlite
          .query(
            `SELECT coalesce(sum(case when tipo='ENTRADA' then valor_liquido_centavos else -valor_liquido_centavos end), 0) as saldo FROM livro_caixa WHERE deleted_at IS NULL`,
          )
          .get() as { saldo: number }
      ).saldo;

    const somaEstoqueOriginal =
      (
        origem.sqlite
          .query(`SELECT coalesce(sum(estoque_atual), 0) as soma FROM produtos WHERE deleted_at IS NULL`)
          .get() as { soma: number }
      ).soma;

    const { json, payload } = BackupService.exportarSnapshotCompleto(
      adapterOrigem,
      'Loja Teste Unitário',
    );

    expect(payload.formatoBackupVersao).toBe(2);
    expect(payload.checksumSha256).toHaveLength(64);
    expect(payload.totais.produtos).toBe(carga.totais.produtos);
    expect(payload.totais.registrosVendaOs).toBe(carga.totais.vendasEOs);
    expect(payload.totais.movimentacoesEstoque).toBe(carga.totais.movimentacoesKardex);

    // Restaura em um segundo banco completamente zerado
    const destino = createTestDatabase();
    const adapterDestino = makeAdapter(destino.sqlite);

    const resultado = BackupService.restaurarSnapshotCompleto(adapterDestino, json);
    expect(resultado.versaoDetectada).toBe(2);
    expect(resultado.totalRestaurado).toBeGreaterThan(300);

    // Verifica que saldos de estoque e livro-caixa bateram com precisão absoluta (sem baixa duplicada!)
    const saldoCaixaRestaurado =
      (
        destino.sqlite
          .query(
            `SELECT coalesce(sum(case when tipo='ENTRADA' then valor_liquido_centavos else -valor_liquido_centavos end), 0) as saldo FROM livro_caixa WHERE deleted_at IS NULL`,
          )
          .get() as { saldo: number }
      ).saldo;

    const somaEstoqueRestaurada =
      (
        destino.sqlite
          .query(`SELECT coalesce(sum(estoque_atual), 0) as soma FROM produtos WHERE deleted_at IS NULL`)
          .get() as { soma: number }
      ).soma;

    expect(saldoCaixaRestaurado).toBe(saldoCaixaOriginal);
    expect(somaEstoqueRestaurada).toBeCloseTo(somaEstoqueOriginal, 5);

    // Garante que o trigger trg_baixa_estoque_venda voltou a ficar ativo após o restore
    const triggerAtivo = destino.sqlite
      .query(`SELECT name FROM sqlite_master WHERE type='trigger' AND name='trg_baixa_estoque_venda'`)
      .get() as { name?: string } | null;
    expect(triggerAtivo?.name).toBe('trg_baixa_estoque_venda');

    origem.sqlite.close();
    destino.sqlite.close();
  }, 20_000);

  test('deve abortar restauração com erro explícito se o checksum SHA-256 for adulterado sem corromper o banco atual', () => {
    const ctx = createTestDatabase();
    const adapter = makeAdapter(ctx.sqlite);

    adapter.execSql(`INSERT INTO categorias (nome, tipo, cor_hex) VALUES ('Original Intacta', 'PRODUTO', '#0F6B73');`);
    const { payload } = BackupService.exportarSnapshotCompleto(adapter);

    // Adultera um dado após o cálculo do checksum
    payload.dados.categorias[0].nome = 'Categoria Adulterada';
    const jsonAdulterado = JSON.stringify(payload);

    expect(() => BackupService.restaurarSnapshotCompleto(adapter, jsonAdulterado)).toThrow(
      /integridade SHA-256/i,
    );

    // Confirma que a categoria original permaneceu intacta
    const cat = ctx.sqlite
      .query(`SELECT nome FROM categorias WHERE deleted_at IS NULL LIMIT 1`)
      .get() as { nome: string };
    expect(cat.nome).toBe('Original Intacta');

    ctx.sqlite.close();
  });
});
