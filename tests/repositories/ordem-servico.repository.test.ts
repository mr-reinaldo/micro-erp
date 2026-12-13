import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { OrdemServicoRepository } from '@/repositories/ordem-servico.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { ServicoRepository } from '@/repositories/servico.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';

describe('Repository: OrdemServicoRepository (Gestão de O.S. & Orçamentos)', () => {
  let osRepo: OrdemServicoRepository;
  let produtoRepo: ProdutoRepository;
  let servicoRepo: ServicoRepository;
  let clienteRepo: ClienteRepository;
  let caixaRepo: CaixaRepository;
  let contaReceberRepo: ContaReceberRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    osRepo = new OrdemServicoRepository(db);
    produtoRepo = new ProdutoRepository(db);
    servicoRepo = new ServicoRepository(db);
    clienteRepo = new ClienteRepository(db);
    caixaRepo = new CaixaRepository(db);
    contaReceberRepo = new ContaReceberRepository(db);
  });

  it('deve criar um Orçamento com peças e serviços sem baixar estoque e sem lançar no caixa', async () => {
    // 1. Peça e Serviço
    const tela = await produtoRepo.criar({
      nome: 'Tela Frontal iPhone 11',
      precoCustoCentavos: 12000,
      precoVendaCentavos: 25000, // R$ 250,00
      estoqueAtual: 5,
      controlarEstoque: true,
    });

    const maoDeObra = await servicoRepo.criar({
      nome: 'Troca de Tela',
      valorPadraoCentavos: 10000, // R$ 100,00
      custoEstimadoCentavos: 0,
    });

    const cliente = await clienteRepo.criar({
      nome: 'Carlos Eduardo',
      telefone: '11988887777',
    });

    // 2. Cria Orçamento
    const os = await osRepo.criar({
      clienteId: cliente.id,
      status: 'ORCAMENTO',
      observacoes: 'Aparelho caiu no chão e display não acende',
      meioPagamentoId: 1, // Dinheiro
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: maoDeObra.id,
          descricaoSnapshot: 'Troca de Tela Frontal',
          quantidade: 1,
          precoUnitarioCentavos: 10000,
        },
        {
          tipoItem: 'PRODUTO',
          produtoId: tela.id,
          descricaoSnapshot: 'Tela Frontal iPhone 11 Original',
          quantidade: 1,
          precoUnitarioCentavos: 25000,
          custoUnitarioCentavos: 12000,
        },
      ],
    });

    expect(os.id).toBeDefined();
    expect(os.tipoOperacao).toBe('MISTO');
    expect(os.status).toBe('ORCAMENTO');
    // Total: 10000 + 25000 = 35000 centavos (R$ 350,00)
    expect(os.valorTotalCentavos).toBe(35000);

    // 3. Verifica que o estoque da peça NÃO foi baixado em orçamento
    const telaAtualizada = await produtoRepo.buscarPorId(tela.id);
    expect(telaAtualizada?.estoqueAtual).toBe(5);

    // 4. Verifica que NÃO gerou lançamento no caixa ainda
    const lancamentos = await caixaRepo.listar();
    expect(lancamentos.length).toBe(0);
  });

  it('deve concluir a O.S., baixando peças do estoque e lançando entrada no livro-caixa', async () => {
    const tela = await produtoRepo.criar({
      nome: 'Bateria Samsung A54',
      precoCustoCentavos: 4000,
      precoVendaCentavos: 9000, // R$ 90,00
      estoqueAtual: 10,
      controlarEstoque: true,
    });

    const maoDeObra = await servicoRepo.criar({
      nome: 'Troca de Bateria',
      valorPadraoCentavos: 6000, // R$ 60,00
    });

    const os = await osRepo.criar({
      status: 'ORCAMENTO',
      meioPagamentoId: 2, // PIX (taxa 0)
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: maoDeObra.id,
          descricaoSnapshot: 'Substituição de Bateria',
          quantidade: 1,
          precoUnitarioCentavos: 6000,
        },
        {
          tipoItem: 'PRODUTO',
          produtoId: tela.id,
          descricaoSnapshot: 'Bateria Original A54',
          quantidade: 1,
          precoUnitarioCentavos: 9000,
          custoUnitarioCentavos: 4000,
        },
      ],
    });

    // Conclui a O.S. com pagamento via PIX (meio 2)
    await osRepo.atualizarStatus(os.id, 'CONCLUIDO', { meioPagamentoId: 2 });

    // 1. Verifica status atualizado
    const osConcluida = await osRepo.buscarPorId(os.id);
    expect(osConcluida?.status).toBe('CONCLUIDO');

    // 2. Verifica estoque baixado (10 - 1 = 9)
    const telaAposConclusao = await produtoRepo.buscarPorId(tela.id);
    expect(telaAposConclusao?.estoqueAtual).toBe(9);

    // 3. Verifica entrada no livro-caixa (R$ 150,00)
    const resumo = await caixaRepo.obterResumoPeriodo();
    expect(resumo.totalEntradasCentavos).toBe(15000);
    expect(resumo.saldoLiquidoCentavos).toBe(15000);
  });

  it('deve concluir O.S. no Fiado e gerar conta a receber vinculada ao cliente', async () => {
    const cliente = await clienteRepo.criar({
      nome: 'Mariana Lima',
      telefone: '11977778888',
    });

    const maoDeObra = await servicoRepo.criar({
      nome: 'Formatação e Backup',
      valorPadraoCentavos: 12000, // R$ 120,00
    });

    const os = await osRepo.criar({
      clienteId: cliente.id,
      status: 'EM_ANDAMENTO',
      meioPagamentoId: 5, // Fiado
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: maoDeObra.id,
          descricaoSnapshot: 'Formatação Notebook Dell',
          quantidade: 1,
          precoUnitarioCentavos: 12000,
        },
      ],
    });

    await osRepo.atualizarStatus(os.id, 'CONCLUIDO', { meioPagamentoId: 5 });

    const contas = await contaReceberRepo.listar({ clienteId: cliente.id });
    expect(contas.length).toBe(1);
    expect(contas[0].valorOriginalCentavos).toBe(12000);
    expect(contas[0].status).toBe('ABERTO');
  });

  it('deve estornar peças e lançamentos financeiros ao cancelar uma O.S. concluída', async () => {
    const oleo = await produtoRepo.criar({
      nome: 'Óleo Motor 5W30',
      precoCustoCentavos: 3000,
      precoVendaCentavos: 5000,
      estoqueAtual: 4,
      controlarEstoque: true,
    });

    const os = await osRepo.criar({
      status: 'ORCAMENTO',
      meioPagamentoId: 1, // Dinheiro
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: oleo.id,
          descricaoSnapshot: 'Óleo 5W30 1L',
          quantidade: 2,
          precoUnitarioCentavos: 5000,
          custoUnitarioCentavos: 3000,
        },
      ],
    });

    // Conclui a O.S.
    await osRepo.atualizarStatus(os.id, 'CONCLUIDO');

    let oleoEstoque = await produtoRepo.buscarPorId(oleo.id);
    expect(oleoEstoque?.estoqueAtual).toBe(2); // 4 - 2 = 2

    // Cancela a O.S.
    await osRepo.atualizarStatus(os.id, 'CANCELADO', { motivo: 'Cliente desistiu do reparo' });

    const osCancelada = await osRepo.buscarPorId(os.id);
    expect(osCancelada?.status).toBe('CANCELADO');

    // Estoque deve ter sido estornado para 4
    oleoEstoque = await produtoRepo.buscarPorId(oleo.id);
    expect(oleoEstoque?.estoqueAtual).toBe(4);

    // Lançamento de caixa deve ter sido estornado
    const resumo = await caixaRepo.obterResumoPeriodo();
    expect(resumo.totalEntradasCentavos).toBe(0);
  });

  it('deve listar e filtrar ordens de serviço por status e busca', async () => {
    const cliente = await clienteRepo.criar({ nome: 'Lucas Silva' });
    const srv1 = await servicoRepo.criar({ nome: 'Troca de Teclado', valorPadraoCentavos: 15000 });
    const srv2 = await servicoRepo.criar({ nome: 'Revisão Freios', valorPadraoCentavos: 8000 });

    await osRepo.criar({
      clienteId: cliente.id,
      status: 'ORCAMENTO',
      observacoes: 'Conserto notebook Acer',
      meioPagamentoId: 1,
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: srv1.id,
          descricaoSnapshot: 'Troca de Teclado',
          quantidade: 1,
          precoUnitarioCentavos: 15000,
        },
      ],
    });

    await osRepo.criar({
      status: 'EM_ANDAMENTO',
      observacoes: 'Troca de pastilha de freio Palio',
      meioPagamentoId: 1,
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: srv2.id,
          descricaoSnapshot: 'Revisão Freios',
          quantidade: 1,
          precoUnitarioCentavos: 8000,
        },
      ],
    });

    const listaOrcamentos = await osRepo.listar({ status: 'ORCAMENTO' });
    expect(listaOrcamentos.length).toBe(1);
    expect(listaOrcamentos[0].clienteNome).toBe('Lucas Silva');

    const listaEmAndamento = await osRepo.listar({ status: 'EM_ANDAMENTO' });
    expect(listaEmAndamento.length).toBe(1);

    const buscaPorTexto = await osRepo.listar({ busca: 'notebook' });
    expect(buscaPorTexto.length).toBe(1);
  });

  it('deve baixar peças ao aprovar orçamento (ORCAMENTO -> EM_ANDAMENTO), não duplicar ao concluir e recalcular taxas', async () => {
    const peca = await produtoRepo.criar({
      nome: 'Conector Carga USB-C',
      precoCustoCentavos: 1500,
      precoVendaCentavos: 4000,
      estoqueAtual: 10,
      controlarEstoque: true,
    });
    const srv = await servicoRepo.criar({
      nome: 'Reparo em Placa',
      valorPadraoCentavos: 6000,
    });

    const os = await osRepo.criar({
      status: 'ORCAMENTO',
      meioPagamentoId: 2, // PIX inicialmente
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: peca.id,
          descricaoSnapshot: 'Conector Carga USB-C',
          quantidade: 2,
          precoUnitarioCentavos: 4000,
          custoUnitarioCentavos: 1500,
        },
        {
          tipoItem: 'SERVICO',
          servicoId: srv.id,
          descricaoSnapshot: 'Reparo em Placa',
          quantidade: 1,
          precoUnitarioCentavos: 6000,
        },
      ],
    });

    // Em orçamento: estoque intacto em 10
    expect((await produtoRepo.buscarPorId(peca.id))?.estoqueAtual).toBe(10);

    // Aprova e inicia O.S.: deve baixar 2 unidades -> 8
    await osRepo.atualizarStatus(os.id, 'EM_ANDAMENTO');
    expect((await produtoRepo.buscarPorId(peca.id))?.estoqueAtual).toBe(8);

    // Conclui trocando meio para Cartão de Crédito (id 4, taxa 3.49% = 349 bps sobre R$ 140,00 = 489 centavos)
    await osRepo.atualizarStatus(os.id, 'CONCLUIDO', { meioPagamentoId: 4 });
    expect((await produtoRepo.buscarPorId(peca.id))?.estoqueAtual).toBe(8);

    const resumo = await caixaRepo.obterResumoPeriodo();
    expect(resumo.totalTaxasCentavos).toBe(489);
    expect(resumo.totalEntradasCentavos).toBe(14000 - 489);
  });
});
