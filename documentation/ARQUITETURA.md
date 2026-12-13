# Arquitetura Técnica — Micro ERP

Este documento reúne os detalhes internos de engenharia do projeto **Micro ERP · Tinta & Brasa** para desenvolvedores e contribuidores. Informações técnicas de banco e criptografia ficam aqui e **não** devem ser replicadas nas páginas públicas voltadas ao usuário final (`public/`).

---

## Stack Principal

- **Framework Mobile:** Expo SDK 58 + React Native 0.88 (New Architecture / Fabric) + Expo Router v55.
- **Runtime e Gerenciador:** Bun (`bun.lock`, `bun test`, `bunx tsc --noEmit`, `bun run lint`).
- **Persistência Local:** `expo-sqlite` compilado com **SQLCipher (AES-256)** + **Drizzle ORM** (`src/database/schema.ts`).
- **Estado de Rascunho do PDV:** Zustand (`src/stores/pdv-draft.store.ts`).

---

## Estrutura de Diretórios

```text
src/
├── app/                # Rotas e telas Expo Router ((tabs)/, clientes, fiado, os, resumo-mei...)
├── components/
│   ├── brand/          # Identidade Tinta & Brasa e ícones SVG customizados
│   ├── security/       # Portão de bloqueio local (AppSecurityGate)
│   └── ui/             # Componentes base (SelectInput inline, AppModal, MaskedInputs, ScreenHeader)
├── constants/          # Tokens de marca e tema claro/escuro
├── database/           # Cliente SQLCipher, validação da chave no Keystore e migrations versionadas
├── hooks/              # Hooks de Safe Area (useAppSafeArea) e Tema (useAppTheme)
├── repositories/       # Repositórios transacionais com paginação SQL e audit_log
├── services/           # Backup SHA-256, exportação PDF/CSV, preferências seguras e seed de teste
├── stores/             # Store Zustand para rascunho de venda
└── utils/              # Centavos/BPS, validação CPF/CNPJ Mod-11, telefone, CSV seguro, datas, texto
plugins/
└── withDisableAutoBackup.js  # Config plugin para forçar android:allowBackup="false"
tests/                  # Suíte automatizada (banco, repositórios, serviços, CSV, benchmark, estresse)
```

---

## Regras de Domínio e Precisão Contábil

1. **Valores em Centavos Inteiros (`INTEGER`):** Todos os valores financeiros (`valor_total_centavos`, `preco_venda_centavos`, `valor_liquido_centavos`) são armazenados como inteiros. Taxas de pagamento usam **basis points** (`100 bps = 1,00%`), evitando imprecisão de ponto flutuante.
2. **Reversibilidade Atômica:** Cancelamentos de venda ou O.S. concluídas executam rollback financeiro (estorno no `livro_caixa`, cancelamento de `contas_receber` abertas) e devolução de itens ao `kardex` dentro da mesma transação.
3. **Kardex via Triggers e Repositório:** Baixas de venda são auditadas na tabela `movimentacoes_estoque`; durante a restauração de backup, o trigger `trg_baixa_estoque_venda` é temporariamente suspenso dentro da transação e recriado após a reidratação para impedir dupla baixa de saldos.
4. **Escopo Offline (Livro de Registros):** O app não processa pagamentos, não integra com gateways/bancos e não emite documentos fiscais eletrônicos.
5. **Diretrizes de Interface (`AGENTS.md`):**
   - Ação primária de criação exclusivamente no cabeçalho (sem duplicar no `EmptyState`);
   - Seleções e filtros exclusivamente com `SelectInput` inline (zero modais aninhados e zero chips soltos);
   - Safe Areas consistentes via `useAppSafeArea()`.
