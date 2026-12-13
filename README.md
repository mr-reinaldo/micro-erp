# Micro ERP · Tinta & Brasa

[![CI & Secret Scan](https://github.com/mr-reinaldo/micro-erp/actions/workflows/ci.yml/badge.svg)](https://github.com/mr-reinaldo/micro-erp/actions/workflows/ci.yml)
[![CodeQL Security](https://github.com/mr-reinaldo/micro-erp/actions/workflows/security.yml/badge.svg)](https://github.com/mr-reinaldo/micro-erp/actions/workflows/security.yml)
[![GitHub Pages](https://github.com/mr-reinaldo/micro-erp/actions/workflows/pages.yml/badge.svg)](https://github.com/mr-reinaldo/micro-erp/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F6B73.svg)](./LICENSE)

**Livro de Registros Comercial e Financeiro 100% Local-First e Open-Source** para MEI, autônomos, pequenos comércios, oficinas e prestadores de serviço.

- **Página do Usuário (GitHub Pages):** https://mr-reinaldo.github.io/micro-erp/
- **Apoiar via Pix:** https://mr-reinaldo.github.io/micro-erp/apoiar.html
- **Política de Privacidade:** https://mr-reinaldo.github.io/micro-erp/politica-privacidade.html
- **Termos de Uso:** https://mr-reinaldo.github.io/micro-erp/termos-de-uso.html
- **Downloads Android (APK / AAB):** https://github.com/mr-reinaldo/micro-erp/releases

---

## Aviso Legal e Escopo

> Distribuído gratuitamente sob a [**Licença MIT**](./LICENSE) (**"no estado em que se encontra" / AS IS**) e [**Aviso Legal Complementar**](./LEGAL_NOTICE.md).
>
> - **Não movimenta dinheiro:** funciona exclusivamente como livro privado de registros; não processa pagamentos nem se conecta a bancos/adquirentes.
> - **Não emite documento fiscal nem substitui contador:** os cálculos para **Declaração do MEI (`DASN-SIMEI`)** são estimativas auxiliares baseadas apenas nos lançamentos locais.
> - **LGPD Zero-Knowledge:** zero servidores, zero anúncios e zero telemetria; exige **aceite expresso versionado** na configuração inicial do aplicativo.

---

## Visão Geral dos Módulos

- **Painel Inicial:** indicadores por período, alertas de vencimento/estoque e gráfico semanal.
- **Vender (PDV):** grade de produtos/serviços, leitor de código de barras, cálculo de troco e taxa, estorno atômico e comprovante em PDF.
- **Estoque & Kardex:** controle de saldo mínimo, registro de compras integrado ao caixa/contas a pagar e trilha de movimentações.
- **Livro-Caixa, Fiado e Contas a Pagar:** fechamento em PDF, baixas parciais/totais com lembrete no WhatsApp e contas fixas recorrentes.
- **Ordens de Serviço:** fluxo completo de orçamento, execução e conclusão com peças, serviços e PDF.
- **Declaração Anual do MEI (`DASN-SIMEI`):** consolidação mensal separada por Comércio e Serviços + teto anual e exportação em PDF.
- **Backup & Planilhas:** cópia completa em JSON com verificação de integridade e exportações CSV protegidas contra injeção de fórmulas.

---

## Documentação Técnica do Projeto

Toda a documentação interna de arquitetura, segurança e automação foi separada das páginas de usuário final e organizada em [`documentation/`](./documentation):

- [**Arquitetura Técnica**](./documentation/ARQUITETURA.md) — stack Expo/SQLCipher/Drizzle, estrutura de pastas, modelagem em centavos inteiros e regras do Kardex.
- [**Segurança e LGPD**](./documentation/SEGURANCA_E_LGPD.md) — modelo OWASP MASVS, gestão de chave, portão biométrico *fail-closed*, sanitização de backups/CSV e controles LGPD.
- [**CI/CD e Releases**](./documentation/CI_CD_E_RELEASES.md) — pipelines GitHub Actions, SHA pinning, geração de APK/AAB e política do Dependabot.
- [**Política de Segurança**](./SECURITY.md) · [**Guia de Contribuição**](./CONTRIBUTING.md) · [**Código de Conduta**](./CODE_OF_CONDUCT.md)

---

## Apoie o Desenvolvedor (Pix)

O **Micro ERP** é gratuito, sem anúncios e sem mensalidade. Caso o projeto ajude o seu negócio ou comunidade, você pode contribuir voluntariamente via Pix:

- **Página com QR Code e valor sugerido:** https://mr-reinaldo.github.io/micro-erp/apoiar.html
- **Chave Aleatória Pix:** `706e1268-cdc2-4eb2-b766-95e86fcb9518`

---

## Comandos Principais (Bun)

```bash
bun install            # instala dependências
bun run start          # servidor Metro
bun run android        # compila e instala Development Build no Android
bun test               # executa toda a suíte de testes
bun run lint           # executa ESLint (expo lint)
bunx tsc --noEmit      # validação estrita TypeScript
bunx expo-doctor       # diagnóstico do SDK Expo
```
