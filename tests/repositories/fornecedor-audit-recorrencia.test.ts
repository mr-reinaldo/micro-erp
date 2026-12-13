import { describe, expect, test } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { FornecedorRepository } from '@/repositories/fornecedor.repository';
import { AuditLogRepository } from '@/repositories/audit-log.repository';
import { ContaPagarRepository } from '@/repositories/conta-pagar.repository';
import { EstoqueRepository } from '@/repositories/estoque.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { ServicoRepository } from '@/repositories/servico.repository';
import { OrdemServicoRepository } from '@/repositories/ordem-servico.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';

describe('Repositories: Fornecedor, AuditLog LGPD, Recorrência Contas, Compra Integrada e Edição O.S.', () => {
  test('FornecedorRepository deve registrar INSERT, UPDATE e DELETE no audit_log', async () => {
    const { db, sqlite } = createTestDatabase();
    const fornRepo = new FornecedorRepository(db);
    const auditRepo = new AuditLogRepository(db);

    const forn = await fornRepo.criar({
      nome: 'Distribuidora Alfa Ltda',
      documento: '11.225.904/0001-09',
      telefone: '(11) 98765-4321',
      observacoes: 'Entrega às terças',
    });

    expect(forn.documento).toBe('11225904000109');

    await fornRepo.atualizar(forn.id, { contatoNome: 'Roberto Mendes' });
    await fornRepo.softDelete(forn.id);

    const logs = await auditRepo.listar({ tabela: 'fornecedores' });
    expect(logs.map((l) => l.acao)).toEqual(['DELETE', 'UPDATE', 'INSERT']);

    sqlite.close();
  });

  test('ContaPagarRepository.pagarConta deve gerar automaticamente a próxima parcela quando recorrenteMensal=true', async () => {
    const { db, sqlite } = createTestDatabase();
    const cpRepo = new ContaPagarRepository(db);

    const aluguelJan = await cpRepo.criar({
      descricao: 'Aluguel do Ponto Comercial',
      valorCentavos: 250000,
      dataVencimento: '2026-01-31',
      recorrenteMensal: true,
    });

    await cpRepo.pagarConta({
      contaId: aluguelJan.id,
      valorPagoCentavos: 250000,
      meioPagamentoId: 2, // Pix
      dataPagamento: '2026-01-30',
    });

    const abertas = await cpRepo.listar({ status: 'ABERTO' });
    expect(abertas).toHaveLength(1);
    expect(abertas[0].descricao).toBe('Aluguel do Ponto Comercial');
    // 2026-01-31 + 1 mês -> 2026-02-28 (clamp seguro de fevereiro!)
    expect(abertas[0].dataVencimento).toBe('2026-02-28');
    expect(abertas[0].recorrenteMensal).toBe(true);

    sqlite.close();
  });

  test('EstoqueRepository deve registrar compra integrada atualizando preço de custo e gerando Conta a Pagar', async () => {
    const { db, sqlite } = createTestDatabase();
    const prodRepo = new ProdutoRepository(db);
    const estRepo = new EstoqueRepository(db);
    const cpRepo = new ContaPagarRepository(db);

    const prod = await prodRepo.criar({
      nome: 'Cabo Flexível 2,5mm',
      precoCustoCentavos: 12000,
      precoVendaCentavos: 18500,
      estoqueAtual: 2,
      estoqueMinimo: 5,
      controlarEstoque: true,
    });

    // Verifica que aparece na view vw_estoque_critico inicialmente (2 <= 5)
    const criticosAntes = await prodRepo.listarEstoqueCriticoViaView();
    expect(criticosAntes.some((p) => p.id === prod.id)).toBe(true);

    await estRepo.registrarMovimentacao({
      produtoId: prod.id,
      tipoMovimento: 'ENTRADA_COMPRA',
      quantidade: 10,
      custoUnitarioCentavos: 13500,
      atualizarPrecoCustoProduto: true,
      motivo: 'NF 4510',
      lancamentoFinanceiro: {
        modo: 'CONTA_PAGAR',
        dataVencimentoYMD: '2026-12-20',
      },
    });

    const atualizado = await prodRepo.buscarPorId(prod.id);
    expect(atualizado?.estoqueAtual).toBe(12);
    expect(atualizado?.precoCustoCentavos).toBe(13500);

    const contas = await cpRepo.listar({ status: 'ABERTO' });
    expect(contas).toHaveLength(1);
    expect(contas[0].valorCentavos).toBe(135000); // 10 * 13500

    sqlite.close();
  });

  test('OrdemServicoRepository.atualizarAberta deve reconciliar estoque sem divergência em O.S. EM_ANDAMENTO e AuditLog deve exportar portabilidade LGPD', async () => {
    const { db, sqlite } = createTestDatabase();
    const cliRepo = new ClienteRepository(db);
    const prodRepo = new ProdutoRepository(db);
    const servRepo = new ServicoRepository(db);
    const osRepo = new OrdemServicoRepository(db);
    const auditRepo = new AuditLogRepository(db);

    const cli = await cliRepo.criar({
      nome: 'Helena Vasconcelos',
      telefone: '11998887766',
      consentimentoLgpdEm: '2026-12-01T10:00:00.000Z',
    });
    const peca = await prodRepo.criar({
      nome: 'Bateria Li-Ion 4000mAh',
      precoCustoCentavos: 5000,
      precoVendaCentavos: 11000,
      estoqueAtual: 10,
      estoqueMinimo: 2,
      controlarEstoque: true,
    });
    const maoObra = await servRepo.criar({
      nome: 'Troca de Bateria',
      valorPadraoCentavos: 8000,
      custoEstimadoCentavos: 0,
      garantiaDias: 90,
    });

    // Cria O.S. já EM_ANDAMENTO consumindo 1 peça (estoque: 10 -> 9)
    const os = await osRepo.criar({
      clienteId: cli.id,
      status: 'EM_ANDAMENTO',
      meioPagamentoId: 2,
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: maoObra.id,
          quantidade: 1,
          precoUnitarioCentavos: 8000,
          descricaoSnapshot: maoObra.nome,
        },
        {
          tipoItem: 'PRODUTO',
          produtoId: peca.id,
          quantidade: 1,
          precoUnitarioCentavos: 11000,
          custoUnitarioCentavos: 5000,
          descricaoSnapshot: peca.nome,
        },
      ],
    });

    expect((await prodRepo.buscarPorId(peca.id))?.estoqueAtual).toBe(9);

    // Edita a O.S. EM_ANDAMENTO alterando para 3 peças + acréscimo de R$ 15,00 (estoque: 9 + 1 - 3 = 7!)
    const editada = await osRepo.atualizarAberta(os.id, {
      acrescimoCentavos: 1500,
      itens: [
        {
          tipoItem: 'SERVICO',
          servicoId: maoObra.id,
          quantidade: 1,
          precoUnitarioCentavos: 8000,
          descricaoSnapshot: maoObra.nome,
        },
        {
          tipoItem: 'PRODUTO',
          produtoId: peca.id,
          quantidade: 3,
          precoUnitarioCentavos: 11000,
          custoUnitarioCentavos: 5000,
          descricaoSnapshot: peca.nome,
        },
      ],
    });

    expect((await prodRepo.buscarPorId(peca.id))?.estoqueAtual).toBe(7);
    expect(editada.valorTotalCentavos).toBe(8000 + 33000 + 1500); // 42500

    // Testa Portabilidade LGPD Art. 18 do titular
    const portabilidade = await auditRepo.gerarPortabilidadeTitular(cli.id);
    expect(portabilidade.titular.nome).toBe('Helena Vasconcelos');
    expect(portabilidade.registrosOperacoes).toHaveLength(1);

    sqlite.close();
  });
});
