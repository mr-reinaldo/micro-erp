# Micro ERP · Tinta & Brasa

[![CI & Secret Scan](https://github.com/mr-reinaldo/micro-erp/actions/workflows/ci.yml/badge.svg)](https://github.com/mr-reinaldo/micro-erp/actions/workflows/ci.yml)
[![CodeQL Security](https://github.com/mr-reinaldo/micro-erp/actions/workflows/security.yml/badge.svg)](https://github.com/mr-reinaldo/micro-erp/actions/workflows/security.yml)
[![GitHub Pages](https://github.com/mr-reinaldo/micro-erp/actions/workflows/pages.yml/badge.svg)](https://github.com/mr-reinaldo/micro-erp/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F6B73.svg)](./LICENSE)

**Livro de Registros Comercial e Financeiro 100% Local-First e Open-Source** para MEI, pequenos comércios, oficinas e prestadores de serviço, construído com **Expo SDK 58**, **React Native 0.88 (New Architecture / Fabric)**, **SQLCipher (AES-256)** e **Drizzle ORM**.

- **Página Pública (GitHub Pages):** https://mr-reinaldo.github.io/micro-erp/
- **Política de Privacidade e LGPD:** https://mr-reinaldo.github.io/micro-erp/politica-privacidade.html
- **Termos de Uso e Isenções:** https://mr-reinaldo.github.io/micro-erp/termos-de-uso.html
- **Downloads (APK & AAB):** https://github.com/mr-reinaldo/micro-erp/releases

---

## Escopo Legal e Isenções Importantes

> **Aviso Legal (Open Source & LGPD):** O Micro ERP é distribuído gratuitamente sob a [**Licença MIT**](./LICENSE) (**"no estado em que se encontra" / AS IS**) e [**Aviso Legal Complementar**](./LEGAL_NOTICE.md).
>
> - **Não movimenta dinheiro:** O aplicativo é exclusivamente um **livro privado de registros**. Não processa pagamentos, não se conecta a bancos ou maquininhas e não realiza cobranças automáticas.
> - **Não é sistema fiscal nem substitui contador:** Não emite NF-e/NFC-e/NFS-e e não transmite obrigações à Receita Federal. Os números da tela **Declaração do MEI (`DASN-SIMEI`)** são estimativas auxiliares baseadas apenas nos registros digitados pelo usuário.
> - **LGPD Zero-Knowledge:** Nenhum dado sai do aparelho para servidores do projeto. O empreendedor que instala o app é o **Controlador único** dos cadastros locais. O app exige **aceite expresso versionado** dos Termos de Uso no primeiro acesso.

---

## Principais Capacidades

- **Cofre Criptografado Offline:** Banco relacional SQLite protegido em repouso via **SQLCipher AES-256** (`PRAGMA cipher_version` validado em produção), chave de 256 bits isolada no **Android Keystore / Apple Keychain** (`expo-secure-store`) e desativação de Auto Backup órfão (`allowBackup="false"` via config plugin).
- **Segurança de Sessão & LGPD:** Desbloqueio opcional por **biometria ou PIN** (`expo-local-authentication`), bloqueio contra captura de tela (`FLAG_SECURE` via `expo-screen-capture`), registro expresso de consentimento do cliente, ficha JSON de portabilidade, anonimização irreversível (Art. 18 LGPD) e trilha local `audit_log`.
- **Precisão Contábil Inteira:** Todos os valores monetários são gravados em **centavos inteiros** (`INTEGER`) e taxas em **basis points** (`100 bps = 1,00%`), eliminando erros de ponto flutuante.
- **Operação Completa com Reversibilidade:**
  - **Painel:** Indicadores por período, alertas operacionais e gráfico animado dos últimos 7 dias.
  - **Vender (PDV):** Catálogo em grade de produtos/serviços, leitor de código de barras (`expo-camera`), cálculo de troco, alerta de limite de fiado, estorno atômico com devolução ao Kardex e demonstrativo em PDF.
  - **Estoque & Kardex:** Controle de saldo mínimo, compra integrada (com atualização de custo e geração opcional de Conta a Pagar ou Saída no Caixa) e histórico Kardex auditável.
  - **Livro-Caixa, Fiado e Contas a Pagar:** Fechamento analítico em PDF, baixas parciais/totais de fiado, lembretes via WhatsApp e despesas fixas com **recorrência mensal automática**.
  - **Ordens de Serviço:** Fluxo completo (`Orçamento` → `Em andamento` → `Concluída` / `Cancelada`), revisão de peças/mão de obra e orçamento/comprovante em PDF.
  - **Declaração Anual do MEI (`DASN-SIMEI`):** Consolidação auxiliar separando Comércio/Indústria e Prestação de Serviços, teto anual integral ou proporcional, resumo mês a mês e relatório em PDF.
  - **Backup Soberano:** Exportação e restauração atômica das **14 tabelas** em `.json` verificado por **SHA-256**, além de planilhas `.csv` (UTF-8 BOM) compatíveis com Excel e Google Planilhas.

---

## Pipelines CI/CD, Segurança e Release (GitHub Actions)

Este repositório utiliza **GitHub Actions** com permissões mínimas (*least privilege*):

- **`CI & Secret Scan` (`.github/workflows/ci.yml`):** Executa em todo `push`/`pull_request` para `main` a varredura de segredos com **Gitleaks**, instalação congelada com Bun (`--frozen-lockfile`), `tsc --noEmit`, `expo lint` e toda a suíte `bun test`.
- **`CodeQL & Dependency Review` (`.github/workflows/security.yml`):** Análise estática semanal e por PR/push via **CodeQL** (`javascript-typescript`) + auditoria de vulnerabilidades/licenças de dependências em PRs.
- **`Deploy GitHub Pages` (`.github/workflows/pages.yml`):** Publica automaticamente o portal estático e as páginas jurídicas de [`public/`](./public) no **GitHub Pages**.
- **`Android Release Build` (`.github/workflows/release-android.yml`):** Ao publicar uma tag `v*.*.*` (ou via execução manual `workflow_dispatch`), valida testes/tipos, executa `expo prebuild --platform android`, compila o **APK (`arm64-v8a`)** e o **App Bundle (`.aab`)**, gera `SHA256SUMS.txt` e publica na **GitHub Releases**.
  - **Assinatura de Produção (Opcional via GitHub Secrets):** Para assinar releases com sua chave oficial da Google Play, cadastre em *Settings → Secrets and variables → Actions*: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`.

---

## Comandos Principais (Bun)

```bash
bun install                  # instala as dependências do projeto
bun run start                # inicia o servidor de desenvolvimento Metro
bun run android              # compila e instala a Development Build nativa no Android
bun test                     # executa a suíte de testes unitários e de estresse
bun run lint                 # executa o ESLint (expo lint)
bunx tsc --noEmit            # validação estrita de tipos TypeScript
bunx expo-doctor             # diagnóstico de saúde do SDK e dependências
bunx eas-cli build           # alternativa de build em nuvem via EAS (eas.json)
```

---

## Governança e Segurança

- **Licença:** [MIT](./LICENSE) e [Aviso Legal Complementar](./LEGAL_NOTICE.md)
- **Política de Segurança:** [SECURITY.md](./SECURITY.md)
- **Guia de Contribuição:** [CONTRIBUTING.md](./CONTRIBUTING.md)
- **Código de Conduta:** [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)
