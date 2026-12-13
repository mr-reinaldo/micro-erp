# Aviso Legal Complementar, Isenções e Responsabilidade (Micro ERP)

Este aviso legal complementa a **Licença MIT** (arquivo [`LICENSE`](./LICENSE)) e rege o uso do código-fonte e dos binários do projeto **Micro ERP**, distribuídos gratuitamente como software livre (*open-source*) no Brasil.

---

## 1. Software Livre "No Estado em que se Encontra" (*AS IS*)

Nos termos da Licença MIT e do Art. 10 da Lei nº 9.609/1998 (Lei do Software), o **Micro ERP** é fornecido gratuitamente **"NO ESTADO EM QUE SE ENCONTRA" (*AS IS*)**, sem garantias expressas ou implícitas de adequação a uma finalidade específica, ausência de falhas ou disponibilidade contínua.

Em nenhuma hipótese os autores, mantenedores ou contribuidores do projeto serão responsáveis por quaisquer danos diretos, indiretos, incidentais, emergentes ou lucros cessantes decorrentes do uso ou da impossibilidade de uso do aplicativo, inclusive perda de dados, divergências de cálculo, indisponibilidade de aparelho ou autuações administrativas/fiscais.

---

## 2. Isenção Fiscal, Tributária e Contábil

O **Micro ERP** é exclusivamente uma **ferramenta auxiliar particular de anotações e controle operacional**:

- **Não é sistema emissor fiscal:** não emite Nota Fiscal Eletrônica (`NF-e`), Nota Fiscal de Consumidor Eletrônica (`NFC-e`), Nota Fiscal de Serviços Eletrônica (`NFS-e`), Cupom Fiscal ou SAT.
- **Não transmite obrigações acessórias:** os resumos exibidos na tela de **Declaração do MEI (`DASN-SIMEI`)** e nos arquivos `.pdf`/`.csv` são **estimativas informativas** calculadas exclusivamente a partir dos registros lançados pelo próprio usuário dentro do aplicativo.
- **Teto e regras legais:** limites de faturamento (como R$ 81.000,00 anuais ou valores proporcionais aos meses ativos) e enquadramentos tributários dependem da legislação complementar vigente e de sublimites municipais/estaduais. O usuário é o único responsável por conferir os números junto ao Portal do Empreendedor (`gov.br/mei`), Receita Federal e/ou a um(a) **contador(a) devidamente habilitado(a)** antes de transmitir declarações ou recolher tributos.

---

## 3. Ausência de Serviços Financeiros ou Meios de Pagamento

O aplicativo **não** é instituição de pagamento, subadquirente, correspondente bancário ou intermediador financeiro nos termos da regulamentação do Banco Central do Brasil (BACEN). O Micro ERP não realiza cobranças, não movimenta dinheiro, não guarda credenciais bancárias e não se conecta a adquirentes de cartão ou arranjos de pagamento Pix.

---

## 4. Papéis e Responsabilidades sob a LGPD (Lei nº 13.709/2018)

O Micro ERP adota arquitetura **100% local e offline (*Zero-Knowledge*)**, sem servidores remotos, telemetria, rastreadores ou nuvem própria do projeto:

1. **Usuário como Controlador Único (Art. 5º, VI):** O empreendedor (MEI ou lojista) que instala o aplicativo e cadastra dados de clientes, fornecedores ou terceiros no aparelho é o **único Controlador** desses dados pessoais, cabendo-lhe observar a base legal adequada e atender às solicitações dos titulares.
2. **Desenvolvedores não são Controladores nem Operadores (Art. 5º, VII):** Como nenhum dado inserido no aplicativo jamais transita, é armazenado ou é acessado pelos autores ou contribuidores do código-fonte, o projeto não realiza tratamento de dados pessoais de clientes finais.
3. **Ferramentas embutidas no app:** Para apoiar a conformidade do empreendedor, o aplicativo disponibiliza registro opcional de autorização de contato, geração de ficha de portabilidade (`.json`), anonimização irreversível de dados pessoais (Art. 18) e trilha local de auditoria (`audit_log`).

---

## 5. Criptografia Local, Chaves de Hardware e Custódia de Backups

- Os dados em repouso no aparelho são cifrados com **SQLCipher (AES-256)** utilizando chave gerada no dispositivo via **Android Keystore / Apple Keychain**, com Auto Backup automático de sistema desabilitado (`android:allowBackup="false"`).
- Por consequência dessa arquitetura soberana, a desinstalação do aplicativo, perda, furto, dano ao aparelho ou apagamento do cofre torna **impossível** a recuperação remota de registros sem uma cópia de segurança exportada previamente.
- **Atenção ao exportar arquivos:** cópias manuais geradas em `.json`, `.csv` ou `.pdf` são gravadas em formato legível para permitir restauração, leitura em planilhas ou compartilhamento voluntário (ex.: Google Drive ou WhatsApp). Após a exportação, a guarda sigilosa e o descarte seguro desses arquivos são de responsabilidade exclusiva do usuário, aplicando-se as políticas de privacidade dos aplicativos ou serviços de terceiros escolhidos pelo próprio usuário.

---

## 6. Legislação Aplicável

Este aviso e o uso do aplicativo no território nacional interpretam-se conforme a legislação da **República Federativa do Brasil**, respeitados integralmente os termos da **Licença MIT**.
