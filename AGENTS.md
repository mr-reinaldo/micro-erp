This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch <https://docs.expo.dev/llms.txt> — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Package Manager & Commands

O projeto utiliza **Bun** como o principal gerenciador de pacotes e executor de comandos (`bun.lock` presente).

```bash
bunx expo install <package>  # SEMPRE use em vez de npm/yarn/pnpm/bun add — resolve versões compatíveis com o SDK Expo
bun run start               # inicia o servidor de desenvolvimento
bun run lint                # executa o linter
bunx tsc --noEmit           # checagem de tipos com TypeScript
bunx expo-doctor            # diagnostica problemas de dependências e configuração
bunx expo install --fix     # corrige versões incompatíveis de pacotes
```

Execute `bun run lint` e `bunx tsc --noEmit` antes de declarar qualquer tarefa como concluída.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: <https://docs.expo.dev/router/introduction.md>

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: <https://docs.expo.dev/eas/index.md>

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: <https://docs.expo.dev/versions/latest/index.md>

## Diretrizes de UI/UX e Regras de Negócio (Memorizadas Sempre)

1. **Zero Botões Duplicados com Mesma Função na Mesma Tela**:
   - O botão de ação primária de criação (`[+ Novo]` / `[+ Nova]`) fica exclusivamente fixado no cabeçalho (`header`) ou `topBar`.
   - O `EmptyState` deve atuar apenas como informativo com ícone, título e texto orientativo. **NUNCA** adicionar `actionTitle`/`onAction` no `EmptyState` que repita uma ação já existente no cabeçalho ou nas barras de navegação.

2. **SelectInput em Vez de Badges/Chips Soltos**:
   - Filtros de status, categorias, tipos e formulários devem utilizar exclusivamente o componente `SelectInput` limpo.
   - Não utilizar ScrollViews horizontais de badges/chips (`filterChip`, `categoryChip`) para seleção.

3. **Zero Modais Aninhados**:
   - O `SelectInput` opera de forma inline expansível com animação, sem invocar um `<Modal>` nativo sobre outro modal existente.

4. **Safe Areas e Compatibilidade com Botões Virtuais do Android**:
   - Utilizar sempre o hook `useAppSafeArea()`.
   - Cabeçalhos fixos com `topInset` para impedir que o scroll do conteúdo passe por baixo da barra de notificações.
   - Listas roláveis (`FlatList`/`ScrollView`) com `contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 24 }]}` (ou `tabBottomInset + 24` em telas com abas).
   - Modais com `paddingBottom: modalBottomInset` para os botões nunca ficarem sob a barra nativa de 3 botões do Android.

5. **CRUD Pleno e Reversibilidade em Todas as Telas**:
   - Todas as entidades (Produtos, Clientes, Fornecedores, Categorias, Contas a Pagar, Livro-Caixa, Vendas, Fiado) devem permitir criar, listar, editar e excluir/cancelar.
   - Vendas devem possuir steppers no card do PDV, listagem de histórico e estorno atômico com devolução ao Kardex e reversão financeira no caixa e contas a receber.
   - Fiado com baixa parcial/total, cancelamento de parcelas e cobrança via WhatsApp.
   - Contas a pagar com quitação automática e saída no livro-caixa.
