-- ============================================================================
-- MICRO ERP — Schema SQL v1 (SQLCipher / Android)
-- ============================================================================
--
-- Este arquivo é a fonte de verdade para a estrutura do banco de dados.
-- Aplicado como migration inicial uma única vez; futuras alterações devem
-- entrar em migrations versionadas em src/database/migrations.ts.
--
-- Os PRAGMAs de conexão (key, foreign_keys, WAL, cache) são definidos
-- no client.tsx antes de aplicar esta migration.
-- ============================================================================

-- ============================================================================
-- 1. CATEGORIAS (Produtos, Serviços e Despesas/Receitas)
-- ============================================================================
CREATE TABLE IF NOT EXISTS categorias (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    nome            TEXT NOT NULL,
    tipo            TEXT NOT NULL CHECK (tipo IN ('PRODUTO', 'SERVICO', 'DESPESA', 'RECEITA')),
    cor_hex         TEXT DEFAULT '#64748B'
                        CHECK (cor_hex IS NULL OR (length(cor_hex) = 7 AND substr(cor_hex, 1, 1) = '#')),
    icone           TEXT,
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at      TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_categorias_nome_tipo_ativo
    ON categorias(nome, tipo) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_categorias_tipo
    ON categorias(tipo) WHERE deleted_at IS NULL;

-- ============================================================================
-- 2. MEIOS DE PAGAMENTO E TAXAS DA MAQUININHA
-- ============================================================================
CREATE TABLE IF NOT EXISTS meios_pagamento (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    nome                    TEXT NOT NULL,
    tipo                    TEXT NOT NULL CHECK (tipo IN ('DINHEIRO', 'PIX', 'DEBITO', 'CREDITO', 'FIADO', 'OUTRO')),
    taxa_percentual_bps     INTEGER NOT NULL DEFAULT 0 CHECK (taxa_percentual_bps >= 0 AND taxa_percentual_bps <= 10000),
    taxa_fixa_centavos      INTEGER NOT NULL DEFAULT 0 CHECK (taxa_fixa_centavos >= 0),
    prazo_recebimento_dias  INTEGER NOT NULL DEFAULT 0 CHECK (prazo_recebimento_dias >= 0),
    permite_parcelamento    INTEGER NOT NULL DEFAULT 0 CHECK (permite_parcelamento IN (0, 1)),
    ativo                   INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at              TEXT
);

-- Dados iniciais padrão para facilitar o primeiro uso
INSERT OR IGNORE INTO meios_pagamento (id, nome, tipo, taxa_percentual_bps, prazo_recebimento_dias, permite_parcelamento) VALUES
    (1, 'Dinheiro', 'DINHEIRO', 0, 0, 0),
    (2, 'Pix', 'PIX', 0, 0, 0),
    (3, 'Cartão de Débito', 'DEBITO', 149, 1, 0),
    (4, 'Cartão de Crédito', 'CREDITO', 349, 30, 1),
    (5, 'Fiado / Caderneta', 'FIADO', 0, 30, 1);

-- ============================================================================
-- 3. CLIENTES (CRM & Controle de Fiado) — com campos LGPD
-- ============================================================================
CREATE TABLE IF NOT EXISTS clientes (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    nome                    TEXT NOT NULL CHECK (length(trim(nome)) >= 2),
    apelido                 TEXT,
    telefone                TEXT
                                CHECK (telefone IS NULL OR
                                       length(replace(replace(replace(replace(replace(
                                           telefone, '(', ''), ')', ''), '-', ''), ' ', ''), '+', ''))
                                       >= 10),
    documento               TEXT
                                CHECK (documento IS NULL OR
                                       length(replace(replace(replace(
                                           documento, '.', ''), '-', ''), '/', ''))
                                       IN (11, 14)),
    endereco                TEXT,
    limite_fiado_centavos   INTEGER NOT NULL DEFAULT 0 CHECK (limite_fiado_centavos >= 0),
    observacoes             TEXT,
    -- LGPD Art. 7°: registro de quando o titular consentiu a coleta
    consentimento_lgpd_em   TEXT,
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at              TEXT
);

CREATE INDEX IF NOT EXISTS idx_clientes_busca ON clientes(nome, apelido, telefone) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_clientes_paginacao ON clientes(nome ASC, id ASC) WHERE deleted_at IS NULL;

-- ============================================================================
-- 4. FORNECEDORES
-- ============================================================================
CREATE TABLE IF NOT EXISTS fornecedores (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    nome            TEXT NOT NULL CHECK (length(trim(nome)) >= 2),
    contato_nome    TEXT,
    telefone        TEXT
                        CHECK (telefone IS NULL OR
                               length(replace(replace(replace(replace(replace(
                                   telefone, '(', ''), ')', ''), '-', ''), ' ', ''), '+', ''))
                               >= 10),
    documento       TEXT
                        CHECK (documento IS NULL OR
                               length(replace(replace(replace(
                                   documento, '.', ''), '-', ''), '/', ''))
                               IN (11, 14)),
    chave_pix       TEXT,
    observacoes     TEXT,
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at      TEXT
);

CREATE INDEX IF NOT EXISTS idx_fornecedores_paginacao ON fornecedores(nome ASC, id ASC) WHERE deleted_at IS NULL;

-- ============================================================================
-- 5. PRODUTOS (Catálogo + Estoque + Código Automático + Código de Barras)
-- ============================================================================
CREATE TABLE IF NOT EXISTS produtos (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_interno          TEXT UNIQUE,
    codigo_barras           TEXT,
    nome                    TEXT NOT NULL CHECK (length(trim(nome)) >= 2),
    descricao               TEXT,
    categoria_id            INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
    fornecedor_padrao_id    INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL,
    unidade_medida          TEXT NOT NULL DEFAULT 'UN' CHECK (unidade_medida IN ('UN', 'KG', 'G', 'L', 'ML', 'M', 'CX', 'PCT')),
    preco_custo_centavos    INTEGER NOT NULL DEFAULT 0 CHECK (preco_custo_centavos >= 0),
    preco_venda_centavos    INTEGER NOT NULL CHECK (preco_venda_centavos >= 0),
    estoque_atual           REAL NOT NULL DEFAULT 0,
    estoque_minimo          REAL NOT NULL DEFAULT 0 CHECK (estoque_minimo >= 0),
    controlar_estoque       INTEGER NOT NULL DEFAULT 1 CHECK (controlar_estoque IN (0, 1)),
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at              TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_produtos_codigo_barras_ativo
    ON produtos(codigo_barras) WHERE codigo_barras IS NOT NULL AND trim(codigo_barras) != '' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_produtos_estoque_baixo
    ON produtos(estoque_atual, estoque_minimo) WHERE controlar_estoque = 1 AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_produtos_paginacao
    ON produtos(nome ASC, id ASC) WHERE deleted_at IS NULL;

-- ============================================================================
-- 6. SERVIÇOS (Catálogo de Mão de Obra)
-- ============================================================================
CREATE TABLE IF NOT EXISTS servicos (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_interno          TEXT UNIQUE,
    nome                    TEXT NOT NULL CHECK (length(trim(nome)) >= 2),
    descricao               TEXT,
    categoria_id            INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
    valor_padrao_centavos   INTEGER NOT NULL DEFAULT 0 CHECK (valor_padrao_centavos >= 0),
    custo_estimado_centavos INTEGER NOT NULL DEFAULT 0 CHECK (custo_estimado_centavos >= 0),
    garantia_dias           INTEGER NOT NULL DEFAULT 0 CHECK (garantia_dias >= 0),
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at              TEXT
);

CREATE INDEX IF NOT EXISTS idx_servicos_paginacao ON servicos(nome ASC, id ASC) WHERE deleted_at IS NULL;

-- ============================================================================
-- 7. VENDAS E ORDENS DE SERVIÇO (Cabeçalho do Registro)
-- ============================================================================
CREATE TABLE IF NOT EXISTS registros_venda_os (
    id                          INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_registro             TEXT UNIQUE,
    tipo_operacao               TEXT NOT NULL CHECK (tipo_operacao IN ('VENDA', 'SERVICO', 'MISTO')),
    status                      TEXT NOT NULL DEFAULT 'CONCLUIDO' CHECK (status IN ('ORCAMENTO', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO')),
    cliente_id                  INTEGER REFERENCES clientes(id) ON DELETE RESTRICT,
    meio_pagamento_id           INTEGER NOT NULL REFERENCES meios_pagamento(id) ON DELETE RESTRICT,
    parcelas                    INTEGER NOT NULL DEFAULT 1 CHECK (parcelas >= 1 AND parcelas <= 48),

    -- Valores financeiros consolidados (em centavos)
    subtotal_centavos           INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_centavos >= 0),
    desconto_centavos           INTEGER NOT NULL DEFAULT 0 CHECK (desconto_centavos >= 0),
    acrescimo_centavos          INTEGER NOT NULL DEFAULT 0 CHECK (acrescimo_centavos >= 0),
    valor_total_centavos        INTEGER NOT NULL DEFAULT 0 CHECK (valor_total_centavos >= 0),
    custo_total_centavos        INTEGER NOT NULL DEFAULT 0 CHECK (custo_total_centavos >= 0),
    taxa_maquininha_centavos    INTEGER NOT NULL DEFAULT 0 CHECK (taxa_maquininha_centavos >= 0),
    valor_liquido_centavos      INTEGER NOT NULL DEFAULT 0,

    observacoes                 TEXT,
    data_registro               TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at                  TEXT

    -- NOTA: A validação "Fiado exige cliente" foi movida para trigger
    -- (trg_fiado_requer_cliente) para evitar magic number hardcoded.
);

CREATE INDEX IF NOT EXISTS idx_registros_data_paginacao ON registros_venda_os(data_registro DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registros_cliente ON registros_venda_os(cliente_id, data_registro DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registros_status ON registros_venda_os(status, data_registro DESC) WHERE deleted_at IS NULL;

-- ============================================================================
-- 8. ITENS DA VENDA / ORDEM DE SERVIÇO (Produtos + Serviços utilizados)
-- ============================================================================
CREATE TABLE IF NOT EXISTS registros_itens (
    id                          INTEGER PRIMARY KEY AUTOINCREMENT,
    registro_id                 INTEGER NOT NULL REFERENCES registros_venda_os(id) ON DELETE CASCADE,
    tipo_item                   TEXT NOT NULL CHECK (tipo_item IN ('PRODUTO', 'SERVICO')),
    produto_id                  INTEGER REFERENCES produtos(id) ON DELETE RESTRICT,
    servico_id                  INTEGER REFERENCES servicos(id) ON DELETE RESTRICT,
    descricao_snapshot          TEXT NOT NULL,
    quantidade                  REAL NOT NULL CHECK (quantidade > 0),
    preco_unitario_centavos     INTEGER NOT NULL CHECK (preco_unitario_centavos >= 0),
    custo_unitario_centavos     INTEGER NOT NULL DEFAULT 0 CHECK (custo_unitario_centavos >= 0),
    desconto_item_centavos      INTEGER NOT NULL DEFAULT 0 CHECK (desconto_item_centavos >= 0),
    subtotal_centavos           INTEGER NOT NULL CHECK (subtotal_centavos >= 0),
    created_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    -- Garante integridade polimórfica: ou é produto ou é serviço
    CHECK (
        (tipo_item = 'PRODUTO' AND produto_id IS NOT NULL AND servico_id IS NULL) OR
        (tipo_item = 'SERVICO' AND servico_id IS NOT NULL AND produto_id IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_registros_itens_registro ON registros_itens(registro_id);
CREATE INDEX IF NOT EXISTS idx_registros_itens_produto ON registros_itens(produto_id) WHERE produto_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_registros_itens_servico ON registros_itens(servico_id) WHERE servico_id IS NOT NULL;

-- ============================================================================
-- 9. MOVIMENTAÇÕES DE ESTOQUE (Kardex / Auditoria de Entradas e Saídas)
-- ============================================================================
CREATE TABLE IF NOT EXISTS movimentacoes_estoque (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    produto_id              INTEGER NOT NULL REFERENCES produtos(id) ON DELETE RESTRICT,
    fornecedor_id           INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL,
    registro_venda_id       INTEGER REFERENCES registros_venda_os(id) ON DELETE SET NULL,
    tipo_movimento          TEXT NOT NULL CHECK (tipo_movimento IN ('ENTRADA_COMPRA', 'SAIDA_VENDA', 'AJUSTE_POSITIVO', 'AJUSTE_NEGATIVO', 'ESTORNO')),
    quantidade              REAL NOT NULL CHECK (quantidade > 0),
    saldo_anterior          REAL NOT NULL,
    saldo_posterior         REAL NOT NULL,
    custo_unitario_centavos INTEGER NOT NULL DEFAULT 0 CHECK (custo_unitario_centavos >= 0),
    motivo                  TEXT,
    data_movimento          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_mov_estoque_produto_data ON movimentacoes_estoque(produto_id, data_movimento DESC, id DESC);

-- ============================================================================
-- 10. CONTAS A RECEBER (Fiado e Parcelamentos)
-- ============================================================================
CREATE TABLE IF NOT EXISTS contas_receber (
    id                          INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id                  INTEGER NOT NULL REFERENCES clientes(id) ON DELETE RESTRICT,
    registro_venda_id           INTEGER REFERENCES registros_venda_os(id) ON DELETE SET NULL,
    descricao                   TEXT NOT NULL,
    numero_parcela              INTEGER NOT NULL DEFAULT 1 CHECK (numero_parcela >= 1),
    total_parcelas              INTEGER NOT NULL DEFAULT 1 CHECK (total_parcelas >= 1),
    valor_original_centavos     INTEGER NOT NULL CHECK (valor_original_centavos > 0),
    valor_pago_centavos         INTEGER NOT NULL DEFAULT 0 CHECK (valor_pago_centavos >= 0),
    status                      TEXT NOT NULL DEFAULT 'ABERTO' CHECK (status IN ('ABERTO', 'PARCIAL', 'PAGO', 'CANCELADO')),
    data_vencimento             TEXT NOT NULL,
    data_ultimo_pagamento       TEXT,
    observacoes                 TEXT,
    created_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at                  TEXT,

    CHECK (valor_pago_centavos <= valor_original_centavos),
    CHECK (numero_parcela <= total_parcelas)
);

CREATE INDEX IF NOT EXISTS idx_contas_receber_vencimento ON contas_receber(status, data_vencimento ASC, id ASC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_contas_receber_cliente ON contas_receber(cliente_id, status) WHERE deleted_at IS NULL;

-- ============================================================================
-- 11. CONTAS A PAGAR (Despesas Fixas, Variáveis e Fornecedores)
-- ============================================================================
CREATE TABLE IF NOT EXISTS contas_pagar (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    fornecedor_id           INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL,
    categoria_id            INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
    descricao               TEXT NOT NULL,
    valor_centavos          INTEGER NOT NULL CHECK (valor_centavos > 0),
    status                  TEXT NOT NULL DEFAULT 'ABERTO' CHECK (status IN ('ABERTO', 'PAGO', 'CANCELADO')),
    data_vencimento         TEXT NOT NULL,
    data_pagamento          TEXT,
    recorrente_mensal       INTEGER NOT NULL DEFAULT 0 CHECK (recorrente_mensal IN (0, 1)),
    observacoes             TEXT,
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at              TEXT
);

CREATE INDEX IF NOT EXISTS idx_contas_pagar_vencimento ON contas_pagar(status, data_vencimento ASC, id ASC) WHERE deleted_at IS NULL;

-- ============================================================================
-- 12. LIVRO CAIXA (Extrato Cronológico Unificado de Entradas e Saídas)
-- ============================================================================
CREATE TABLE IF NOT EXISTS livro_caixa (
    id                          INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo                        TEXT NOT NULL CHECK (tipo IN ('ENTRADA', 'SAIDA')),
    origem                      TEXT NOT NULL CHECK (origem IN ('VENDA_AVISTA', 'RECEBIMENTO_FIADO', 'PAGAMENTO_CONTA', 'DESPESA_AVULSA', 'APORTE', 'SANGRIA')),
    descricao                   TEXT NOT NULL,
    meio_pagamento_id           INTEGER NOT NULL REFERENCES meios_pagamento(id) ON DELETE RESTRICT,
    categoria_id                INTEGER REFERENCES categorias(id) ON DELETE SET NULL,

    -- Referências opcionais para rastreabilidade total
    registro_venda_id           INTEGER REFERENCES registros_venda_os(id) ON DELETE SET NULL,
    conta_receber_id            INTEGER REFERENCES contas_receber(id) ON DELETE SET NULL,
    conta_pagar_id              INTEGER REFERENCES contas_pagar(id) ON DELETE SET NULL,

    valor_bruto_centavos        INTEGER NOT NULL CHECK (valor_bruto_centavos > 0),
    taxa_centavos               INTEGER NOT NULL DEFAULT 0 CHECK (taxa_centavos >= 0),
    valor_liquido_centavos      INTEGER NOT NULL CHECK (valor_liquido_centavos >= 0),

    data_lancamento             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at                  TEXT
);

CREATE INDEX IF NOT EXISTS idx_livro_caixa_extrato ON livro_caixa(data_lancamento DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_livro_caixa_tipo_data ON livro_caixa(tipo, data_lancamento) WHERE deleted_at IS NULL;

-- ============================================================================
-- 13. METADADOS DO SISTEMA E CONTROLE DE BACKUP (Google Drive)
-- ============================================================================
CREATE TABLE IF NOT EXISTS app_configuracoes (
    chave           TEXT PRIMARY KEY,
    valor           TEXT NOT NULL,
    updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO app_configuracoes (chave, valor) VALUES
    ('backup_frequencia', 'DIARIO'),
    ('ultimo_backup_em', ''),
    ('ultimo_backup_drive_file_id', ''),
    ('schema_versao', '1');

-- ============================================================================
-- 14. AUDIT LOG — Conformidade LGPD (Art. 37)
-- ============================================================================
-- Registra operações de escrita e exportação em tabelas com dados pessoais
-- (clientes, fornecedores). Inserções feitas pela camada de repositório.
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_log (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    tabela          TEXT NOT NULL,
    registro_id     INTEGER,
    acao            TEXT NOT NULL CHECK (acao IN ('INSERT', 'UPDATE', 'DELETE', 'EXPORT')),
    dados_alterados TEXT,
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_log_tabela_data ON audit_log(tabela, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_registro ON audit_log(tabela, registro_id) WHERE registro_id IS NOT NULL;

-- ============================================================================
-- 15. TRIGGERS DE AUTOMAÇÃO
-- ============================================================================

-- ── 15.1 Geração automática de código identificador ──────────────────────

CREATE TRIGGER IF NOT EXISTS trg_produtos_auto_codigo AFTER INSERT ON produtos
WHEN NEW.codigo_interno IS NULL
BEGIN
    UPDATE produtos SET codigo_interno = 'PRD-' || printf('%06d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_servicos_auto_codigo AFTER INSERT ON servicos
WHEN NEW.codigo_interno IS NULL
BEGIN
    UPDATE servicos SET codigo_interno = 'SRV-' || printf('%06d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_registros_auto_codigo AFTER INSERT ON registros_venda_os
WHEN NEW.codigo_registro IS NULL
BEGIN
    UPDATE registros_venda_os SET codigo_registro = 'REG-' || printf('%06d', NEW.id) WHERE id = NEW.id;
END;

-- ── 15.2 Atualização automática do campo updated_at ──────────────────────
-- CORREÇÃO: Adicionado WHEN OLD.updated_at = NEW.updated_at para evitar
-- loop infinito quando o trigger faz UPDATE que dispararia ele mesmo.

CREATE TRIGGER IF NOT EXISTS trg_categorias_updated_at AFTER UPDATE ON categorias
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE categorias SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_meios_pagamento_updated_at AFTER UPDATE ON meios_pagamento
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE meios_pagamento SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_produtos_updated_at AFTER UPDATE ON produtos
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE produtos SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_servicos_updated_at AFTER UPDATE ON servicos
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE servicos SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_clientes_updated_at AFTER UPDATE ON clientes
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE clientes SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_fornecedores_updated_at AFTER UPDATE ON fornecedores
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE fornecedores SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_registros_updated_at AFTER UPDATE ON registros_venda_os
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE registros_venda_os SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_contas_receber_updated_at AFTER UPDATE ON contas_receber
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE contas_receber SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_contas_pagar_updated_at AFTER UPDATE ON contas_pagar
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE contas_pagar SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_livro_caixa_updated_at AFTER UPDATE ON livro_caixa
WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE livro_caixa SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- ── 15.3 Validação: Venda no Fiado exige cliente vinculado ───────────────
-- MELHORIA: Substituiu CHECK com magic number (id=5) por trigger que
-- consulta o tipo real do meio de pagamento. Funciona para qualquer ID.

CREATE TRIGGER IF NOT EXISTS trg_fiado_requer_cliente_insert
BEFORE INSERT ON registros_venda_os
WHEN NEW.cliente_id IS NULL
BEGIN
    SELECT RAISE(ABORT, 'Venda no fiado exige um cliente vinculado')
    WHERE (SELECT tipo FROM meios_pagamento WHERE id = NEW.meio_pagamento_id) = 'FIADO';
END;

CREATE TRIGGER IF NOT EXISTS trg_fiado_requer_cliente_update
BEFORE UPDATE ON registros_venda_os
WHEN NEW.cliente_id IS NULL
BEGIN
    SELECT RAISE(ABORT, 'Venda no fiado exige um cliente vinculado')
    WHERE (SELECT tipo FROM meios_pagamento WHERE id = NEW.meio_pagamento_id) = 'FIADO';
END;

-- ── 15.4 Baixa automática de estoque + validação de saldo ────────────────
-- MELHORIA: Adicionado RAISE(ABORT) para impedir estoque negativo.

CREATE TRIGGER IF NOT EXISTS trg_baixa_estoque_venda AFTER INSERT ON registros_itens
WHEN NEW.tipo_item = 'PRODUTO'
  AND (SELECT status FROM registros_venda_os WHERE id = NEW.registro_id) != 'ORCAMENTO'
  AND (SELECT controlar_estoque FROM produtos WHERE id = NEW.produto_id) = 1
BEGIN
    -- Validação: impede estoque negativo no nível do banco
    SELECT RAISE(ABORT, 'Estoque insuficiente para esta operação')
    WHERE (SELECT estoque_atual FROM produtos WHERE id = NEW.produto_id) < NEW.quantidade;

    -- Registrar movimentação no Kardex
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

    -- Atualizar saldo do produto
    UPDATE produtos
    SET estoque_atual = estoque_atual - NEW.quantidade
    WHERE id = NEW.produto_id;
END;

-- ============================================================================
-- 16. VIEWS PRONTAS PARA O DASHBOARD E RELATÓRIOS
-- ============================================================================

-- View 1: Produtos com estoque crítico ou zerado
CREATE VIEW IF NOT EXISTS vw_estoque_critico AS
SELECT
    id, codigo_interno, codigo_barras, nome, unidade_medida,
    estoque_atual, estoque_minimo, preco_custo_centavos, preco_venda_centavos
FROM produtos
WHERE deleted_at IS NULL
  AND controlar_estoque = 1
  AND estoque_atual <= estoque_minimo
ORDER BY (estoque_atual - estoque_minimo) ASC;

-- View 2: Saldo devedor consolidado por cliente (Fiado em aberto)
CREATE VIEW IF NOT EXISTS vw_clientes_fiado AS
SELECT
    c.id AS cliente_id,
    c.nome,
    c.telefone,
    c.limite_fiado_centavos,
    COUNT(cr.id) AS parcelas_abertas,
    COALESCE(SUM(cr.valor_original_centavos - cr.valor_pago_centavos), 0) AS saldo_devedor_centavos,
    MIN(cr.data_vencimento) AS proximo_vencimento
FROM clientes c
JOIN contas_receber cr ON cr.cliente_id = c.id
WHERE c.deleted_at IS NULL
  AND cr.deleted_at IS NULL
  AND cr.status IN ('ABERTO', 'PARCIAL')
GROUP BY c.id, c.nome, c.telefone, c.limite_fiado_centavos
ORDER BY saldo_devedor_centavos DESC;
