import { describe, it, expect, beforeEach } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'fs';
import { createTestDatabase } from '../test-helper';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';

describe('Performance Benchmark: Micro ERP Local-First', () => {
  let sqlite: Database;
  let db: any;

  beforeEach(() => {
    const testDb = createTestDatabase();
    sqlite = testDb.sqlite;
    db = testDb.db;
  });

  it('Benchmark 1: Inicialização e Carga do Schema SQLite deve executar em menos de 100ms', () => {
    const t0 = performance.now();
    const freshSqlite = new Database(':memory:');
    const schemaSql = readFileSync('schema.sql', 'utf8');
    freshSqlite.run(schemaSql);
    const duracaoMs = performance.now() - t0;

    console.log(`[Benchmark] Criação do Schema SQLite: ${duracaoMs.toFixed(2)} ms`);
    expect(duracaoMs).toBeLessThan(100);
  });

  it('Benchmark 2: Inserção em massa de 1.000 produtos deve executar com alta performance (< 500ms)', async () => {
    const catRepo = new CategoriaRepository(db);
    const prodRepo = new ProdutoRepository(db);

    const cat = await catRepo.criar({
      nome: 'Bebidas e Alimentos',
      tipo: 'PRODUTO',
      corHex: '#2563EB',
    });

    const t0 = performance.now();
    // Inserção em transação única
    sqlite.run('BEGIN TRANSACTION;');
    for (let i = 1; i <= 1000; i++) {
      await prodRepo.criar({
        nome: `Produto Performance Test #${i}`,
        codigoBarras: `78900000${String(i).padStart(5, '0')}`,
        precoCustoCentavos: 1000,
        precoVendaCentavos: 1990,
        estoqueAtual: 50,
        estoqueMinimo: 5,
        categoriaId: cat.id,
      });
    }
    sqlite.run('COMMIT;');
    const duracaoMs = performance.now() - t0;

    const total = await prodRepo.listar({ limit: 2000 });
    console.log(`[Benchmark] 1.000 Produtos inseridos em: ${duracaoMs.toFixed(2)} ms (${(1000 / (duracaoMs / 1000)).toFixed(0)} ops/s)`);

    expect(total.length).toBe(1000);
    expect(duracaoMs).toBeLessThan(500);
  });

  it('Benchmark 3: Consulta analítica e busca textual em catálogo volumoso (< 25ms)', async () => {
    const catRepo = new CategoriaRepository(db);
    const prodRepo = new ProdutoRepository(db);

    const cat = await catRepo.criar({ nome: 'Eletrônicos', tipo: 'PRODUTO' });

    sqlite.run('BEGIN TRANSACTION;');
    for (let i = 1; i <= 500; i++) {
      await prodRepo.criar({
        nome: i === 250 ? 'Cabo USB-C Turbinado Gold' : `Item Geral #${i}`,
        codigoBarras: `78912345${String(i).padStart(5, '0')}`,
        precoCustoCentavos: 1500,
        precoVendaCentavos: 2990,
        estoqueAtual: 20,
        categoriaId: cat.id,
      });
    }
    sqlite.run('COMMIT;');

    const t0 = performance.now();
    const buscaNome = await prodRepo.listar({ query: 'Turbinado' });
    const tBuscaNome = performance.now() - t0;

    const t1 = performance.now();
    const buscaEan = await prodRepo.buscarPorCodigoOuBarras('7891234500250');
    const tBuscaEan = performance.now() - t1;

    console.log(`[Benchmark] Busca Textual: ${tBuscaNome.toFixed(2)} ms`);
    console.log(`[Benchmark] Busca Código de Barras: ${tBuscaEan.toFixed(2)} ms`);

    expect(buscaNome.length).toBe(1);
    expect(buscaNome[0].nome).toBe('Cabo USB-C Turbinado Gold');
    expect(buscaEan).not.toBeNull();
    expect(tBuscaNome).toBeLessThan(25);
    expect(tBuscaEan).toBeLessThan(15);
  });

  it('Benchmark 4: Simulação de 200 vendas atômicas com itens e baixa de estoque (< 600ms)', async () => {
    const prodRepo = new ProdutoRepository(db);
    const vendaRepo = new VendaRepository(db);

    const prod = await prodRepo.criar({
      nome: 'Coca-Cola 2L',
      precoCustoCentavos: 600,
      precoVendaCentavos: 1200,
      estoqueAtual: 500,
      controlarEstoque: true,
    });

    const t0 = performance.now();
    sqlite.run('BEGIN TRANSACTION;');
    for (let i = 1; i <= 200; i++) {
      await vendaRepo.criar({
        tipoOperacao: 'VENDA',
        status: 'CONCLUIDO',
        itens: [
          {
            tipoItem: 'PRODUTO',
            produtoId: prod.id,
            quantidade: 1,
            precoUnitarioCentavos: 1200,
            custoUnitarioCentavos: 600,
            descricaoSnapshot: 'Coca-Cola 2L',
          },
        ],
        pagamento: {
          meioPagamentoId: 1, // Dinheiro
        },
      });
    }
    sqlite.run('COMMIT;');
    const duracaoMs = performance.now() - t0;

    console.log(`[Benchmark] 200 Vendas Atômicas com Kardex concluídas em: ${duracaoMs.toFixed(2)} ms`);

    const prodAtualizado = await prodRepo.buscarPorId(prod.id);
    expect(prodAtualizado?.estoqueAtual).toBe(300); // 500 - 200 = 300
    expect(duracaoMs).toBeLessThan(600);
  });

  it('Benchmark 5: Fechamento Analítico de Caixa com centenas de transações (< 30ms)', async () => {
    const caixaRepo = new CaixaRepository(db);

    sqlite.run('BEGIN TRANSACTION;');
    for (let i = 1; i <= 300; i++) {
      await caixaRepo.registrar({
        tipo: 'ENTRADA',
        origem: 'VENDA_AVISTA',
        descricao: `Venda balcão #${i}`,
        valorBrutoCentavos: 2500,
        taxaCentavos: 0,
        valorLiquidoCentavos: 2500,
        meioPagamentoId: (i % 3) + 1,
      });
    }
    sqlite.run('COMMIT;');

    const t0 = performance.now();
    const fechamento = await caixaRepo.obterFechamentoPorMeioPagamento();
    const resumo = await caixaRepo.obterResumoPeriodo();
    const duracaoMs = performance.now() - t0;

    console.log(`[Benchmark] Fechamento Analítico do Caixa: ${duracaoMs.toFixed(2)} ms`);

    expect(fechamento.length).toBeGreaterThan(0);
    expect(resumo.totalEntradasCentavos).toBe(300 * 2500);
    expect(duracaoMs).toBeLessThan(30);
  });
});
