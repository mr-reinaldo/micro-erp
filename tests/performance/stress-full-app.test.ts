import { describe, it, expect } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { StressSeedService } from '@/services/stress-seed.service';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import { OrdemServicoRepository } from '@/repositories/ordem-servico.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';
import { ContaPagarRepository } from '@/repositories/conta-pagar.repository';
import { EstoqueRepository } from '@/repositories/estoque.repository';
import { isValidDocument } from '@/utils/document';
import { getPeriodRangeISO, todayYMD } from '@/utils/date';
import { gerarCsvEstoque, gerarCsvLivroCaixa, gerarCsvVendas } from '@/utils/csv';

describe('Stress Test Integral (~16.000 registros): Estrutura, Regras Contábeis e Performance', () => {
  it('deve inserir ~16.000+ registros sem violar FKs/CHECKs, manter conciliação exata do Kardex e responder consultas em alta velocidade', async () => {
    const { sqlite, db } = createTestDatabase();

    // 1. Executa carga massiva completa
    const resultado = StressSeedService.executarCargaMassiva({
      execSql: (sql) => sqlite.exec(sql),
    });

    console.log(
      `[StressSeed] ${resultado.totais.totalGeral} registros inseridos em ${resultado.duracaoMs} ms`,
    );
    expect(resultado.totais.totalGeral).toBeGreaterThan(25000);
    expect(resultado.totais.produtos).toBe(1800);
    expect(resultado.totais.clientes).toBe(700);
    expect(resultado.totais.fornecedores).toBe(220);
    expect(resultado.totais.servicos).toBe(250);
    expect(resultado.totais.vendasEOs).toBe(3200);

    // 2. Integridade física e referencial do SQLite
    const fkErrors = sqlite.query('PRAGMA foreign_key_check;').all();
    expect(fkErrors.length).toBe(0);

    const integrity = sqlite.query('PRAGMA integrity_check;').get() as {
      integrity_check: string;
    };
    expect(integrity.integrity_check).toBe('ok');

    // 3. Todos os CPFs e CNPJs gerados devem ter dígitos verificadores Mod-11 válidos
    const docsClientes = sqlite
      .query('SELECT documento FROM clientes WHERE documento IS NOT NULL;')
      .all() as { documento: string }[];
    expect(docsClientes.length).toBeGreaterThan(450);
    for (const row of docsClientes) {
      expect(isValidDocument(row.documento)).toBe(true);
    }

    const docsForns = sqlite
      .query('SELECT documento FROM fornecedores WHERE documento IS NOT NULL;')
      .all() as { documento: string }[];
    expect(docsForns.length).toBe(220);
    for (const row of docsForns) {
      expect(isValidDocument(row.documento)).toBe(true);
    }

    // 4. Conciliação Matemática 100% entre produtos.estoque_atual e movimentacoes_estoque (Kardex)
    const divergenciasKardex = sqlite
      .query(`
        SELECT p.id, p.nome, p.estoque_atual,
          COALESCE(SUM(
            CASE
              WHEN m.tipo_movimento IN ('ENTRADA_COMPRA', 'AJUSTE_POSITIVO', 'ESTORNO') THEN m.quantidade
              WHEN m.tipo_movimento IN ('SAIDA_VENDA', 'AJUSTE_NEGATIVO') THEN -m.quantidade
              ELSE 0
            END
          ), 0) AS saldo_kardex
        FROM produtos p
        LEFT JOIN movimentacoes_estoque m ON m.produto_id = p.id
        WHERE p.controlar_estoque = 1
        GROUP BY p.id
        HAVING ABS(p.estoque_atual - saldo_kardex) > 0.001;
      `)
      .all();
    expect(divergenciasKardex.length).toBe(0);

    // 5. Testa todas as consultas de Repositório e Views sob carga pesada
    const prodRepo = new ProdutoRepository(db);
    const cliRepo = new ClienteRepository(db);
    const vendaRepo = new VendaRepository(db);
    const osRepo = new OrdemServicoRepository(db);
    const caixaRepo = new CaixaRepository(db);
    const crRepo = new ContaReceberRepository(db);
    const cpRepo = new ContaPagarRepository(db);
    const estRepo = new EstoqueRepository(db);

    const tQuery0 = performance.now();
    const contagemEst = await prodRepo.obterContagemEstoque();
    const criticosList = await prodRepo.listar({ nivelEstoque: 'CRITICO', limit: 300 });
    const zeradosList = await prodRepo.listar({ nivelEstoque: 'ZERADO', limit: 300 });
    const devedores = await cliRepo.listarComResumoFiado({ apenasComFiado: true, limit: 500 });
    const hojeRange = getPeriodRangeISO('HOJE');
    const resumoCaixaHoje = await caixaRepo.obterResumoPeriodo(
      hojeRange.dataInicio,
      hojeRange.dataFim,
    );
    const fluxo7d = await caixaRepo.obterFluxoUltimosDias(7);
    const indVendasHoje = await vendaRepo.obterIndicadoresPeriodo(
      hojeRange.dataInicio,
      hojeRange.dataFim,
    );
    const histVendas = await vendaRepo.listarHistorico({ limit: 120 });
    const totalHist = await vendaRepo.contarHistorico();
    const resumoCr = await crRepo.obterResumoAberto(todayYMD());
    const resumoCp = await cpRepo.obterResumoAberto(todayYMD());
    const resumoOs = await osRepo.contarResumo();
    const buscaOsAntiga = await osRepo.listar({ busca: 'REG-003195' });
    const fechamentoCaixa = await caixaRepo.obterFechamentoPorMeioPagamento();
    const duracaoConsultasMs = performance.now() - tQuery0;

    console.log(
      `[StressSeed] Pacote completo de 14 consultas pesadas executado em ${duracaoConsultasMs.toFixed(2)} ms`,
    );

    expect(contagemEst.totalAtivos).toBe(1800);
    expect(contagemEst.qtdCriticos).toBeGreaterThan(100);
    expect(contagemEst.qtdZerados).toBeGreaterThan(50);
    expect(criticosList.length).toBe(contagemEst.qtdCriticos);
    expect(zeradosList.length).toBe(contagemEst.qtdZerados);
    expect(devedores.length).toBeGreaterThan(30);
    expect(devedores.every((d) => d.saldoDevedorCentavos > 0)).toBe(true);
    expect(resumoCaixaHoje.totalEntradasCentavos).toBeGreaterThan(0);
    expect(fluxo7d.length).toBe(7);
    // Verifica que existe pelo menos 1 dia negativo e dias positivos nos 7 dias
    expect(fluxo7d.some((d) => d.saldoDiaCentavos < 0)).toBe(true);
    expect(fluxo7d.some((d) => d.saldoDiaCentavos > 0)).toBe(true);
    expect(indVendasHoje.quantidadeVendas).toBeGreaterThan(20);
    expect(histVendas.length).toBe(120);
    expect(totalHist).toBeGreaterThan(2000);
    expect(resumoCr.totalAbertoCentavos).toBeGreaterThan(0);
    expect(resumoCp.totalAbertoCentavos).toBeGreaterThan(0);
    expect(resumoOs.total).toBeGreaterThanOrEqual(800);
    expect(resumoOs.ativas).toBeGreaterThan(100);
    expect(buscaOsAntiga.length).toBe(1);
    expect(fechamentoCaixa.length).toBeGreaterThanOrEqual(5);
    expect(duracaoConsultasMs).toBeLessThan(250);

    // 6. Testa operações transacionais sobre a base populada (Baixa Fiado, Quitação Conta, Transição O.S., Estorno Venda)
    const [parcelaAberta] = await crRepo.listar({ status: 'ABERTO', limit: 1 });
    expect(parcelaAberta).toBeDefined();
    const restanteParcela = parcelaAberta.valorOriginalCentavos - parcelaAberta.valorPagoCentavos;

    // Proteção contra valor excedente (CHECK constraint)
    await expect(
      crRepo.baixarParcela({
        contaId: parcelaAberta.id,
        valorPagoCentavos: restanteParcela + 500,
        meioPagamentoId: 2,
      }),
    ).rejects.toThrow();

    // Baixa legítima hoje deve refletir imediatamente no resumo de caixa de HOJE!
    const antesHoje = await caixaRepo.obterResumoPeriodo(hojeRange.dataInicio, hojeRange.dataFim);
    await crRepo.baixarParcela({
      contaId: parcelaAberta.id,
      valorPagoCentavos: restanteParcela,
      meioPagamentoId: 2,
    });
    const depoisHoje = await caixaRepo.obterResumoPeriodo(hojeRange.dataInicio, hojeRange.dataFim);
    expect(depoisHoje.totalEntradasCentavos - antesHoje.totalEntradasCentavos).toBe(restanteParcela);

    // Quitação de conta a pagar hoje deve refletir imediatamente nas saídas de HOJE!
    const [contaPagarAberta] = await cpRepo.listar({ status: 'ABERTO', limit: 1 });
    expect(contaPagarAberta).toBeDefined();
    await cpRepo.pagarConta({
      contaId: contaPagarAberta.id,
      valorPagoCentavos: contaPagarAberta.valorCentavos,
      meioPagamentoId: 2,
    });
    const aposPagamentoHoje = await caixaRepo.obterResumoPeriodo(
      hojeRange.dataInicio,
      hojeRange.dataFim,
    );
    expect(aposPagamentoHoje.totalSaidasCentavos - depoisHoje.totalSaidasCentavos).toBe(
      contaPagarAberta.valorCentavos,
    );

    // Transição completa de uma O.S. em ORCAMENTO -> EM_ANDAMENTO -> CONCLUIDO -> CANCELADO
    const [orcamento] = await osRepo.listar({ status: 'ORCAMENTO', limit: 1 });
    expect(orcamento).toBeDefined();
    await osRepo.atualizarStatus(orcamento.id, 'EM_ANDAMENTO');
    await osRepo.atualizarStatus(orcamento.id, 'CONCLUIDO', { meioPagamentoId: 2 });
    await osRepo.atualizarStatus(orcamento.id, 'CANCELADO', { motivo: 'Teste de reversão sob carga' });

    // Estorno de venda concluída + Kardex
    const vendaConcluida = histVendas.find((v) => v.status === 'CONCLUIDO');
    expect(vendaConcluida).toBeDefined();
    await vendaRepo.cancelar(vendaConcluida!.id, 'Auditoria sob estresse');
    const kardexProd1 = await estRepo.listarKardex(1, 50);
    expect(kardexProd1.length).toBeGreaterThan(0);

    // 7. Exportação CSV em massa
    const csvVendas = gerarCsvVendas(
      histVendas.map((v) => ({
        codigoRegistro: v.codigoRegistro,
        createdAt: v.createdAt,
        clienteNome: v.clienteNome,
        meioPagamentoNome: v.meioPagamentoNome,
        valorTotalCentavos: v.valorTotalCentavos,
        taxaMaquininhaCentavos: v.taxaMaquininhaCentavos,
        valorLiquidoCentavos: v.valorLiquidoCentavos,
        status: v.status,
      })),
    );
    const csvCaixa = gerarCsvLivroCaixa(await caixaRepo.listar({ limit: 1000 }));
    const csvEstoque = gerarCsvEstoque(await prodRepo.listar({ limit: 1200 }));
    expect(csvVendas.split('\n').length).toBeGreaterThan(120);
    expect(csvCaixa.split('\n').length).toBeGreaterThan(1000);
    expect(csvEstoque.split('\n').length).toBeGreaterThan(1200);

    // 8. Reset limpo funciona sem erros de FK
    StressSeedService.limparTudo({ execSql: (sql) => sqlite.exec(sql) });
    const aposLimpeza = await prodRepo.obterContagemEstoque();
    expect(aposLimpeza.totalAtivos).toBe(0);
  }, 20_000);
});
