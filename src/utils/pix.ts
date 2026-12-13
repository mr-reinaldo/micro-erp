export const PIX_COPIA_E_COLA_PADRAO =
  '00020126580014BR.GOV.BCB.PIX0136706e1268-cdc2-4eb2-b766-95e86fcb95185204000053039865802BR5925Jose Reinaldo da Silva Co6009SAO PAULO62140510OJZf0tQeSp6304CB98';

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
  payloadBase?: string;
  valorCentavos?: number;
}

/**
 * Gera um payload Pix Copia e Cola válido conforme manual BR Code do Banco Central,
 * operando diretamente a partir do código Copia e Cola base.
 */
export function gerarPayloadPixBrCode(opcoes: PixBrCodeOptions = {}): string {
  const baseCompleta = (opcoes.payloadBase ?? PIX_COPIA_E_COLA_PADRAO).trim();

  if (
    !(
      typeof opcoes.valorCentavos === 'number' &&
      Number.isFinite(opcoes.valorCentavos) &&
      opcoes.valorCentavos > 0
    )
  ) {
    return baseCompleta;
  }

  const campoValor = tlv('54', (Math.round(opcoes.valorCentavos) / 100).toFixed(2));
  const semCrcOriginal = baseCompleta.slice(0, -4);
  const semCrcComValor = semCrcOriginal.replace(
    '53039865802BR',
    `5303986${campoValor}5802BR`,
  );

  return `${semCrcComValor}${calcularCrc16Pix(semCrcComValor)}`;
}
