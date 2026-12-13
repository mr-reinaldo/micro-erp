## Resumo da Alteração

Descreva de forma objetiva o que foi alterado e qual problema resolve.

## Checklist Obrigatório

- [ ] Li [`CONTRIBUTING.md`](./CONTRIBUTING.md) e [`LEGAL_NOTICE.md`](./LEGAL_NOTICE.md)
- [ ] A mudança mantém operação **100% offline**, zero telemetria e zero servidores externos
- [ ] Valores financeiros continuam em **centavos inteiros (`INTEGER`)** e taxas em **basis points**
- [ ] Telas seguem `AGENTS.md` (zero botões primários duplicados, `SelectInput` inline, zero modais aninhados, `useAppSafeArea()` + `useAppTheme()`)
- [ ] `bun test` executado com 100% de aprovação
- [ ] `bun run lint` e `bunx tsc --noEmit` executados sem erros
- [ ] Nenhum segredo, `.keystore`, `.env` ou dado real de cliente/usuário foi incluído nos commits
