export const DEV_PIX_CONFIG = {
  chave: '706e1268-cdc2-4eb2-b766-95e86fcb9518',
  titularExibicao: 'José Reinaldo',
  nomeEmv: 'Jose Reinaldo da Silva Co',
  cidadeEmv: 'SAO PAULO',
  txidPadrao: 'OJZf0tQeSp',
} as const;

function sanitizeAscii(texto: string, maxLen: number): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, maxLen);
}

function tlv(id: string, valor: string): string {
  const len = String(valor.length).padStart(2, '0');
  return `${id}${len}${valor}`;
}

/**
 * Calcula o CRC16-CCITT (0xFFFF, polinômio 0x1021) exigido pelo padrão Pix EMVCo.
 */
export function calcularCrc16Pix(payloadSemCrc: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payloadSemCrc.length; i++) {
    crc ^= payloadSemCrc.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface PixBrCodeOptions {
  chave?: string;
  nomeRecebedor?: string;
  cidade?: string;
  txid?: string;
  valorCentavos?: number;
}

/**
 * Gera um payload Pix Copia e Cola válido conforme manual BR Code do Banco Central.
 */
export function gerarPayloadPixBrCode(opcoes: PixBrCodeOptions = {}): string {
  const chave = (opcoes.chave ?? DEV_PIX_CONFIG.chave).trim();
  const nome = sanitizeAscii(opcoes.nomeRecebedor ?? DEV_PIX_CONFIG.nomeEmv, 25) || 'MICRO ERP';
  const cidade = sanitizeAscii(opcoes.cidade ?? DEV_PIX_CONFIG.cidadeEmv, 15) || 'BRASIL';
  const txidBruto = sanitizeAscii(opcoes.txid ?? DEV_PIX_CONFIG.txidPadrao, 25).replace(/\s+/g, '');
  const txid = txidBruto || '***';

  const merchantAccountInfo = tlv('00', 'BR.GOV.BCB.PIX') + tlv('01', chave);
  const campoValor =
    typeof opcoes.valorCentavos === 'number' && Number.isFinite(opcoes.valorCentavos) && opcoes.valorCentavos > 0
      ? tlv('54', (Math.round(opcoes.valorCentavos) / 100).toFixed(2))
      : '';
  const campoAdicional = tlv('05', txid);

  const semCrc =
    tlv('00', '01') +
    tlv('26', merchantAccountInfo) +
    tlv('52', '0000') +
    tlv('53', '986') +
    campoValor +
    tlv('58', 'BR') +
    tlv('59', nome) +
    tlv('60', cidade) +
    tlv('62', campoAdicional) +
    '6304';

  return `${semCrc}${calcularCrc16Pix(semCrc)}`;
}
