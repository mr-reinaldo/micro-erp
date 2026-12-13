import { describe, expect, it } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PIX_COPIA_E_COLA_PADRAO, gerarPayloadPixBrCode } from '@/utils/pix';
import { gerarMatrizQrCode, gerarSvgPathQrCode } from '@/utils/qrcode';

const PAYLOAD_BANCO_ESPERADO =
  '00020126580014BR.GOV.BCB.PIX0136706e1268-cdc2-4eb2-b766-95e86fcb95185204000053039865802BR5925Jose Reinaldo da Silva Co6009SAO PAULO62140510OJZf0tQeSp6304CB98';

describe('Utils: Pix EMVCo & QR Code Offline', () => {
  it('deve gerar exatamente o BR Code estático oficial do desenvolvedor quando o valor for livre', () => {
    const payload = gerarPayloadPixBrCode();
    expect(payload).toBe(PAYLOAD_BANCO_ESPERADO);
    expect(payload).toBe(PIX_COPIA_E_COLA_PADRAO);
  });

  it('deve incluir tag 54 formatada e CRC16 válido quando informado valor em centavos', () => {
    const payload = gerarPayloadPixBrCode({ valorCentavos: 1500 });
    expect(payload).toContain('540515.00');
    expect(payload).toMatch(/6304[0-9A-F]{4}$/);
    expect(payload).not.toBe(PAYLOAD_BANCO_ESPERADO);
  });

  it('deve gerar matriz QR Code quadrada com finder patterns e SVG válido', () => {
    const payload = gerarPayloadPixBrCode({ valorCentavos: 2550 });
    const matriz = gerarMatrizQrCode(payload);
    expect(matriz.length).toBeGreaterThanOrEqual(21);
    expect(matriz.length).toBe(matriz[0].length);
    // Finder pattern superior esquerdo (0,0) = módulo escuro
    expect(matriz[0][0]).toBe(true);
    expect(matriz[1][1]).toBe(false);
    expect(matriz[2][2]).toBe(true);

    const svg = gerarSvgPathQrCode(matriz, 4);
    expect(svg.size).toBe(matriz.length + 8);
    expect(svg.path.startsWith('M')).toBe(true);
  });

  it('deve ser decodificado byte-a-byte pelo leitor óptico zbarimg quando disponível', () => {
    if (!fs.existsSync('/usr/bin/zbarimg')) return;

    const payloads = [gerarPayloadPixBrCode(), gerarPayloadPixBrCode({ valorCentavos: 1500 })];
    for (const payload of payloads) {
      const mat = gerarMatrizQrCode(payload);
      const qz = 4;
      const scale = 4;
      const dim = (mat.length + qz * 2) * scale;
      let pbm = `P1\n${dim} ${dim}\n`;
      for (let r = -qz; r < mat.length + qz; r++) {
        let row = '';
        for (let c = -qz; c < mat.length + qz; c++) {
          const dark = r >= 0 && r < mat.length && c >= 0 && c < mat.length && mat[r][c];
          row += (dark ? '1 ' : '0 ').repeat(scale);
        }
        pbm += `${row}\n`.repeat(scale);
      }

      const tmpPath = path.join(os.tmpdir(), `qr_pix_test_${Date.now()}_${Math.random()}.pbm`);
      fs.writeFileSync(tmpPath, pbm);
      try {
        const proc = Bun.spawnSync(['/usr/bin/zbarimg', '--quiet', '--raw', tmpPath]);
        expect(proc.exitCode).toBe(0);
        expect(proc.stdout.toString().trim()).toBe(payload);
      } finally {
        fs.rmSync(tmpPath, { force: true });
      }
    }
  });
});
