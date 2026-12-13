# CI/CD, GitHub Pages e Releases Android

Documentação da automação configurada em `.github/` para manter qualidade contínua, segurança da cadeia de suprimentos e geração de binários Android.

---

## 1. Workflows (`.github/workflows/`)

Todas as GitHub Actions são fixadas por **commit SHA completo** (proteção contra adulteração de tags) e executam com princípio de menor privilégio (`permissions` restritas):

- **`ci.yml` (`CI & Secret Scan`):**
  - Dispara em `push` e `pull_request` para `main`;
  - Executa **Gitleaks** (`gitleaks-action`) para bloquear qualquer vazamento de chave/token no código ou histórico;
  - Valida `bun install --frozen-lockfile`, `bunx tsc --noEmit`, `bun run lint` e `bun test`.
- **`security.yml` (`CodeQL & Dependency Review`):**
  - Análise estática **CodeQL** (`javascript-typescript`) em pushes e PRs na `main`;
  - **Dependency Review** em Pull Requests bloqueando vulnerabilidades de severidade `high` ou superior e licenças copyleft incompatíveis (`GPL-2.0`, `GPL-3.0`, `AGPL-3.0`).
- **`pages.yml` (`Deploy GitHub Pages`):**
  - Publica automaticamente o conteúdo estático simplificado de [`public/`](../public) sempre que houver alterações nessa pasta na branch `main`.
- **`release-android.yml` (`Android Release Build`):**
  - Dispara em tags semânticas `v*.*.*` ou via `workflow_dispatch` (com validação estrita de `RAW_LABEL` por regex via `env:` para impedir *script injection*);
  - Roda `tsc --noEmit` e `bun test`, executa `expo prebuild --platform android --clean`, compila o **APK (`arm64-v8a`)** e o **App Bundle (`.aab`)**, gera `SHA256SUMS.txt` e publica na **GitHub Releases**.

---

## 2. Assinatura Oficial Android via GitHub Secrets (Opcional)

Para assinar automaticamente as Releases com sua chave oficial de envio da Google Play:

1. Converta sua keystore `.jks` para Base64 localmente (`base64 -w 0 upload-keystore.jks`).
2. No repositório GitHub (*Settings → Secrets and variables → Actions*), crie os 4 segredos:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
3. Crie e envie uma tag de versão:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

Sem os segredos cadastrados, o workflow gera normalmente os artefatos com assinatura local de build e limpa qualquer arquivo temporário em `if: always()`.

---

## 3. Política de Atualizações do Dependabot (`.github/dependabot.yml`)

Para evitar notificações excessivas e PRs que quebrem o SDK do Expo:
- Frequência configurada para **mensal (`monthly`)**;
- Atualizações `minor` e `patch` consolidadas em **1 único PR agrupado** por ecossistema (`bun` e `github-actions`);
- Bumps `major` automáticos bloqueados para `expo`, `expo-*`, `react`, `react-dom` e `react-native`.
