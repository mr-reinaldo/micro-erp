# Segurança, Criptografia e Conformidade LGPD

Documentação técnica dos controles implementados no **Micro ERP** com base nas recomendações **OWASP MASVS** e na **Lei Geral de Proteção de Dados (Lei nº 13.709/2018)**.

---

## 1. Armazenamento Cifrado e Gestão de Chaves (`src/database/`)

- **SQLCipher AES-256 (Fail-Closed em Produção):** No `DatabaseProvider`, o `PRAGMA key` é aplicado imediatamente após abrir o banco, seguido de `PRAGMA cipher_version;`. Em builds de produção (`!__DEV__`), se o módulo criptográfico não responder, a execução é abortada com mensagem amigável ao usuário (sem vazar SQL ou detalhes internos).
- **Chave Aleatória Isolada no Hardware:** Em `src/database/crypto-key.ts`, 32 bytes CSPRNG (`expo-crypto`) geram uma chave hex de 64 caracteres persistida no **Android Keystore / Apple Keychain** via `expo-secure-store`. Antes de enviar ao `PRAGMA key`, `isValidHexEncryptionKey()` valida estritamente `/^[0-9a-f]{64}$/i`.
- **Bloqueio de Auto Backup Órfão:** O plugin `plugins/withDisableAutoBackup.js` define `android:allowBackup="false"` e `android:fullBackupOnly="false"`, impedindo extração via `adb backup` ou sincronização sem chave na nuvem do sistema.

---

## 2. Portão de Sessão e Operações Sensíveis (`src/components/security/`)

- **Política *Fail-Closed* (`AppSecurityGate`):**
  - Enquanto `AppSettingsService.getSecurityPrefs()` carrega no boot, uma tela opaca (`initializing`) oculta qualquer conteúdo de rota;
  - Erros ou cancelamentos no subsistema `expo-local-authentication` nunca liberam acesso (`return false` / mantém `locked = true`);
  - O botão físico *Voltar* do Android é interceptado durante o bloqueio (`BackHandler`);
  - Quando `inactive` ou `background` é detectado com bloqueio ou proteção de tela ativos, uma cortina opaca oculta os valores na gaveta de aplicativos recentes.
- **Confirmação Biométrica/PIN Obrigatória em Ações Críticas:** Exigida antes de exportar/restaurar backup `.json`, exportar planilhas `.csv`, exportar ficha de portabilidade LGPD, apagar todos os dados ou limpar dados da loja.

---

## 3. Sanitização de Entradas e Exportações

- **Backup JSON (`src/services/backup.service.ts`):**
  - Verificação de integridade **SHA-256** antes da transação (formato v2);
  - Limite máximo de payload (**25 MB**) e de linhas por tabela (`100.000`);
  - Proteção contra *prototype pollution* (`hasOwn` + bloqueio de `__proto__`, `constructor`, `prototype`);
  - *Whitelist* explícita de chaves permitidas em `app_configuracoes`;
  - Sanitização de tipos nas **13 tabelas** operacionais e verificação `PRAGMA foreign_key_check` antes do `COMMIT` (com `ROLLBACK` automático se houver inconsistência).
- **Planilhas CSV (`src/utils/csv.ts`):** Neutralização de payloads de *CSV Formula / DDE Injection* prefixando apóstrofo (`'`) em strings iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r`.
- **Comprovantes HTML/PDF e Cache Temporário (`src/services/file-export.service.ts`):** Escape completo de HTML (incluindo `' -> &#39;`) e remoção automática em bloco `finally` dos arquivos temporários criados em `Paths.cache` após o compartilhamento ou leitura de backup.

---

## 4. Papéis na LGPD e Direitos dos Titulares

- **Arquitetura *Zero-Knowledge*:** Sem servidores próprios, cookies, SDKs de telemetria ou anúncios. O empreendedor que opera o dispositivo é o **Controlador único** (Art. 5º, VI) dos dados cadastrados localmente.
- **Aceite Expresso Versionado (`src/services/app-settings.service.ts` e `src/app/onboarding.tsx`):** Impede conclusão do onboarding sem checkbox afirmativo explícito, persistindo versão (`TERMOS_USO_VERSAO_ATUAL`) e timestamp ISO.
- **Art. 18 LGPD no App:** Registro de consentimento do cliente, exportação de ficha completa JSON (portabilidade), anonimização irreversível mantendo apenas totais agregados e trilha local em `audit_log`.
