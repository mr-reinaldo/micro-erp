import { describe, expect, it, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { ServicoRepository } from '@/repositories/servico.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import {
  RelatorioMeiRepository,
  TETO_ANUAL_MEI_PADRAO_CENTAVOS,
  TETO_MENSAL_MEI_CENTAVOS,
} from '@/repositories/relatorio-mei.repository';

describe('Repository: RelatorioMeiRepository (DASN-SIMEI)', () => {
  let ctx: ReturnType<typeof createTestDatabase>;

  beforeEach(() => {
    ctx = createTestDatabase();
  });

  it('deve separar exatamente Comércio (Produtos) e Serviços, ratear descontos sem sobra de centavos e calcular o teto proporcional', async () => {
    const prodRepo = new ProdutoRepository(ctx.db);
    const servRepo = new ServicoRepository(ctx.db);
    const vendaRepo = new VendaRepository(ctx.db);
    const meiRepo = new RelatorioMeiRepository(ctx.db);

    const prod = await prodRepo.criar({
      nome: 'Cabo USB-C',
      precoCustoCentavos: 1500,
      precoVendaCentavos: 5000,
      estoqueAtual: 100,
      controlarEstoque: true,
    });

    const serv = await servRepo.criar({
      nome: 'Troca de Conector',
      valorPadraoCentavos: 10000,
      custoEstimadoCentavos: 1000,
      garantiaDias: 90,
    });

    // Venda 1: 100% Comércio (2x R$ 50,00 = R$ 100,00)
    await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: prod.id,
          quantidade: 2,
          precoUnitarioCentavos: 5000,
          custoUnitarioCentavos: 1500,
          descricaoSnapshot: prod.nome,
        },
      ],
      pagamento: { meioPagamentoId: 1 },
    });

    // Venda 2: Mista (1x Produto R$ 50,00 + 1x Serviço R$ 100,00 = R$ 150,00 com R$ 15,00 de desconto = R$ 135,00)
    // Rateio esperado: Produto = 1/3 de 13500 = 4500; Serviço = 2/3 de 13500 = 9000
    await vendaRepo.criar({
      tipoOperacao: 'MISTO',
      descontoCentavos: 1500,
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: prod.id,
          quantidade: 1,
          precoUnitarioCentavos: 5000,
          custoUnitarioCentavos: 1500,
          descricaoSnapshot: prod.nome,
        },
        {
          tipoItem: 'SERVICO',
          servicoId: serv.id,
          quantidade: 1,
          precoUnitarioCentavos: 10000,
          custoUnitarioCentavos: 1000,
          descricaoSnapshot: serv.nome,
        },
      ],
      pagamento: { meioPagamentoId: 2 },
    });

    // Venda 3: Cancelada (NÃO deve entrar na DASN-SIMEI)
    const vendaCancelada = await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: prod.id,
          quantidade: 1,
          precoUnitarioCentavos: 5000,
          custoUnitarioCentavos: 1500,
          descricaoSnapshot: prod.nome,
        },
      ],
      pagamento: { meioPagamentoId: 1 },
    });
    await vendaRepo.cancelar(vendaCancelada.id);

    const anoAtual = new Date().getFullYear();
    const resumoAnoTodo = await meiRepo.obterResumoAnualDasn(anoAtual, 1);

    expect(resumoAnoTodo.quantidadeVendasConcluidas).toBe(2);
    expect(resumoAnoTodo.receitaComercioCentavos).toBe(14500); // 10000 + 4500
    expect(resumoAnoTodo.receitaServicosCentavos).toBe(9000);
    expect(resumoAnoTodo.receitaBrutaTotalCentavos).toBe(23500);
    expect(resumoAnoTodo.receitaComercioCentavos + resumoAnoTodo.receitaServicosCentavos).toBe(
      resumoAnoTodo.receitaBrutaTotalCentavos,
    );
    expect(resumoAnoTodo.limiteAnualCentavos).toBe(TETO_ANUAL_MEI_PADRAO_CENTAVOS);

    // Teste de teto proporcional (CNPJ aberto em Julho = 6 meses ativos = 6 * R$ 6.750,00)
    const resumoProporcional = await meiRepo.obterResumoAnualDasn(anoAtual, 7);
    expect(resumoProporcional.mesesAtivosNoAno).toBe(6);
    expect(resumoProporcional.limiteAnualCentavos).toBe(6 * TETO_MENSAL_MEI_CENTAVOS);
  });
});
