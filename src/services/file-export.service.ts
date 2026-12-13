import { Share } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { formatCentavosToBRL } from '@/utils/currency';
import { formatDateBR, formatDateTimeBR } from '@/utils/date';
import { formatDocument } from '@/utils/document';
import { formatPhone } from '@/utils/phone';
import type { AuthUserProfile } from './app-settings.service';
import type { FechamentoMeioPagamento } from '@/repositories/caixa.repository';
import type { ResumoAnualMeiDasn } from '@/repositories/relatorio-mei.repository';

const hasFileSystemNative = Boolean(requireOptionalNativeModule('FileSystem'));
const hasSharingNative = Boolean(requireOptionalNativeModule('ExpoSharing'));
const hasDocPickerNative = Boolean(requireOptionalNativeModule('ExpoDocumentPicker'));
const hasPrintNative = Boolean(requireOptionalNativeModule('ExpoPrint'));

let FsPkg: typeof import('expo-file-system') | null = null;
if (hasFileSystemNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    FsPkg = require('expo-file-system');
  } catch {
    FsPkg = null;
  }
}

let SharingPkg: typeof import('expo-sharing') | null = null;
if (hasSharingNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    SharingPkg = require('expo-sharing');
  } catch {
    SharingPkg = null;
  }
}

let DocPickerPkg: typeof import('expo-document-picker') | null = null;
if (hasDocPickerNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    DocPickerPkg = require('expo-document-picker');
  } catch {
    DocPickerPkg = null;
  }
}

let PrintPkg: typeof import('expo-print') | null = null;
if (hasPrintNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    PrintPkg = require('expo-print');
  } catch {
    PrintPkg = null;
  }
}

const MAX_IMPORT_JSON_BYTES = 25 * 1024 * 1024;

function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export const FileExportService = {
  /**
   * Cria um arquivo real (.json ou .csv com BOM UTF-8) em `Paths.cache` e abre o menu nativo do SO
   * (permitindo salvar em Arquivos, Google Drive, e-mail, WhatsApp etc. sem limite de 1MB do Binder).
   */
  async compartilharArquivoTexto(params: {
    nomeArquivo: string;
    conteudo: string;
    mimeType: 'application/json' | 'text/csv' | 'text/plain';
    tituloDialogo: string;
  }): Promise<void> {
    const { nomeArquivo, conteudo, mimeType, tituloDialogo } = params;
    const textoFinal =
      mimeType === 'text/csv' && !conteudo.startsWith('\uFEFF')
        ? `\uFEFF${conteudo}`
        : conteudo;

    if (FsPkg && SharingPkg && (await SharingPkg.isAvailableAsync())) {
      const safeName = sanitizeFileName(nomeArquivo);
      const file = new FsPkg.File(FsPkg.Paths.cache, safeName);
      if (file.exists) {
        file.delete();
      }
      file.create();
      file.writeSync(textoFinal);

      try {
        await SharingPkg.shareAsync(file.uri, {
          mimeType,
          dialogTitle: tituloDialogo,
        });
      } finally {
        try {
          if (file.exists) file.delete();
        } catch {
          // ignora falha secundária de limpeza de cache
        }
      }
      return;
    }

    await Share.share({
      title: tituloDialogo,
      message: textoFinal,
    });
  },

  /**
   * Abre o seletor nativo de documentos do sistema operacional para escolher um arquivo `.json` de backup.
   */
  async selecionarArquivoJson(): Promise<{ nome: string; conteudo: string } | null> {
    if (!DocPickerPkg || !FsPkg) {
      throw new Error(
        'O seletor nativo de arquivos requer a Development/Production Build compilada. Você ainda pode colar o JSON manualmente abaixo.',
      );
    }

    const res = await DocPickerPkg.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (res.canceled || !res.assets?.[0]) {
      return null;
    }

    const asset = res.assets[0];
    if (typeof asset.size === 'number' && asset.size > MAX_IMPORT_JSON_BYTES) {
      throw new Error('O arquivo selecionado ultrapassa o limite de segurança de 25 MB.');
    }
    const pickedFile = new FsPkg.File(asset.uri);
    try {
      const conteudo = await pickedFile.text();
      if (conteudo.length > MAX_IMPORT_JSON_BYTES) {
        throw new Error('O conteúdo do backup ultrapassa o limite de segurança de 25 MB.');
      }
      return {
        nome: asset.name,
        conteudo,
      };
    } finally {
      try {
        if (pickedFile.exists) pickedFile.delete();
      } catch {
        // ignora se URI externa não permitir remoção
      }
    }
  },

  /**
   * Gera um arquivo PDF timbrado a partir de HTML e abre o compartilhamento nativo.
   */
  async gerarECompartilharPdf(params: {
    nomeArquivo: string;
    html: string;
    tituloDialogo: string;
  }): Promise<void> {
    if (!PrintPkg || !SharingPkg) {
      throw new Error('A geração de PDF exige a Development/Production Build nativa.');
    }

    const { uri } = await PrintPkg.printToFileAsync({ html: params.html });

    let finalUri = uri;
    let fileToCleanup: InstanceType<NonNullable<typeof FsPkg>['File']> | null = null;
    if (FsPkg) {
      try {
        const safeName = sanitizeFileName(
          params.nomeArquivo.endsWith('.pdf') ? params.nomeArquivo : `${params.nomeArquivo}.pdf`,
        );
        const destFile = new FsPkg.File(FsPkg.Paths.cache, safeName);
        if (destFile.exists) {
          destFile.delete();
        }
        const tempFile = new FsPkg.File(uri);
        tempFile.moveSync(destFile);
        finalUri = destFile.uri;
        fileToCleanup = destFile;
      } catch {
        finalUri = uri;
        fileToCleanup = new FsPkg.File(uri);
      }
    }

    try {
      await SharingPkg.shareAsync(finalUri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: params.tituloDialogo,
      });
    } finally {
      if (fileToCleanup) {
        try {
          if (fileToCleanup.exists) fileToCleanup.delete();
        } catch {
          // ignora falha secundária de limpeza de cache
        }
      }
    }
  },

  gerarHtmlDemonstrativoRegistro(params: {
    estabelecimento?: AuthUserProfile | null;
    tituloDocumento: string;
    codigo: string;
    statusLabel: string;
    dataHora: string;
    clienteNome?: string | null;
    formaRegistro?: string | null;
    observacoes?: string | null;
    itens: {
      descricao: string;
      quantidade: number;
      precoUnitarioCentavos: number;
      descontoItemCentavos?: number;
      subtotalCentavos: number;
    }[];
    subtotalCentavos: number;
    descontoCentavos: number;
    acrescimoCentavos?: number;
    valorTotalCentavos: number;
    trocoCentavos?: number;
  }): string {
    const nomeLoja = escapeHtml(
      params.estabelecimento?.nomeFantasia || params.estabelecimento?.nome || 'Micro ERP · Livro de Registros',
    );
    const docLoja = params.estabelecimento?.documentoLoja
      ? formatDocument(params.estabelecimento.documentoLoja)
      : '';
    const telLoja = params.estabelecimento?.telefoneLoja
      ? formatPhone(params.estabelecimento.telefoneLoja)
      : '';

    const linhasHtml = params.itens
      .map(
        (it) => `
        <tr>
          <td>${escapeHtml(it.descricao)}</td>
          <td class="num">${Number.isInteger(it.quantidade) ? it.quantidade : it.quantidade.toLocaleString('pt-BR')}</td>
          <td class="num">${formatCentavosToBRL(it.precoUnitarioCentavos)}</td>
          <td class="num bold">${formatCentavosToBRL(it.subtotalCentavos)}</td>
        </tr>`,
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #0B1B1E; margin: 32px; font-size: 13px; }
    .header { border-bottom: 2px solid #0F6B73; padding-bottom: 14px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-start; }
    .brand { font-size: 20px; font-weight: 800; color: #06252B; }
    .meta-shop { font-size: 12px; color: #4A5D61; margin-top: 4px; }
    .badge { background: #E4F2F3; color: #0F6B73; font-weight: 700; padding: 5px 12px; border-radius: 99px; font-size: 11px; text-transform: uppercase; }
    .info-box { background: #F7F3E8; border: 1px solid #DFD9C8; border-radius: 10px; padding: 12px 16px; margin-bottom: 18px; }
    .info-row { margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #4A5D61; border-bottom: 1px solid #DFD9C8; padding: 8px 6px; }
    td { padding: 9px 6px; border-bottom: 1px solid #EFECE2; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .totals { width: 280px; margin-left: auto; background: #F7F3E8; border: 1px solid #DFD9C8; border-radius: 10px; padding: 12px 16px; }
    .tot-row { display: flex; justify-content: space-between; margin: 5px 0; font-variant-numeric: tabular-nums; }
    .tot-final { border-top: 1px solid #DFD9C8; padding-top: 8px; margin-top: 8px; font-size: 16px; font-weight: 800; color: #0F6B73; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px dashed #DFD9C8; font-size: 11px; color: #64777B; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${nomeLoja}</div>
      <div class="meta-shop">
        ${docLoja ? `Doc: ${escapeHtml(docLoja)}` : ''}
        ${docLoja && telLoja ? ' · ' : ''}
        ${telLoja ? `Tel: ${escapeHtml(telLoja)}` : ''}
      </div>
    </div>
    <div class="badge">${escapeHtml(params.tituloDocumento)}</div>
  </div>

  <div class="info-box">
    <div class="info-row"><strong>Número:</strong> ${escapeHtml(params.codigo)} · <strong>Situação:</strong> ${escapeHtml(params.statusLabel)}</div>
    <div class="info-row"><strong>Data e Hora:</strong> ${escapeHtml(params.dataHora)}</div>
    ${params.clienteNome ? `<div class="info-row"><strong>Cliente:</strong> ${escapeHtml(params.clienteNome)}</div>` : ''}
    ${params.formaRegistro ? `<div class="info-row"><strong>Forma de Pagamento:</strong> ${escapeHtml(params.formaRegistro)}</div>` : ''}
    ${params.observacoes ? `<div class="info-row"><strong>Observações:</strong> ${escapeHtml(params.observacoes)}</div>` : ''}
  </div>

  <table>
    <thead>
      <tr>
        <th>Descrição do Item</th>
        <th class="num">Qtd</th>
        <th class="num">Unitário</th>
        <th class="num">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${linhasHtml}
    </tbody>
  </table>

  <div class="totals">
    <div class="tot-row"><span>Subtotal:</span><span>${formatCentavosToBRL(params.subtotalCentavos)}</span></div>
    ${params.descontoCentavos > 0 ? `<div class="tot-row"><span>Desconto:</span><span>- ${formatCentavosToBRL(params.descontoCentavos)}</span></div>` : ''}
    ${(params.acrescimoCentavos ?? 0) > 0 ? `<div class="tot-row"><span>Acréscimo:</span><span>+ ${formatCentavosToBRL(params.acrescimoCentavos ?? 0)}</span></div>` : ''}
    <div class="tot-row tot-final"><span>Total:</span><span>${formatCentavosToBRL(params.valorTotalCentavos)}</span></div>
    ${(params.trocoCentavos ?? 0) > 0 ? `<div class="tot-row"><span>Troco devolvido:</span><span>${formatCentavosToBRL(params.trocoCentavos ?? 0)}</span></div>` : ''}
  </div>

  <div class="footer">
    Comprovante simples para conferência gerado pelo Micro ERP. Documento sem valor fiscal.
  </div>
</body>
</html>`;
  },

  gerarHtmlFechamentoCaixa(params: {
    estabelecimento?: AuthUserProfile | null;
    periodoLabel: string;
    totalEntradasCentavos: number;
    totalSaidasCentavos: number;
    saldoLiquidoCentavos: number;
    porMeio: FechamentoMeioPagamento[];
  }): string {
    const nomeLoja = escapeHtml(
      params.estabelecimento?.nomeFantasia || params.estabelecimento?.nome || 'Micro ERP · Livro-Caixa',
    );
    const linhas = params.porMeio
      .map(
        (m) => `
        <tr>
          <td>${escapeHtml(m.meioNome)}</td>
          <td class="num">${m.totalLancamentos}</td>
          <td class="num" style="color:#0D7A52;">+ ${formatCentavosToBRL(m.totalEntradasCentavos)}</td>
          <td class="num" style="color:#C8372D;">- ${formatCentavosToBRL(m.totalSaidasCentavos)}</td>
          <td class="num bold">${formatCentavosToBRL(m.saldoLiquidoCentavos)}</td>
        </tr>`,
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #0B1B1E; margin: 32px; font-size: 13px; }
    .header { border-bottom: 2px solid #0F6B73; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 20px; font-weight: 800; color: #06252B; }
    .sub { font-size: 12px; color: #4A5D61; margin-top: 4px; }
    .cards { display: flex; gap: 12px; margin-bottom: 20px; }
    .card { flex: 1; background: #F7F3E8; border: 1px solid #DFD9C8; border-radius: 10px; padding: 12px; }
    .card-label { font-size: 11px; text-transform: uppercase; color: #4A5D61; font-weight: 700; }
    .card-val { font-size: 18px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #4A5D61; border-bottom: 1px solid #DFD9C8; padding: 8px 6px; }
    td { padding: 9px 6px; border-bottom: 1px solid #EFECE2; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px dashed #DFD9C8; font-size: 11px; color: #64777B; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">${nomeLoja}</div>
    <div class="sub">Resumo do Caixa · ${escapeHtml(params.periodoLabel)} · Gerado em ${formatDateTimeBR(new Date().toISOString())}</div>
  </div>

  <div class="cards">
    <div class="card">
      <div class="card-label">Total que Entrou</div>
      <div class="card-val" style="color:#0D7A52;">${formatCentavosToBRL(params.totalEntradasCentavos)}</div>
    </div>
    <div class="card">
      <div class="card-label">Total que Saiu</div>
      <div class="card-val" style="color:#C8372D;">${formatCentavosToBRL(params.totalSaidasCentavos)}</div>
    </div>
    <div class="card">
      <div class="card-label">Sobrou no Caixa</div>
      <div class="card-val" style="color:#0F6B73;">${formatCentavosToBRL(params.saldoLiquidoCentavos)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Forma de Pagamento</th>
        <th class="num">Qtd</th>
        <th class="num">Entrou</th>
        <th class="num">Saiu</th>
        <th class="num">Saldo</th>
      </tr>
    </thead>
    <tbody>
      ${linhas || '<tr><td colspan="5" style="text-align:center;">Nenhuma movimentação anotada neste período.</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    Resumo de controle interno gerado pelo Micro ERP em ${formatDateBR(new Date().toISOString())}.
  </div>
</body>
</html>`;
  },

  gerarHtmlRelatorioMei(params: {
    estabelecimento?: AuthUserProfile | null;
    resumo: ResumoAnualMeiDasn;
  }): string {
    const { resumo } = params;
    const nomeLoja = escapeHtml(
      params.estabelecimento?.nomeFantasia || params.estabelecimento?.nome || 'Meu Negócio MEI',
    );
    const docLoja = params.estabelecimento?.documentoLoja
      ? formatDocument(params.estabelecimento.documentoLoja)
      : '';

    const linhasMeses = resumo.meses
      .map(
        (m) => `
        <tr>
          <td><strong>${escapeHtml(m.nomeMes)}</strong></td>
          <td class="num">${m.qtdRegistros}</td>
          <td class="num">${formatCentavosToBRL(m.comercioCentavos)}</td>
          <td class="num">${formatCentavosToBRL(m.servicosCentavos)}</td>
          <td class="num bold">${formatCentavosToBRL(m.totalBrutoCentavos)}</td>
        </tr>`,
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #0B1B1E; margin: 28px; font-size: 12px; }
    .header { border-bottom: 2px solid #0F6B73; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; }
    .brand { font-size: 19px; font-weight: 800; color: #06252B; }
    .sub { font-size: 12px; color: #4A5D61; margin-top: 4px; }
    .badge { background: #E3F1F2; color: #0F6B73; font-weight: 800; padding: 5px 12px; border-radius: 99px; font-size: 11px; }
    .cards { display: flex; gap: 10px; margin-bottom: 16px; }
    .card { flex: 1; background: #F7F3E8; border: 1px solid #DFD9C8; border-radius: 10px; padding: 12px; }
    .card-label { font-size: 10px; text-transform: uppercase; color: #4A5D61; font-weight: 700; }
    .card-val { font-size: 16px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .limit-box { background: #E3F1F2; border: 1px solid #B9DCE0; border-radius: 10px; padding: 10px 14px; margin-bottom: 16px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; color: #4A5D61; border-bottom: 1px solid #DFD9C8; padding: 7px 6px; }
    td { padding: 7px 6px; border-bottom: 1px solid #EFECE2; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px dashed #DFD9C8; font-size: 11px; color: #64777B; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${nomeLoja}</div>
      <div class="sub">
        ${docLoja ? `CNPJ/CPF: ${escapeHtml(docLoja)} · ` : ''}Resumo para Declaração Anual do MEI (DASN-SIMEI) · Ano-base ${resumo.ano}
      </div>
    </div>
    <div class="badge">ANO ${resumo.ano}</div>
  </div>

  <div class="cards">
    <div class="card">
      <div class="card-label">1. Comércio / Indústria (Produtos)</div>
      <div class="card-val" style="color:#0F6B73;">${formatCentavosToBRL(resumo.receitaComercioCentavos)}</div>
    </div>
    <div class="card">
      <div class="card-label">2. Prestação de Serviços</div>
      <div class="card-val" style="color:#0F6B73;">${formatCentavosToBRL(resumo.receitaServicosCentavos)}</div>
    </div>
    <div class="card">
      <div class="card-label">Receita Bruta Total no Ano</div>
      <div class="card-val" style="color:#0D7A5F;">${formatCentavosToBRL(resumo.receitaBrutaTotalCentavos)}</div>
    </div>
  </div>

  <div class="limit-box">
    <strong>Limite MEI considerado (${resumo.mesesAtivosNoAno} ${resumo.mesesAtivosNoAno === 1 ? 'mês ativo' : 'meses ativos'}):</strong>
    ${formatCentavosToBRL(resumo.limiteAnualCentavos)} · Utilizado: <strong>${resumo.percentualLimiteUsado.toLocaleString('pt-BR')}%</strong>
  </div>

  <table>
    <thead>
      <tr>
        <th>Mês (${resumo.ano})</th>
        <th class="num">Vendas</th>
        <th class="num">Comércio (Produtos)</th>
        <th class="num">Serviços</th>
        <th class="num">Total do Mês</th>
      </tr>
    </thead>
    <tbody>
      ${linhasMeses}
    </tbody>
  </table>

  <div class="footer">
    Demonstrativo auxiliar informativo gerado pelo Micro ERP em ${formatDateBR(new Date().toISOString())}. Baseado apenas nos registros lançados no aparelho — não constitui declaração oficial transmitida à Receita Federal nem substitui orientação contábil profissional. Caso tenha emitido notas fiscais fora do aplicativo, some-as ao preencher a DASN-SIMEI no Portal do Empreendedor.
  </div>
</body>
</html>`;
  },
};
