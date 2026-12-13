/**
 * Gerador Massivo de Dados Realistas de Estresse — Micro ERP ("Tinta & Brasa")
 *
 * Insere ~16.000+ registros interligados, matematicamente consistentes e 100% aderentes
 * a todas as CHECK constraints, UNIQUE indexes, Foreign Keys e Triggers do schema.sql:
 * - CPFs e CNPJs com dígitos verificadores Mod-11 reais
 * - Telefones fixos/celulares válidos e casos sem telefone
 * - 1.200 produtos em todas as 8 unidades (UN, KG, G, L, ML, M, CX, PCT), fracionados,
 *   nomes curtos e longos (80+ chars), saldos saudáveis, críticos, zerados e sem controle
 * - 180 serviços com garantias variadas (0 a 365 dias)
 * - 500 clientes (ativos, com/sem LGPD, com fiado vencido/hoje/parcial e anonimizados LGPD)
 * - 150 fornecedores com chaves Pix variadas
 * - 1.500 vendas PDV e Ordens de Serviço em todos os 4 status nos últimos 90 dias + Hoje
 * - ~4.200 itens vendidos, ~4.800 movimentações Kardex consistentes, ~850 parcelas de fiado,
 *   450 contas a pagar, ~2.500 lançamentos no livro-caixa e 600 logs de auditoria LGPD.
 */

export interface SqlExecutor {
  execSql: (sql: string) => void;
  queryScalar?: (sql: string) => number;
}

export interface StressSeedResult {
  duracaoMs: number;
  totais: {
    categorias: number;
    meiosPagamento: number;
    fornecedores: number;
    clientes: number;
    produtos: number;
    servicos: number;
    vendasEOs: number;
    itensVendaOs: number;
    movimentacoesKardex: number;
    contasReceber: number;
    contasPagar: number;
    livroCaixa: number;
    auditLog: number;
    totalGeral: number;
  };
}

export interface StressSeedScale {
  fornecedores?: number;
  clientes?: number;
  produtos?: number;
  servicos?: number;
  vendasPdv?: number;
  ordensServico?: number;
  contasPagarExtras?: number;
  lancamentosAvulsosCaixa?: number;
  logsAuditoria?: number;
  seed?: number;
}

/** PRNG determinístico rápido (Mulberry32) para reprodutibilidade e velocidade */
function createRng(seed: number) {
  let state = seed >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min: number, max: number): number {
      return Math.floor(this.next() * (max - min + 1)) + min;
    },
    pick<T>(arr: readonly T[]): T {
      return arr[Math.floor(this.next() * arr.length)];
    },
    chance(prob: number): boolean {
      return this.next() < prob;
    },
  };
}

function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  return `'${val.replace(/'/g, "''")}'`;
}

/** Gera CPF válido (11 dígitos numéricos com Mod-11 real) */
function gerarCpfValido(index: number): string {
  const baseStr = String((103456780 + index * 7919) % 899999999 + 100000000).padStart(9, '0');
  const d = baseStr.split('').map(Number);
  // Evita todos os dígitos iguais
  if (d.every((x) => x === d[0])) d[8] = (d[8] + 1) % 10;

  let s1 = 0;
  for (let i = 0; i < 9; i++) s1 += d[i] * (10 - i);
  const r1 = (s1 * 10) % 11;
  const dv1 = r1 === 10 ? 0 : r1;

  let s2 = 0;
  for (let i = 0; i < 9; i++) s2 += d[i] * (11 - i);
  s2 += dv1 * 2;
  const r2 = (s2 * 10) % 11;
  const dv2 = r2 === 10 ? 0 : r2;

  return `${baseStr}${dv1}${dv2}`;
}

/** Gera CNPJ válido (14 dígitos numéricos com Mod-11 real) */
function gerarCnpjValido(index: number): string {
  const raiz = String((11222333 + index * 3571) % 89999999 + 10000000).padStart(8, '0');
  const base = `${raiz}0001`;
  const d = base.split('').map(Number);
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const p2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let s1 = 0;
  for (let i = 0; i < 12; i++) s1 += d[i] * p1[i];
  const r1 = s1 % 11;
  const dv1 = r1 < 2 ? 0 : 11 - r1;

  let s2 = 0;
  for (let i = 0; i < 12; i++) s2 += d[i] * p2[i];
  s2 += dv1 * p2[12];
  const r2 = s2 % 11;
  const dv2 = r2 < 2 ? 0 : 11 - r2;

  return `${base}${dv1}${dv2}`;
}

function formatYMDLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makePastDate(daysAgo: number, hourLocal: number, minLocal: number): Date {
  const agora = new Date();
  const d = new Date(agora);
  d.setDate(d.getDate() - daysAgo);
  if (daysAgo === 0) {
    const maxHour = Math.max(0, agora.getHours() - 1);
    const clampedHour = Math.min(hourLocal, maxHour);
    const clampedMin = clampedHour === agora.getHours() ? Math.min(minLocal, agora.getMinutes()) : minLocal;
    d.setHours(clampedHour, clampedMin, 15, 250);
  } else {
    d.setHours(hourLocal, minLocal, 15, 250);
  }
  return d;
}

const PRENOMES = [
  'Ana', 'Carlos', 'Mariana', 'João', 'Fernanda', 'Lucas', 'Juliana', 'Rafael',
  'Patrícia', 'Roberto', 'Camila', 'Eduardo', 'Beatriz', 'Marcelo', 'Larissa', 'Gustavo',
  'Aline', 'Rodrigo', 'Vanessa', 'Thiago', 'Gabriela', 'Felipe', 'Renata', 'Bruno',
  'Letícia', 'André', 'Helena', 'Diego', 'Natália', 'Vitor', 'Daniela', 'Sérgio',
] as const;

const SOBRENOMES = [
  'Silva', 'Oliveira', 'Santos', 'Souza', 'Pereira', 'Ferreira', 'Almeida', 'Costa',
  'Rodrigues', 'Nascimento', 'Lima', 'Araújo', 'Barbosa', 'Ribeiro', 'Carvalho', 'Gomes',
  'Martins', 'Rocha', 'Teixeira', 'Mendes', 'Moreira', 'Cardoso', 'Monteiro', 'Freitas',
] as const;

const APELIDOS = [
  'da Padaria', 'Mecânico', 'do Salão', 'Vizinho', 'Obras', 'Restaurante',
  'Condomínio', 'Entrega Rápida', 'Centro', 'Vila Nova', 'Oficina Sul', 'Feirante',
] as const;

const PREFIXOS_FORNECEDOR = [
  'Distribuidora', 'Atacadista', 'Indústria', 'Importadora', 'Comercial',
  'Suprimentos', 'Logística', 'Representações', ' Central', ' Mercantil',
] as const;

const RAMOS_FORNECEDOR = [
  'Brasa Viva Alimentos', 'Horizonte Elétrica', 'Sul Peças Técnicas', 'Planalto Bebidas',
  'Atlântico Embalagens', 'Norte Ferragens', 'Vale Cafés Especiais', 'Pioneira Limpeza',
  'Estrela Informática', 'Alvorada Cosméticos', ' União Autopeças', 'Imperial Gráfica',
] as const;

const CATALOGO_PRODUTOS_SEMANTICO: { nome: string; catIdx: number; un: 'UN' | 'KG' | 'L' | 'M' | 'CX' | 'PCT' }[] = [
  { nome: 'Abajur Luminária LED Mesa Touch', catIdx: 6, un: 'UN' },
  { nome: 'Adaptador Hub USB-C HDMI 4K', catIdx: 3, un: 'UN' },
  { nome: 'Água Mineral Sem Gás Fonte Pura', catIdx: 1, un: 'UN' },
  { nome: 'Alicate Amperímetro Digital True RMS', catIdx: 5, un: 'UN' },
  { nome: 'Arroz Arbóreo Italiano Reserva', catIdx: 2, un: 'KG' },
  { nome: 'Azeite Extra Virgem Português', catIdx: 2, un: 'UN' },
  { nome: 'Bateria Selada Estacionária 12V', catIdx: 4, un: 'UN' },
  { nome: 'Biscoito Amanteigado Artesanal', catIdx: 2, un: 'PCT' },
  { nome: 'Bobina Térmica PDV 80mm x 40m', catIdx: 8, un: 'CX' },
  { nome: 'Cabo Flexível Antichama 2,5mm', catIdx: 5, un: 'M' },
  { nome: 'Cabo USB-C Turbo Trançado 100W', catIdx: 3, un: 'UN' },
  { nome: 'Café Torrado Especial Arábica', catIdx: 0, un: 'PCT' },
  { nome: 'Chave Catraca Reversível Cromo', catIdx: 5, un: 'UN' },
  { nome: 'Conector Hidráulico Alta Pressão', catIdx: 11, un: 'UN' },
  { nome: 'Detergente Neutro Concentrado 5L', catIdx: 7, un: 'L' },
  { nome: 'Disjuntor Bipolar DIN 32A Curva C', catIdx: 5, un: 'UN' },
  { nome: 'Espuma Limpadora Multiuso Técnica', catIdx: 7, un: 'UN' },
  { nome: 'Farinha de Trigo Especial Tipo 1', catIdx: 2, un: 'KG' },
  { nome: 'Filtro de Papel Costurado 103', catIdx: 0, un: 'CX' },
  { nome: 'Fita Isolante Profissional 20m', catIdx: 5, un: 'UN' },
  { nome: 'Fonte Carregadora Rápida 65W GaN', catIdx: 3, un: 'UN' },
  { nome: 'Garrafa Térmica Inox Parede Dupla', catIdx: 0, un: 'UN' },
  { nome: 'Lâmpada LED Bulbo 12W Branco Quente', catIdx: 6, un: 'UN' },
  { nome: 'Mouse Sem Fio Ergonômico Silencioso', catIdx: 9, un: 'UN' },
  { nome: 'Óleo Lubrificante Sintético 5W30', catIdx: 10, un: 'L' },
  { nome: 'Papel Toalha Interfolhado Branco', catIdx: 8, un: 'PCT' },
  { nome: 'Parafusadeira Impacto Brushless 20V', catIdx: 5, un: 'UN' },
  { nome: 'Pasta Térmica Prata Alta Condutividade', catIdx: 4, un: 'UN' },
  { nome: 'Película Vidro Temperado 3D Antirrisco', catIdx: 3, un: 'UN' },
  { nome: 'Queijo Minas Meia Cura Maturado', catIdx: 2, un: 'KG' },
  { nome: 'Refrigerante Cola Tradicional Gelado', catIdx: 1, un: 'UN' },
  { nome: 'Roteador Wi-Fi 6 Dual Band Gigabit', catIdx: 9, un: 'UN' },
  { nome: 'Sabonete Líquido Erva-Doce Refil', catIdx: 7, un: 'L' },
  { nome: 'SSD NVMe Gen4 Leitura 7000MB/s', catIdx: 9, un: 'UN' },
  { nome: 'Teclado Mecânico Compacto ABNT2', catIdx: 9, un: 'UN' },
  { nome: 'Válvula Esfera Latão Forjado 3/4', catIdx: 11, un: 'UN' },
];

const COMPLEMENTOS_PRODUTO = [
  '250g', '500g', '1kg', '2L', '500ml', 'Unidade', 'Caixa c/ 12', 'Pacote Econômico',
  'Linha Profissional', 'Série Ouro', 'Edição Balcão', 'Alta Durabilidade Industrial Extra Longa p/ Uso Severo',
] as const;

const NOMES_SERVICOS_BASE = [
  'Manutenção Preventiva Completa', 'Troca de Tela Display Original', 'Formatação e Backup Seguro',
  'Limpeza Química de Placa Lógica', 'Instalação Elétrica Residencial', 'Revisão Hidráulica Geral',
  'Regulagem e Afiação Técnica', 'Diagnóstico Avançado em Bancada', 'Troca de Bateria c/ Vedação',
  'Solda BGA e Microcomponentes', 'Configuração de Rede Wi-Fi Mesh', 'Higienização de Ar-Condicionado',
  'Montagem de Painel e Suporte', 'Polimento Técnico Cristalizado', 'Consultoria Presencial Hora',
] as const;

const EQUIPAMENTOS_OS = [
  'Notebook Dell Inspiron 15 · Não carrega bateria e aquece na fonte',
  'iPhone 13 Pro 256GB · Tela trincada no canto inferior + troca de película',
  'Cafeteira Expresso Italiana 2 Grupos · Vazamento na válvula de vapor',
  'PC Gamer Ryzen 7 · Reiniciando sob carga gráfica pesada',
  'Impressora Térmica Não-Fiscal 80mm · Guilhotina travando no corte',
  'Ar-Condicionado Inverter 12.000 BTUs · Código de erro E4 no painel',
  'Furadeira de Bancada Trifásica · Ruído no rolamento do mandril',
  'Tablet Samsung Galaxy Tab · Conector USB-C com mau contato',
] as const;

const DESPESAS_DESCRICOES = [
  'Conta de Energia Elétrica Comercial', 'Aluguel do Ponto Comercial', 'Internet Fibra Dedicada CNPJ',
  'Água e Saneamento Básico', 'Guia DAS Simples Nacional / MEI', 'Boleto Reposição de Estoque',
  'Manutenção da Maquininha / Sistema', 'Frete e Motoboy Entregas', 'Material de Embalagem e Sacolas',
  'Contador e Escrituração Mensal', 'Seguro Empresarial Contra Roubo', 'Taxa de Alvará Municipal',
] as const;

export const StressSeedService = {
  /**
   * Limpa de forma segura todos os registros operacionais respeitando a ordem de FKs,
   * restaurando os 5 meios de pagamento originais do schema.sql.
   */
  limparTudo(executor: SqlExecutor): void {
    executor.execSql(`
      BEGIN IMMEDIATE;
      DELETE FROM livro_caixa;
      DELETE FROM contas_receber;
      DELETE FROM contas_pagar;
      DELETE FROM movimentacoes_estoque;
      DELETE FROM registros_itens;
      DELETE FROM registros_venda_os;
      DELETE FROM produtos;
      DELETE FROM servicos;
      DELETE FROM clientes;
      DELETE FROM fornecedores;
      DELETE FROM categorias;
      DELETE FROM audit_log;
      DELETE FROM meios_pagamento WHERE id > 5;
      UPDATE meios_pagamento SET deleted_at = NULL, ativo = 1 WHERE id <= 5;
      INSERT OR IGNORE INTO meios_pagamento (id, nome, tipo, taxa_percentual_bps, prazo_recebimento_dias, permite_parcelamento) VALUES
        (1, 'Dinheiro', 'DINHEIRO', 0, 0, 0),
        (2, 'Pix', 'PIX', 0, 0, 0),
        (3, 'Cartão de Débito', 'DEBITO', 149, 1, 0),
        (4, 'Cartão de Crédito', 'CREDITO', 349, 30, 1),
        (5, 'Fiado / Caderneta', 'FIADO', 0, 30, 1);
      COMMIT;
    `);
  },

  /**
   * Popula o banco SQLite/SQLCipher em uma única transação atômica ultra-rápida
   * com ~16.000+ registros cobrindo 100% das telas, filtros, estados e gráficos.
   */
  executarCargaMassiva(
    executor: SqlExecutor,
    escala: StressSeedScale = {},
  ): StressSeedResult {
    const t0 = Date.now();
    const rng = createRng(escala.seed ?? 20261205);

    const qtdFornecedores = escala.fornecedores ?? 220;
    const qtdClientes = escala.clientes ?? 700;
    const qtdProdutos = escala.produtos ?? 1800;
    const qtdServicos = escala.servicos ?? 250;
    const qtdVendasPdv = escala.vendasPdv ?? 2400;
    const qtdOrdensServico = escala.ordensServico ?? 800;
    const qtdContasPagarExtras = escala.contasPagarExtras ?? 650;
    const qtdCaixaAvulso = escala.lancamentosAvulsosCaixa ?? 500;
    const qtdAudit = escala.logsAuditoria ?? 800;

    // Reset prévio dentro da rotina para garantir idempotência sem colisão de EAN/códigos
    this.limparTudo(executor);

    const hoje = new Date();
    const hojeYMD = formatYMDLocal(hoje);
    const agoraIso = hoje.toISOString();

    const chunks: string[] = ['BEGIN IMMEDIATE;'];

    // ── 1. Configurações da Loja ──────────────────────────────────────────
    chunks.push(`
      INSERT OR REPLACE INTO app_configuracoes (chave, valor, updated_at) VALUES
        ('loja_nome_fantasia', 'Empório & Assistência Tinta & Brasa', ${sqlStr(agoraIso)}),
        ('loja_responsavel', 'Marina Oliveira', ${sqlStr(agoraIso)}),
        ('loja_documento', ${sqlStr(gerarCnpjValido(1))}, ${sqlStr(agoraIso)}),
        ('loja_telefone', '11987654321', ${sqlStr(agoraIso)}),
        ('loja_email', 'contato@tintaebrasa.com.br', ${sqlStr(agoraIso)}),
        ('backup_frequencia', 'DIARIO', ${sqlStr(agoraIso)}),
        ('ultimo_backup_em', ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});
    `);

    // ── 2. Categorias (32 categorias cobrindo todos os 4 tipos + 2 excluídas) ──
    const coresPaleta = [
      '#0F6B73', '#FF7043', '#0D7A5F', '#B86208', '#C92A42',
      '#2563EB', '#7C3AED', '#DB2777', '#059669', '#D97706',
    ];
    const catsProduto = [
      'Cafés & Torrefação', 'Bebidas & Refrigerantes', 'Mercearia & Empório',
      'Cabos & Carregadores', 'Peças de Reposição', 'Ferramentas & Elétrica',
      'Iluminação & LED', 'Limpeza & Higiene', 'Embalagens & Descartáveis',
      'Informática & Periféricos', 'Automotivo & Lubrificantes',
      'Materiais Hidráulicos e Conexões Especiais de Alta Pressão',
    ];
    const catsServico = [
      'Assistência Técnica Celulares', 'Manutenção de Notebooks',
      'Instalações Elétricas', 'Serviços Hidráulicos', 'Regulagem & Bancada',
      'Consultoria & Visita Técnica', 'Higienização & Climatização',
    ];
    const catsDespesa = [
      'Aluguel & Condomínio', 'Energia, Água & Internet', 'Impostos & Taxas MEI',
      'Fornecedores & Boletos', 'Fretes & Entregas', 'Manutenção Predial',
      'Marketing & Divulgação', 'Despesas Bancárias',
    ];
    const catsReceita = [
      'Vendas de Balcão', 'Prestação de Serviços', 'Rendimentos & Aportes',
    ];

    let catIdSeq = 1;
    const prodCatIds: number[] = [];
    const servCatIds: number[] = [];
    const despCatIds: number[] = [];

    for (const nome of catsProduto) {
      const id = catIdSeq++;
      prodCatIds.push(id);
      const cor = coresPaleta[id % coresPaleta.length];
      chunks.push(
        `INSERT INTO categorias (id, nome, tipo, cor_hex, created_at, updated_at) VALUES (${id}, ${sqlStr(nome)}, 'PRODUTO', ${sqlStr(cor)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );
    }
    for (const nome of catsServico) {
      const id = catIdSeq++;
      servCatIds.push(id);
      const cor = coresPaleta[id % coresPaleta.length];
      chunks.push(
        `INSERT INTO categorias (id, nome, tipo, cor_hex, created_at, updated_at) VALUES (${id}, ${sqlStr(nome)}, 'SERVICO', ${sqlStr(cor)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );
    }
    for (const nome of catsDespesa) {
      const id = catIdSeq++;
      despCatIds.push(id);
      const cor = coresPaleta[id % coresPaleta.length];
      chunks.push(
        `INSERT INTO categorias (id, nome, tipo, cor_hex, created_at, updated_at) VALUES (${id}, ${sqlStr(nome)}, 'DESPESA', ${sqlStr(cor)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );
    }
    for (const nome of catsReceita) {
      const id = catIdSeq++;
      const cor = coresPaleta[id % coresPaleta.length];
      chunks.push(
        `INSERT INTO categorias (id, nome, tipo, cor_hex, created_at, updated_at) VALUES (${id}, ${sqlStr(nome)}, 'RECEITA', ${sqlStr(cor)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );
    }
    // 2 categorias soft-deleted
    chunks.push(
      `INSERT INTO categorias (id, nome, tipo, cor_hex, deleted_at) VALUES (${catIdSeq++}, 'Categoria Antiga Desativada', 'PRODUTO', '#64748B', ${sqlStr(agoraIso)});`,
      `INSERT INTO categorias (id, nome, tipo, cor_hex, deleted_at) VALUES (${catIdSeq++}, 'Serviço Sazonal Encerrado', 'SERVICO', '#64748B', ${sqlStr(agoraIso)});`,
    );
    const totalCategorias = catIdSeq - 1;

    // ── 3. Meios de Pagamento Extras (total 10 meios, incluindo taxas fixas e bps) ──
    chunks.push(`
      INSERT INTO meios_pagamento (id, nome, tipo, taxa_percentual_bps, taxa_fixa_centavos, prazo_recebimento_dias, permite_parcelamento, ativo) VALUES
        (6, 'Crédito Parcelado 3x', 'CREDITO', 549, 99, 30, 1, 1),
        (7, 'Crédito Parcelado 6x', 'CREDITO', 890, 0, 30, 1, 1),
        (8, 'Vale Alimentação / Refeição', 'OUTRO', 650, 0, 14, 0, 1),
        (9, 'Boleto Comercial', 'OUTRO', 0, 349, 2, 0, 1),
        (10, 'Maquininha Antiga (Inativa)', 'CREDITO', 499, 0, 30, 0, 0);
    `);
    const meiosAtivosAvista: { id: number; nome: string; tipo: string; bps: number; fixa: number }[] = [
      { id: 1, nome: 'Dinheiro', tipo: 'DINHEIRO', bps: 0, fixa: 0 },
      { id: 2, nome: 'Pix', tipo: 'PIX', bps: 0, fixa: 0 },
      { id: 3, nome: 'Cartão de Débito', tipo: 'DEBITO', bps: 149, fixa: 0 },
      { id: 4, nome: 'Cartão de Crédito', tipo: 'CREDITO', bps: 349, fixa: 0 },
      { id: 6, nome: 'Crédito Parcelado 3x', tipo: 'CREDITO', bps: 549, fixa: 99 },
      { id: 7, nome: 'Crédito Parcelado 6x', tipo: 'CREDITO', bps: 890, fixa: 0 },
      { id: 8, nome: 'Vale Alimentação / Refeição', tipo: 'OUTRO', bps: 650, fixa: 0 },
      { id: 9, nome: 'Boleto Comercial', tipo: 'OUTRO', bps: 0, fixa: 349 },
    ];

    // ── 4. Fornecedores (150 fornecedores) ────────────────────────────────
    const fornAtivosIds: number[] = [];
    for (let i = 1; i <= qtdFornecedores; i++) {
      const nome = `${rng.pick(PREFIXOS_FORNECEDOR)} ${rng.pick(RAMOS_FORNECEDOR)} #${i}`;
      const contato = `${rng.pick(PRENOMES)} ${rng.pick(SOBRENOMES)}`;
      const ddd = rng.int(11, 85);
      const tel = `${ddd}9${rng.int(70000000, 99999999)}`;
      const doc = i % 7 === 0 ? gerarCpfValido(5000 + i) : gerarCnpjValido(i + 10);
      const chavePix =
        i % 3 === 0
          ? doc
          : i % 3 === 1
          ? `financeiro${i}@fornecedor-br.com.br`
          : `+55${tel}`;
      const obs = i % 4 === 0 ? 'Entrega às terças e quintas · Faturamento 28 dias' : null;
      const deleted = i > qtdFornecedores - 5 ? agoraIso : null;
      if (!deleted) fornAtivosIds.push(i);

      chunks.push(
        `INSERT INTO fornecedores (id, nome, contato_nome, telefone, documento, chave_pix, observacoes, created_at, updated_at, deleted_at) VALUES (${i}, ${sqlStr(nome.trim())}, ${sqlStr(contato)}, ${sqlStr(tel)}, ${sqlStr(doc)}, ${sqlStr(chavePix)}, ${sqlStr(obs)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)}, ${sqlStr(deleted)});`,
      );
    }

    // ── 5. Clientes (500 clientes, incluindo LGPD consentidos, sem telefone e anonimizados) ──
    const cliAtivosIds: number[] = [];
    for (let i = 1; i <= qtdClientes; i++) {
      const isAnonimizado = i > qtdClientes - 10;
      const isSoftDeleted = !isAnonimizado && i > qtdClientes - 15;

      if (isAnonimizado) {
        chunks.push(
          `INSERT INTO clientes (id, nome, apelido, telefone, documento, endereco, limite_fiado_centavos, observacoes, consentimento_lgpd_em, created_at, updated_at, deleted_at) VALUES (${i}, ${sqlStr(`CLIENTE ANONIMIZADO #${i}`)}, NULL, NULL, NULL, NULL, 0, 'Dados pessoais anonimizados conforme LGPD.', NULL, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
        );
        continue;
      }

      const nome = `${rng.pick(PRENOMES)} ${rng.pick(SOBRENOMES)} ${rng.pick(SOBRENOMES)}`;
      const apelido = i % 3 === 0 ? `${rng.pick(PRENOMES)} ${rng.pick(APELIDOS)}` : null;
      const ddd = rng.int(11, 85);
      // 8% sem telefone para testar UI sem botão WhatsApp
      const tel = i % 12 === 0 ? null : `${ddd}9${rng.int(80000000, 99999999)}`;
      const doc = i % 9 === 0 ? gerarCnpjValido(2000 + i) : gerarCpfValido(i);
      const end =
        i % 2 === 0
          ? `Rua das Acácias, ${rng.int(10, 2450)} - Centro`
          : `Av. Brasil, ${rng.int(100, 5900)} · Sala ${rng.int(1, 40)}`;
      const limite = rng.pick([0, 15000, 30000, 50000, 100000, 250000, 500000, 1500000]);
      const lgpdEm = i % 5 === 0 ? null : makePastDate(rng.int(1, 120), 10, 30).toISOString();
      const deleted = isSoftDeleted ? agoraIso : null;

      if (!deleted) cliAtivosIds.push(i);

      chunks.push(
        `INSERT INTO clientes (id, nome, apelido, telefone, documento, endereco, limite_fiado_centavos, observacoes, consentimento_lgpd_em, created_at, updated_at, deleted_at) VALUES (${i}, ${sqlStr(nome)}, ${sqlStr(apelido)}, ${sqlStr(tel)}, ${sqlStr(doc)}, ${sqlStr(end)}, ${limite}, ${sqlStr(i % 6 === 0 ? 'Cliente recorrente — prefere cobrança via Pix' : null)}, ${sqlStr(lgpdEm)}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)}, ${sqlStr(deleted)});`,
      );
    }

    // ── 6. Produtos (1.200 produtos + Kardex de entrada inicial alto) ─────
    const unidades = ['UN', 'KG', 'G', 'L', 'ML', 'M', 'CX', 'PCT'] as const;
    interface ProdSeedMeta {
      id: number;
      nome: string;
      custo: number;
      venda: number;
      estoqueAtual: number;
      estoqueMinimo: number;
      controlar: boolean;
      fracionado: boolean;
    }
    const prodsMeta: ProdSeedMeta[] = [];
    let kardexCount = 0;

    for (let i = 1; i <= qtdProdutos; i++) {
      const itemBase = CATALOGO_PRODUTOS_SEMANTICO[(i - 1) % CATALOGO_PRODUTOS_SEMANTICO.length];
      const compl = COMPLEMENTOS_PRODUTO[(i * 5) % COMPLEMENTOS_PRODUTO.length];
      const seriePrefix = String.fromCharCode(65 + ((i * 7) % 26)) + String((i % 90) + 10);
      const nome = `${seriePrefix} · ${itemBase.nome} ${compl}`;
      const ean = i % 15 === 0 ? null : `78989${String(10000000 + i).slice(1)}`;
      const catId = prodCatIds[itemBase.catIdx % prodCatIds.length];
      const fornId = fornAtivosIds[i % fornAtivosIds.length];
      const un = i % 16 === 0 ? unidades[(i / 16) % unidades.length | 0] : itemBase.un;
      const controlar = i % 24 !== 0; // ~96% controlam estoque, ~4% sob demanda

      // Escalas variadas de preço (de R$ 0,75 até R$ 8.990,00)
      let custo = rng.int(150, 12000);
      let venda = Math.round(custo * (1.35 + rng.next() * 0.95));
      if (i % 50 === 0) {
        // High-ticket
        custo = rng.int(180000, 520000);
        venda = Math.round(custo * 1.42);
      } else if (i % 45 === 0) {
        // Micro-preço
        custo = 40;
        venda = 99;
      } else if (i % 90 === 0) {
        // Custo zero (produção própria)
        custo = 0;
        venda = rng.int(1500, 6500);
      }

      const min = un === 'KG' || un === 'M' ? 5.5 : rng.int(3, 25);
      // Saldo inicial amplo (500..900) para suportar todas as baixas das vendas sem falhar trigger
      const saldoInicial = controlar ? rng.int(550, 950) : 0;

      prodsMeta.push({
        id: i,
        nome,
        custo,
        venda,
        estoqueAtual: saldoInicial,
        estoqueMinimo: min,
        controlar,
        fracionado: un === 'KG' || un === 'M' || un === 'L',
      });

      chunks.push(
        `INSERT INTO produtos (id, codigo_barras, nome, descricao, categoria_id, fornecedor_padrao_id, unidade_medida, preco_custo_centavos, preco_venda_centavos, estoque_atual, estoque_minimo, controlar_estoque, created_at, updated_at) VALUES (${i}, ${sqlStr(ean)}, ${sqlStr(nome)}, ${sqlStr(`Mercadoria catalogada ref. #${i}`)}, ${catId}, ${fornId}, ${sqlStr(un)}, ${custo}, ${venda}, ${saldoInicial}, ${min}, ${controlar ? 1 : 0}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );

      if (controlar && saldoInicial > 0) {
        const dtEntrada = makePastDate(88, 8, 30).toISOString();
        chunks.push(
          `INSERT INTO movimentacoes_estoque (produto_id, fornecedor_id, tipo_movimento, quantidade, saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo, data_movimento, created_at) VALUES (${i}, ${fornId}, 'ENTRADA_COMPRA', ${saldoInicial}, 0, ${saldoInicial}, ${custo}, 'Carga inicial de inventário e NF de entrada', ${sqlStr(dtEntrada)}, ${sqlStr(dtEntrada)});`,
        );
        kardexCount++;
      }
    }

    // ── 7. Serviços (180 serviços) ────────────────────────────────────────
    interface ServSeedMeta {
      id: number;
      nome: string;
      valor: number;
      custo: number;
    }
    const servsMeta: ServSeedMeta[] = [];
    for (let i = 1; i <= qtdServicos; i++) {
      const base = NOMES_SERVICOS_BASE[(i - 1) % NOMES_SERVICOS_BASE.length];
      const codRef = String.fromCharCode(65 + ((i * 11) % 26)) + String(i).padStart(3, '0');
      const nome = `${codRef} · ${base}`;
      const catId = servCatIds[(i - 1) % servCatIds.length];
      const valor = rng.int(3500, 48000);
      const custo = Math.round(valor * 0.22);
      const garantia = rng.pick([0, 15, 30, 90, 180, 365]);

      servsMeta.push({ id: i, nome, valor, custo });

      chunks.push(
        `INSERT INTO servicos (id, nome, descricao, categoria_id, valor_padrao_centavos, custo_estimado_centavos, garantia_dias, created_at, updated_at) VALUES (${i}, ${sqlStr(nome)}, ${sqlStr('Serviço técnico especializado com checklist completo.')}, ${catId}, ${valor}, ${custo}, ${garantia}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );
    }

    // ── 8. Vendas PDV (1.100) & Ordens de Serviço (400) = 1.500 registros ─
    let regIdSeq = 1;
    let itensCount = 0;
    let crIdSeq = 1;
    let caixaCount = 0;

    // 8.1 Vendas PDV distribuídas em Hoje (0), últimos 7 dias (1..6) e até 90 dias atrás
    for (let v = 1; v <= qtdVendasPdv; v++) {
      const regId = regIdSeq++;

      // Concentra volume realista hoje e na última semana, e espalha o resto em 90 dias
      let daysAgo: number;
      if (v <= 32) {
        daysAgo = 0; // Hoje!
      } else if (v <= 210) {
        daysAgo = (v % 6) + 1; // Últimos 6 dias!
      } else {
        daysAgo = rng.int(7, 89);
      }

      const dtReg = makePastDate(daysAgo, rng.int(8, 19), rng.int(0, 59));
      const isoReg = dtReg.toISOString();
      const ymdReg = formatYMDLocal(dtReg);

      const isCancelado = v % 18 === 0; // ~5.5% estornadas
      const isFiado = !isCancelado && v % 8 === 0; // ~12% no fiado
      const status = isCancelado ? 'CANCELADO' : 'CONCLUIDO';

      const cliId =
        isFiado || rng.chance(0.55) ? rng.pick(cliAtivosIds) : null;

      const meio = isFiado
        ? { id: 5, nome: 'Fiado / Caderneta', tipo: 'FIADO', bps: 0, fixa: 0 }
        : rng.pick(meiosAtivosAvista);

      const parcelas = isFiado ? rng.pick([1, 2, 3, 4]) : meio.id === 6 ? 3 : meio.id === 7 ? 6 : 1;

      const numItens = rng.int(1, 4);
      const usarServicoTambem = v % 10 === 0;
      const tipoOp = usarServicoTambem ? 'MISTO' : 'VENDA';

      interface ItemGerado {
        tipo: 'PRODUTO' | 'SERVICO';
        prod?: ProdSeedMeta;
        serv?: ServSeedMeta;
        qtd: number;
        preco: number;
        custo: number;
        sub: number;
        desc: string;
      }
      const itensGerados: ItemGerado[] = [];

      for (let k = 0; k < numItens; k++) {
        if (usarServicoTambem && k === numItens - 1) {
          const sv = rng.pick(servsMeta);
          itensGerados.push({
            tipo: 'SERVICO',
            serv: sv,
            qtd: 1,
            preco: sv.valor,
            custo: sv.custo,
            sub: sv.valor,
            desc: sv.nome,
          });
        } else {
          // Escolhe produto com estoque folgado
          const pr = prodsMeta[(v * 7 + k * 31) % prodsMeta.length];
          const qtd = pr.fracionado ? 1.5 : rng.int(1, 3);
          if (pr.controlar && pr.estoqueAtual < qtd + 10) continue;
          const sub = Math.round(qtd * pr.venda);
          const cst = Math.round(qtd * pr.custo);
          if (pr.controlar) {
            pr.estoqueAtual -= qtd; // espelha a baixa que trg_baixa_estoque_venda fará
          }
          itensGerados.push({
            tipo: 'PRODUTO',
            prod: pr,
            qtd,
            preco: pr.venda,
            custo: pr.custo,
            sub,
            desc: pr.nome,
          });
          if (pr.controlar) kardexCount++; // trigger insere 1 linha SAIDA_VENDA
          void cst;
        }
      }

      if (itensGerados.length === 0) {
        const sv = servsMeta[0];
        itensGerados.push({
          tipo: 'SERVICO',
          serv: sv,
          qtd: 1,
          preco: sv.valor,
          custo: sv.custo,
          sub: sv.valor,
          desc: sv.nome,
        });
      }

      const subtotal = itensGerados.reduce((s, x) => s + x.sub, 0);
      const custoTotal = itensGerados.reduce((s, x) => s + Math.round(x.qtd * x.custo), 0);
      const desconto = v % 7 === 0 ? Math.min(Math.round(subtotal * 0.05), 2500) : 0;
      const total = Math.max(100, subtotal - desconto);
      const parcelasEfetivas = isFiado && total < 4000 ? 1 : parcelas;
      const taxa =
        meio.tipo === 'DINHEIRO' || meio.tipo === 'PIX' || meio.tipo === 'FIADO'
          ? 0
          : Math.round((total * meio.bps) / 10000) + meio.fixa;
      const liquido = Math.max(0, total - taxa);
      const obs = isCancelado ? 'Cancelamento: Estorno de conferência no balcão' : null;

      chunks.push(
        `INSERT INTO registros_venda_os (id, tipo_operacao, status, cliente_id, meio_pagamento_id, parcelas, subtotal_centavos, desconto_centavos, acrescimo_centavos, valor_total_centavos, custo_total_centavos, taxa_maquininha_centavos, valor_liquido_centavos, observacoes, data_registro, created_at, updated_at) VALUES (${regId}, ${sqlStr(tipoOp)}, ${sqlStr(status)}, ${cliId ?? 'NULL'}, ${meio.id}, ${parcelasEfetivas}, ${subtotal}, ${desconto}, 0, ${total}, ${custoTotal}, ${taxa}, ${liquido}, ${sqlStr(obs)}, ${sqlStr(isoReg)}, ${sqlStr(isoReg)}, ${sqlStr(isoReg)});`,
      );

      for (const it of itensGerados) {
        itensCount++;
        chunks.push(
          `INSERT INTO registros_itens (registro_id, tipo_item, produto_id, servico_id, descricao_snapshot, quantidade, preco_unitario_centavos, custo_unitario_centavos, desconto_item_centavos, subtotal_centavos, created_at) VALUES (${regId}, ${sqlStr(it.tipo)}, ${it.prod ? it.prod.id : 'NULL'}, ${it.serv ? it.serv.id : 'NULL'}, ${sqlStr(it.desc)}, ${it.qtd}, ${it.preco}, ${it.custo}, 0, ${it.sub}, ${sqlStr(isoReg)});`,
        );

        // Se a venda está CANCELADA, o trigger baixou no INSERT acima; devolvemos via ESTORNO + UPDATE saldo!
        if (isCancelado && it.prod && it.prod.controlar) {
          const ant = it.prod.estoqueAtual;
          const pos = Number((ant + it.qtd).toFixed(3));
          it.prod.estoqueAtual = pos;
          chunks.push(
            `UPDATE produtos SET estoque_atual = ${pos} WHERE id = ${it.prod.id};`,
            `INSERT INTO movimentacoes_estoque (produto_id, registro_venda_id, tipo_movimento, quantidade, saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo, data_movimento, created_at) VALUES (${it.prod.id}, ${regId}, 'ESTORNO', ${it.qtd}, ${ant}, ${pos}, ${it.custo}, ${sqlStr(`Estorno automático REG-${String(regId).padStart(6, '0')}`)}, ${sqlStr(isoReg)}, ${sqlStr(isoReg)});`,
          );
          kardexCount++;
        }
      }

      const codReg = `REG-${String(regId).padStart(6, '0')}`;

      if (!isCancelado) {
        if (isFiado && cliId) {
          const valBase = Math.floor(total / parcelasEfetivas);
          const resto = total - valBase * parcelasEfetivas;

          for (let p = 1; p <= parcelasEfetivas; p++) {
            const cid = crIdSeq++;
            const valParcela = p === 1 ? valBase + resto : valBase;
            const vencDate = new Date(dtReg);
            vencDate.setDate(vencDate.getDate() + p * 15 - 20); // gera vencidas, vencendo hoje e futuras!
            const vencYmd = p === 1 && v % 16 === 0 ? hojeYMD : formatYMDLocal(vencDate);

            // Distribui status: PAGO, PARCIAL, ABERTO
            let stCr: 'ABERTO' | 'PARCIAL' | 'PAGO' = 'ABERTO';
            let pagoCr = 0;
            let ultPag: string | null = null;

            if (daysAgo > 25 && p === 1 && v % 3 === 0) {
              stCr = 'PAGO';
              pagoCr = valParcela;
              ultPag = ymdReg;
            } else if (v % 5 === 0 && p === 1 && valParcela >= 400) {
              stCr = 'PARCIAL';
              pagoCr = Math.floor(valParcela / 2);
              ultPag = hojeYMD;
            }

            chunks.push(
              `INSERT INTO contas_receber (id, cliente_id, registro_venda_id, descricao, numero_parcela, total_parcelas, valor_original_centavos, valor_pago_centavos, status, data_vencimento, data_ultimo_pagamento, created_at, updated_at) VALUES (${cid}, ${cliId}, ${regId}, ${sqlStr(`Venda ${codReg} (${p}/${parcelasEfetivas})`)}, ${p}, ${parcelasEfetivas}, ${valParcela}, ${pagoCr}, ${sqlStr(stCr)}, ${sqlStr(vencYmd)}, ${sqlStr(ultPag)}, ${sqlStr(isoReg)}, ${sqlStr(isoReg)});`,
            );

            if (pagoCr > 0) {
              const dtBaixaIso = stCr === 'PARCIAL' ? makePastDate(0, 11, 15).toISOString() : isoReg;
              chunks.push(
                `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, conta_receber_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('ENTRADA', 'RECEBIMENTO_FIADO', ${sqlStr(`Recebimento Fiado ${codReg} - Parc. ${p}/${parcelasEfetivas}`)}, 2, ${cid}, ${pagoCr}, 0, ${pagoCr}, ${sqlStr(dtBaixaIso)}, ${sqlStr(dtBaixaIso)}, ${sqlStr(dtBaixaIso)});`,
              );
              caixaCount++;
            }
          }
        } else {
          chunks.push(
            `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, registro_venda_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('ENTRADA', 'VENDA_AVISTA', ${sqlStr(`Venda ${codReg} (${meio.nome})`)}, ${meio.id}, ${regId}, ${total}, ${taxa}, ${liquido}, ${sqlStr(isoReg)}, ${sqlStr(isoReg)}, ${sqlStr(isoReg)});`,
          );
          caixaCount++;
        }
      }
    }

    // 8.2 Ordens de Serviço e Orçamentos (400 registros em todos os 4 status)
    const statusOsPool: ('ORCAMENTO' | 'EM_ANDAMENTO' | 'CONCLUIDO' | 'CANCELADO')[] = [
      'ORCAMENTO',
      'EM_ANDAMENTO',
      'CONCLUIDO',
      'CONCLUIDO',
      'CANCELADO',
    ];

    for (let o = 1; o <= qtdOrdensServico; o++) {
      const regId = regIdSeq++;
      const stOs = statusOsPool[o % statusOsPool.length];
      const daysAgo = o <= 15 ? 0 : rng.int(1, 75);
      const dtOs = makePastDate(daysAgo, rng.int(9, 18), rng.int(0, 59));
      const isoOs = dtOs.toISOString();

      const cliId = rng.pick(cliAtivosIds);
      const meio = rng.pick(meiosAtivosAvista);
      const sv = servsMeta[(o * 5) % servsMeta.length];
      const usarPeca = o % 2 === 0;
      const pr = prodsMeta[(o * 13) % prodsMeta.length];
      const podeUsarPeca = usarPeca && (!pr.controlar || pr.estoqueAtual >= 5);

      const tipoOp = podeUsarPeca ? 'MISTO' : 'SERVICO';
      const subServ = sv.valor;
      const subPeca = podeUsarPeca ? pr.venda : 0;
      const subtotal = subServ + subPeca;
      const custoTotal = sv.custo + (podeUsarPeca ? pr.custo : 0);
      const taxa =
        meio.tipo === 'DINHEIRO' || meio.tipo === 'PIX'
          ? 0
          : Math.round((subtotal * meio.bps) / 10000) + meio.fixa;
      const liquido = Math.max(0, subtotal - taxa);
      const equipObs = EQUIPAMENTOS_OS[o % EQUIPAMENTOS_OS.length];

      chunks.push(
        `INSERT INTO registros_venda_os (id, tipo_operacao, status, cliente_id, meio_pagamento_id, parcelas, subtotal_centavos, desconto_centavos, acrescimo_centavos, valor_total_centavos, custo_total_centavos, taxa_maquininha_centavos, valor_liquido_centavos, observacoes, data_registro, created_at, updated_at) VALUES (${regId}, ${sqlStr(tipoOp)}, ${sqlStr(stOs)}, ${cliId}, ${meio.id}, 1, ${subtotal}, 0, 0, ${subtotal}, ${custoTotal}, ${taxa}, ${liquido}, ${sqlStr(equipObs)}, ${sqlStr(isoOs)}, ${sqlStr(isoOs)}, ${sqlStr(isoOs)});`,
      );

      // Item Serviço
      itensCount++;
      chunks.push(
        `INSERT INTO registros_itens (registro_id, tipo_item, produto_id, servico_id, descricao_snapshot, quantidade, preco_unitario_centavos, custo_unitario_centavos, desconto_item_centavos, subtotal_centavos, created_at) VALUES (${regId}, 'SERVICO', NULL, ${sv.id}, ${sqlStr(sv.nome)}, 1, ${sv.valor}, ${sv.custo}, 0, ${sv.valor}, ${sqlStr(isoOs)});`,
      );

      // Item Peça (nota: trigger só baixa estoque se status != 'ORCAMENTO'!)
      if (podeUsarPeca) {
        itensCount++;
        if (stOs !== 'ORCAMENTO' && pr.controlar) {
          pr.estoqueAtual -= 1;
          kardexCount++;
        }
        chunks.push(
          `INSERT INTO registros_itens (registro_id, tipo_item, produto_id, servico_id, descricao_snapshot, quantidade, preco_unitario_centavos, custo_unitario_centavos, desconto_item_centavos, subtotal_centavos, created_at) VALUES (${regId}, 'PRODUTO', ${pr.id}, NULL, ${sqlStr(pr.nome)}, 1, ${pr.venda}, ${pr.custo}, 0, ${pr.venda}, ${sqlStr(isoOs)});`,
        );

        if (stOs === 'CANCELADO' && pr.controlar) {
          const ant = pr.estoqueAtual;
          const pos = Number((ant + 1).toFixed(3));
          pr.estoqueAtual = pos;
          chunks.push(
            `UPDATE produtos SET estoque_atual = ${pos} WHERE id = ${pr.id};`,
            `INSERT INTO movimentacoes_estoque (produto_id, registro_venda_id, tipo_movimento, quantidade, saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo, data_movimento, created_at) VALUES (${pr.id}, ${regId}, 'ESTORNO', 1, ${ant}, ${pos}, ${pr.custo}, 'Estorno de peça por cancelamento de O.S.', ${sqlStr(isoOs)}, ${sqlStr(isoOs)});`,
          );
          kardexCount++;
        }
      }

      if (stOs === 'CONCLUIDO') {
        const codOs = `REG-${String(regId).padStart(6, '0')}`;
        chunks.push(
          `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, registro_venda_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('ENTRADA', 'VENDA_AVISTA', ${sqlStr(`O.S. ${codOs} (${meio.nome})`)}, ${meio.id}, ${regId}, ${subtotal}, ${taxa}, ${liquido}, ${sqlStr(isoOs)}, ${sqlStr(isoOs)}, ${sqlStr(isoOs)});`,
        );
        caixaCount++;
      }
    }

    // ── 9. Calibragem Deliberada de Produtos CRÍTICOS e ZERADOS via Kardex ──
    // Garante ~140 produtos em estado CRÍTICO e ~60 ZERADOS espalhados de A a Z!
    let ajustadosCriticos = 0;
    let ajustadosZerados = 0;
    const dtAjuste = makePastDate(1, 17, 0).toISOString();

    for (let idx = 0; idx < prodsMeta.length; idx++) {
      const pr = prodsMeta[idx];
      if (!pr.controlar || pr.estoqueAtual <= 0) continue;

      if (idx % 19 === 0 && ajustadosZerados < 65) {
        // Zera o produto via AJUSTE_NEGATIVO legítimo
        const qtdBaixa = pr.estoqueAtual;
        pr.estoqueAtual = 0;
        ajustadosZerados++;
        kardexCount++;
        chunks.push(
          `UPDATE produtos SET estoque_atual = 0 WHERE id = ${pr.id};`,
          `INSERT INTO movimentacoes_estoque (produto_id, tipo_movimento, quantidade, saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo, data_movimento, created_at) VALUES (${pr.id}, 'AJUSTE_NEGATIVO', ${qtdBaixa}, ${qtdBaixa}, 0, ${pr.custo}, 'Ruptura de estoque para reposição urgente', ${sqlStr(dtAjuste)}, ${sqlStr(dtAjuste)});`,
        );
      } else if (idx % 8 === 0 && ajustadosCriticos < 145) {
        const novoSaldo = Math.max(1, Math.floor(pr.estoqueMinimo * 0.6));
        if (pr.estoqueAtual > novoSaldo) {
          const qtdBaixa = Number((pr.estoqueAtual - novoSaldo).toFixed(3));
          const ant = pr.estoqueAtual;
          pr.estoqueAtual = novoSaldo;
          ajustadosCriticos++;
          kardexCount++;
          chunks.push(
            `UPDATE produtos SET estoque_atual = ${novoSaldo} WHERE id = ${pr.id};`,
            `INSERT INTO movimentacoes_estoque (produto_id, tipo_movimento, quantidade, saldo_anterior, saldo_posterior, custo_unitario_centavos, motivo, data_movimento, created_at) VALUES (${pr.id}, 'AJUSTE_NEGATIVO', ${qtdBaixa}, ${ant}, ${novoSaldo}, ${pr.custo}, 'Consumo interno / acerto de inventário rotativo', ${sqlStr(dtAjuste)}, ${sqlStr(dtAjuste)});`,
          );
        }
      }
    }

    // ── 10. Contas a Pagar (450 contas: vencidas, vencendo hoje, futuras, pagas, canceladas) ──
    for (let cp = 1; cp <= qtdContasPagarExtras; cp++) {
      const descBase = DESPESAS_DESCRICOES[(cp - 1) % DESPESAS_DESCRICOES.length];
      const descricao = `${descBase} · Ref. ${String(cp).padStart(3, '0')}`;
      const fornId = cp % 4 === 0 ? null : fornAtivosIds[cp % fornAtivosIds.length];
      const catId = despCatIds[cp % despCatIds.length];
      const valor = rng.int(4500, 185000);
      const recorrente = cp % 3 === 0 ? 1 : 0;

      let statusCp: 'ABERTO' | 'PAGO' | 'CANCELADO' = 'ABERTO';
      let vencYmd: string;
      let pagYmd: string | null = null;

      if (cp <= 12) {
        // Vencendo HOJE!
        statusCp = 'ABERTO';
        vencYmd = hojeYMD;
      } else if (cp % 15 === 0) {
        statusCp = 'CANCELADO';
        vencYmd = formatYMDLocal(makePastDate(rng.int(5, 40), 12, 0));
      } else if (cp % 2 === 0) {
        statusCp = 'PAGO';
        // Concentra um grande pagamento 3 dias atrás para testar barra vermelha negativa no gráfico de 7 dias!
        const dAgo = cp === 14 ? 3 : rng.int(1, 75);
        const valorEfetivo = cp === 14 ? 4800000 : valor;
        const dtPag = makePastDate(dAgo, 14, 20);
        vencYmd = formatYMDLocal(dtPag);
        pagYmd = vencYmd;

        chunks.push(
          `INSERT INTO contas_pagar (id, fornecedor_id, categoria_id, descricao, valor_centavos, status, data_vencimento, data_pagamento, recorrente_mensal, created_at, updated_at) VALUES (${cp}, ${fornId ?? 'NULL'}, ${catId}, ${sqlStr(descricao)}, ${valorEfetivo}, 'PAGO', ${sqlStr(vencYmd)}, ${sqlStr(pagYmd)}, ${recorrente}, ${sqlStr(dtPag.toISOString())}, ${sqlStr(dtPag.toISOString())});`,
          `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, categoria_id, conta_pagar_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('SAIDA', 'PAGAMENTO_CONTA', ${sqlStr(`Pagamento: ${descricao}`)}, 2, ${catId}, ${cp}, ${valorEfetivo}, 0, ${valorEfetivo}, ${sqlStr(dtPag.toISOString())}, ${sqlStr(dtPag.toISOString())}, ${sqlStr(dtPag.toISOString())});`,
        );
        caixaCount++;
        continue;
      } else {
        // ABERTO (metade vencida, metade a vencer)
        const offsetDays = cp % 4 === 1 ? -rng.int(1, 25) : rng.int(1, 45);
        const dtVenc = new Date(hoje);
        dtVenc.setDate(dtVenc.getDate() + offsetDays);
        vencYmd = formatYMDLocal(dtVenc);
      }

      chunks.push(
        `INSERT INTO contas_pagar (id, fornecedor_id, categoria_id, descricao, valor_centavos, status, data_vencimento, data_pagamento, recorrente_mensal, created_at, updated_at) VALUES (${cp}, ${fornId ?? 'NULL'}, ${catId}, ${sqlStr(descricao)}, ${valor}, ${sqlStr(statusCp)}, ${sqlStr(vencYmd)}, NULL, ${recorrente}, ${sqlStr(agoraIso)}, ${sqlStr(agoraIso)});`,
      );
    }

    // ── 11. Lançamentos Manuais no Livro-Caixa (Aporte, Sangria, Despesa Avulsa) ──
    for (let m = 1; m <= qtdCaixaAvulso; m++) {
      const dAgo = m <= 6 ? 0 : rng.int(1, 85);
      const dtLan = makePastDate(dAgo, rng.int(8, 20), rng.int(0, 59)).toISOString();
      const preset = m % 3;

      if (preset === 0) {
        const val = rng.int(10000, 80000);
        chunks.push(
          `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('ENTRADA', 'APORTE', ${sqlStr(`Suprimento de troco #${m}`)}, 1, ${val}, 0, ${val}, ${sqlStr(dtLan)}, ${sqlStr(dtLan)}, ${sqlStr(dtLan)});`,
        );
      } else if (preset === 1) {
        const val = rng.int(5000, 45000);
        chunks.push(
          `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('SAIDA', 'SANGRIA', ${sqlStr(`Sangria p/ cofre interno #${m}`)}, 1, ${val}, 0, ${val}, ${sqlStr(dtLan)}, ${sqlStr(dtLan)}, ${sqlStr(dtLan)});`,
        );
      } else {
        const val = rng.int(1200, 15000);
        const catId = despCatIds[m % despCatIds.length];
        chunks.push(
          `INSERT INTO livro_caixa (tipo, origem, descricao, meio_pagamento_id, categoria_id, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, data_lancamento, created_at, updated_at) VALUES ('SAIDA', 'DESPESA_AVULSA', ${sqlStr(`Despesa rápida de balcão / frete #${m}`)}, 2, ${catId}, ${val}, 0, ${val}, ${sqlStr(dtLan)}, ${sqlStr(dtLan)}, ${sqlStr(dtLan)});`,
        );
      }
      caixaCount++;
    }

    // ── 12. Trilha de Auditoria LGPD (600 registros nas 4 ações) ─────────
    const acoesAudit = ['INSERT', 'UPDATE', 'DELETE', 'EXPORT'] as const;
    const tabelasAudit = ['clientes', 'fornecedores', 'backup_json', 'vendas_csv', 'estoque_csv'] as const;
    for (let a = 1; a <= qtdAudit; a++) {
      const acao = acoesAudit[a % acoesAudit.length];
      const tab = tabelasAudit[a % tabelasAudit.length];
      const dtAud = makePastDate(rng.int(0, 60), rng.int(8, 21), rng.int(0, 59)).toISOString();
      const regRef = acao === 'EXPORT' ? 'NULL' : String((a % qtdClientes) + 1);
      const payload = JSON.stringify({
        origem: 'stress_seed_audit',
        acao,
        lote: a,
      });

      chunks.push(
        `INSERT INTO audit_log (tabela, registro_id, acao, dados_alterados, created_at) VALUES (${sqlStr(tab)}, ${regRef}, ${sqlStr(acao)}, ${sqlStr(payload)}, ${sqlStr(dtAud)});`,
      );
    }

    chunks.push('COMMIT;');

    // Executa em bloco único na engine C/C++ do SQLite/SQLCipher
    executor.execSql(chunks.join('\n'));

    const duracaoMs = Date.now() - t0;

    const totais = {
      categorias: totalCategorias,
      meiosPagamento: 10,
      fornecedores: qtdFornecedores,
      clientes: qtdClientes,
      produtos: qtdProdutos,
      servicos: qtdServicos,
      vendasEOs: regIdSeq - 1,
      itensVendaOs: itensCount,
      movimentacoesKardex: kardexCount,
      contasReceber: crIdSeq - 1,
      contasPagar: qtdContasPagarExtras,
      livroCaixa: caixaCount,
      auditLog: qtdAudit,
      totalGeral: 0,
    };
    totais.totalGeral =
      totais.categorias +
      totais.meiosPagamento +
      totais.fornecedores +
      totais.clientes +
      totais.produtos +
      totais.servicos +
      totais.vendasEOs +
      totais.itensVendaOs +
      totais.movimentacoesKardex +
      totais.contasReceber +
      totais.contasPagar +
      totais.livroCaixa +
      totais.auditLog;

    return { duracaoMs, totais };
  },
};
