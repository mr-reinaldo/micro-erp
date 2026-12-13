# Política de Segurança (`SECURITY.md`)

A segurança e a privacidade local-first são pilares centrais do **Micro ERP**.

## Arquitetura de Proteção de Dados

- **100% Offline (Zero Servidores):** O aplicativo não realiza chamadas de rede para sincronização em nuvem, telemetria, anúncios ou crash reports externos.
- **Criptografia em Repouso:** O banco SQLite local é cifrado via **SQLCipher (AES-256)** com chave aleatória de 256 bits armazenada no cofre de hardware (**Android Keystore / iOS Keychain** via `expo-secure-store`).
- **Prevenção de Backup Órfão:** O plugin `./plugins/withDisableAutoBackup.js` força `android:allowBackup="false"`, impedindo extração automática de arquivos de banco sem a chave do Keystore.
- **Proteção de Sessão:** Desbloqueio opcional por biometria/PIN (`expo-local-authentication`) e proteção contra captura de tela (`FLAG_SECURE` via `expo-screen-capture`).
- **Integridade de Backup Manual:** Snapshots `.json` são assinados e verificados com hash **SHA-256** antes da restauração atômica.

---

## Versões Suportadas

| Versão | Suporte de Segurança |
| :--- | :---: |
| `1.0.x` | Suportada |
| `< 1.0.0` | Não suportada |

---

## Como Reportar uma Vulnerabilidade

**Nunca abra uma Issue pública** contendo detalhes de exploração, tokens, chaves ou dados reais de usuários.

Utilize exclusivamente o canal privado do GitHub:
- **Private Vulnerability Reporting:** https://github.com/mr-reinaldo/micro-erp/security/advisories/new

Inclua no relato:
1. Descrição técnica do problema e impacto potencial (ex.: contorno do `AppSecurityGate`, falha de sanitização CSV/HTML, regressão no SQLCipher);
2. Passos mínimos para reprodução em ambiente de desenvolvimento;
3. Versão do aplicativo e plataforma (Android / iOS).

---

## Boas Práticas Obrigatórias para Contribuidores

- Nunca commite arquivos `.keystore`, `.jks`, `.pem`, `.env`, credenciais de lojas ou backups `.json`/`.csv` reais.
- Todos os PRs passam por varredura automática de segredos (**Gitleaks**), análise estática (**CodeQL**) e revisão de dependências (**Dependency Review**).
- Qualquer proposta que introduza telemetria oculta, transmissão remota não autorizada ou relaxamento de `allowBackup="false"` será rejeitada.
