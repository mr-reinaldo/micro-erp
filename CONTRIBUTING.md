# Contribuindo com o Micro ERP

Obrigado pelo interesse em melhorar o **Micro ERP**! Este é um projeto open-source licenciado sob a **Licença MIT** e projetado para microempreendedores individuais (MEI) e pequenos negócios no Brasil.

---

## Princípios Inegociáveis do Projeto

1. **100% Local-First e Zero Telemetria:** Nenhum dado de vendas, estoque, clientes ou caixa deve ser enviado para servidores externos sem ação explícita do usuário (como exportação manual).
2. **Escopo de Livro de Registros:** O aplicativo não processa pagamentos, não se conecta a APIs bancárias/Pix e não emite documentos fiscais.
3. **Precisão em Centavos Inteiros:** Valores monetários devem ser armazenados e calculados em `INTEGER` (centavos), nunca em ponto flutuante (`FLOAT`/`REAL`).
4. **Diretrizes de UI/UX (`AGENTS.md`):**
   - Zero botões primários duplicados na mesma tela;
   - Use `SelectInput` inline em vez de chips horizontais soltos ou modais aninhados;
   - Use sempre `useAppSafeArea()` e `useAppTheme()` em novas telas e modais;
   - Preserve CRUD completo com reversibilidade e trilha `audit_log` quando aplicável.
5. **Zero Vazamento de Segredos ou Dados Reais:** Nunca inclua arquivos `.keystore`, `.jks`, `.env`, tokens, ou dumps reais de clientes/vendas em commits, Issues ou PRs.

---

## Ambiente de Desenvolvimento (Bun)

```bash
bun install
bun test
bun run lint
bunx tsc --noEmit
bunx expo-doctor
```

Para executar no emulador ou aparelho físico Android (Development Build nativa com SQLCipher):

```bash
bun run android
```

---

## Padrão de Commits e Pull Requests

- Utilize **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`).
- Todo Pull Request deve passar integralmente nos workflows de `CI & Secret Scan` (`tsc`, `eslint`, `bun test`, `gitleaks`) e `CodeQL`.
- Ao enviar contribuições para este repositório, você concorda que seu código será licenciado sob a mesma **Licença MIT** constante em [`LICENSE`](./LICENSE).
