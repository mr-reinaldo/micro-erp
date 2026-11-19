import { describe, it, expect } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import {
  DATABASE_NAME,
  CURRENT_SCHEMA_VERSION,
  ENCRYPTION_KEY_ALIAS,
  ENCRYPTION_KEY_BYTES,
} from '@/database/constants';

describe('Database: Constantes e Inicialização de Schema', () => {
  it('deve possuir as constantes de configuracao corretas', () => {
    expect(DATABASE_NAME).toBe('micro-erp.db');
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
    expect(ENCRYPTION_KEY_ALIAS).toBe('micro_erp_db_key');
    expect(ENCRYPTION_KEY_BYTES).toBe(32);
  });

  it('deve criar com sucesso todas as tabelas e views no SQLite a partir do schema.sql', () => {
    const { sqlite } = createTestDatabase();

    // Verifica a presenca das tabelas centrais
    const tabelas = sqlite
      .query("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r: any) => r.name);

    expect(tabelas).toContain('categorias');
    expect(tabelas).toContain('meios_pagamento');
    expect(tabelas).toContain('clientes');
    expect(tabelas).toContain('fornecedores');
    expect(tabelas).toContain('produtos');
    expect(tabelas).toContain('servicos');
    expect(tabelas).toContain('registros_venda_os');
    expect(tabelas).toContain('registros_itens');
    expect(tabelas).toContain('movimentacoes_estoque');
    expect(tabelas).toContain('contas_receber');
    expect(tabelas).toContain('contas_pagar');
    expect(tabelas).toContain('livro_caixa');
    expect(tabelas).toContain('app_configuracoes');
    expect(tabelas).toContain('audit_log');

    // Verifica views
    const views = sqlite
      .query("SELECT name FROM sqlite_master WHERE type='view'")
      .all()
      .map((r: any) => r.name);

    expect(views).toContain('vw_estoque_critico');
    expect(views).toContain('vw_clientes_fiado');
  });

  it('deve conter os meios de pagamento padrao seedados pelo schema.sql', () => {
    const { sqlite } = createTestDatabase();

    const meios = sqlite.query('SELECT nome, tipo FROM meios_pagamento ORDER BY id').all() as any[];
    expect(meios.length).toBeGreaterThanOrEqual(5);

    const nomes = meios.map((m) => m.nome);
    expect(nomes).toContain('Dinheiro');
    expect(nomes).toContain('Pix');
    expect(nomes).toContain('Cartão de Débito');
    expect(nomes).toContain('Cartão de Crédito');
    expect(nomes).toContain('Fiado / Caderneta');
  });

  it('trigger deve gerar codigo de produto sequencial automaticamente se omitido', () => {
    const { sqlite } = createTestDatabase();

    sqlite.run(
      "INSERT INTO produtos (nome, preco_venda_centavos) VALUES ('Produto Teste', 1500)",
    );

    const row: any = sqlite.query('SELECT codigo_interno FROM produtos WHERE nome = ?').get('Produto Teste');
    expect(row.codigo_interno).toMatch(/^PRD-\d{6}$/);
  });

  it('trigger deve gerar codigo de venda sequencial no formato REG-000001', () => {
    const { sqlite } = createTestDatabase();

    sqlite.run(
      "INSERT INTO registros_venda_os (meio_pagamento_id, tipo_operacao, status, valor_total_centavos) VALUES (1, 'VENDA', 'CONCLUIDO', 5000)",
    );

    const row: any = sqlite.query('SELECT codigo_registro FROM registros_venda_os WHERE id = 1').get();
    expect(row.codigo_registro).toBe('REG-000001');
  });
});
