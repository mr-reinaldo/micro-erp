# Micro ERP · Tinta & Brasa

**Livro de Registros Comercial e Financeiro 100% Local-First** para pequenos comércios, oficinas e prestadores de serviço, construído com **Expo SDK 58**, **React Native 0.88 (New Architecture / Fabric)**, **SQLCipher (AES-256)** e **Drizzle ORM**.

> **Escopo do Produto:** O Micro ERP atua exclusivamente como um **livro privado de registros** de operações, estoque, ordens de serviço, fiado, despesas e fluxo de caixa. A aplicação **não processa pagamentos**, não intermedia transações bancárias e não depende de servidores externos.

---

## Principais Capacidades

- **Cofre Criptografado Offline:** Banco relacional SQLite protegido em repouso via **SQLCipher AES-256** (`PRAGMA cipher_version` validado em produção), chave de 256 bits isolada no **Android Keystore** (`expo-secure-store`) e desativação de Auto Backup órfão (`allowBackup="false"`).
- **Segurança de Sessão & LGPD:** Desbloqueio opcional por **biometria ou PIN** (`expo-local-authentication`), bloqueio contra captura de tela (`FLAG_SECURE` via `expo-screen-capture`), trilha de auditoria (`audit_log`), anonimização (Art. 18) e exportação de ficha de portabilidade do titular.
- **Precisão Contábil Inteira:** Todos os valores monetários são gravados em **centavos inteiros** (`INTEGER`) e taxas contábeis em **basis points** (`100 bps = 1,00%`), eliminando distorções de ponto flutuante.
- **Operação Completa com Reversibilidade:**
  - **Painel:** Indicadores por período, alertas operacionais e gráfico animado dos últimos 7 dias.
  - **Vender (PDV):** Catálogo em grade de produtos/serviços, leitor de código de barras (`expo-camera`), cálculo de troco, alerta de limite de fiado, estorno atômico com devolução ao Kardex e demonstrativo em PDF.
  - **Estoque & Kardex:** Controle de saldo mínimo, compra integrada (com atualização de custo e geração opcional de Conta a Pagar ou Saída no Caixa) e histórico Kardex auditável.
  - **Livro-Caixa, Fiado e Contas a Pagar:** Fechamento analítico em PDF, baixas parciais/totais de fiado, lembretes via WhatsApp e despesas fixas com **recorrência mensal automática**.
  - **Ordens de Serviço:** Fluxo completo (`Orçamento` → `Em andamento` → `Concluída` / `Cancelada`), revisão de peças/mão de obra em O.S. abertas e orçamento/comprovante em PDF.
  - **Declaração Anual do MEI (DASN-SIMEI):** Consolidação automática do faturamento bruto separado entre Comércio/Indústria (produtos) e Prestação de Serviços, cálculo de teto anual integral ou proporcional ao mês de abertura, tabela mês a mês e relatório em PDF.
  - **Backup Soberano:** Exportação e restauração atômica das **14 tabelas** em arquivo `.json` verificado por **SHA-256**, além de planilhas `.csv` (UTF-8 BOM) compatíveis com Excel e Google Planilhas.
  - **Privacidade Pública & Google Play:** Página estática pronta para hospedagem HTTPS em `public/politica-privacidade.html` e perfis de entrega em `eas.json`.

---

## Builds Finais e Publicação (`dist-builds/`)

- `dist-builds/micro-erp-v1.0.0-arm64-release.apk` — APK enxuto exclusivo para dispositivos modernos `arm64-v8a`, pronto para instalação direta via `adb install -r`.
- `dist-builds/micro-erp-v1.0.0-playstore.aab` — Android App Bundle multi-arquitetura para publicação.
- `public/politica-privacidade.html` — Página de Política de Privacidade para cadastrar na Google Play Console.
- Para assinatura oficial de produção na nuvem da loja: execute `bunx eas-cli login`, `bunx eas-cli init`, `bunx eas-cli build --platform android --profile production` e `bunx eas-cli submit --platform android --profile production`.

---

## Comandos Principais (Bun)

```bash
bun install                  # instala as dependências do projeto
bun run start                # inicia o servidor de desenvolvimento Metro
bun run android              # compila e instala a Development Build nativa no Android
bunx expo run:android --variant release --no-bundler  # compila o APK de Release autônomo
bun test                     # executa a suíte de testes unitários e de estresse (Bun Test)
bun run lint                 # executa o ESLint (expo lint)
bunx tsc --noEmit            # validação estrita de tipos TypeScript
bunx expo-doctor             # diagnóstico de saúde do SDK e dependências
bunx eas-cli build           # gera builds na nuvem via EAS (development / preview / production)
```

---

## Estrutura de Diretórios

- `src/app/` — Rotas e telas do **Expo Router** (`(tabs)/`, `clientes`, `fornecedores`, `categorias`, `servicos`, `pagamentos`, `fiado`, `contas-pagar`, `ordens-servico`, `resumo-mei`, `auditoria-lgpd`, `auth-perfil`, `sobre-app`, `termos-uso`, `onboarding`).
- `src/database/` — Inicialização do SQLCipher, gerenciamento de chave no Keystore, migrations versionadas (`PRAGMA user_version`) e schema tipado Drizzle.
- `src/repositories/` — Repositórios transacionais de domínio com paginação SQL e registro em `audit_log`.
- `src/services/` — Backup/restauração SHA-256 (`backup.service.ts`), exportação de arquivos/PDF (`file-export.service.ts`), preferências seguras (`app-settings.service.ts`) e gerador de carga de estresse (`stress-seed.service.ts`).
- `src/components/` — Identidade autoral **Tinta & Brasa** (`brand/`), componentes de UI sem modais aninhados (`ui/`) e portão biométrico (`security/`).
- `tests/` — Testes automatizados de schema, triggers, repositórios, backup e carga massiva (~27.000 registros).
