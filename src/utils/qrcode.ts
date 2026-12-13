/**
 * Gerador de QR Code ISO/IEC 18004 (Modo Byte, Nível de Correção L, Versões 1 a 12)
 * 100% offline e sem dependências externas.
 */

interface VersionSpec {
  version: number;
  totalCodewords: number;
  ecPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  alignments: readonly number[];
}

const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, totalCodewords: 26, ecPerBlock: 7, g1Blocks: 1, g1Data: 19, g2Blocks: 0, g2Data: 0, alignments: [] },
  { version: 2, totalCodewords: 44, ecPerBlock: 10, g1Blocks: 1, g1Data: 34, g2Blocks: 0, g2Data: 0, alignments: [6, 18] },
  { version: 3, totalCodewords: 70, ecPerBlock: 15, g1Blocks: 1, g1Data: 55, g2Blocks: 0, g2Data: 0, alignments: [6, 22] },
  { version: 4, totalCodewords: 100, ecPerBlock: 20, g1Blocks: 1, g1Data: 80, g2Blocks: 0, g2Data: 0, alignments: [6, 26] },
  { version: 5, totalCodewords: 134, ecPerBlock: 26, g1Blocks: 1, g1Data: 108, g2Blocks: 0, g2Data: 0, alignments: [6, 30] },
  { version: 6, totalCodewords: 172, ecPerBlock: 18, g1Blocks: 2, g1Data: 68, g2Blocks: 0, g2Data: 0, alignments: [6, 34] },
  { version: 7, totalCodewords: 196, ecPerBlock: 20, g1Blocks: 2, g1Data: 78, g2Blocks: 0, g2Data: 0, alignments: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecPerBlock: 24, g1Blocks: 2, g1Data: 97, g2Blocks: 0, g2Data: 0, alignments: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecPerBlock: 30, g1Blocks: 2, g1Data: 116, g2Blocks: 0, g2Data: 0, alignments: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecPerBlock: 18, g1Blocks: 2, g1Data: 68, g2Blocks: 2, g2Data: 69, alignments: [6, 28, 50] },
  { version: 11, totalCodewords: 404, ecPerBlock: 20, g1Blocks: 4, g1Data: 81, g2Blocks: 0, g2Data: 0, alignments: [6, 30, 54] },
  { version: 12, totalCodewords: 466, ecPerBlock: 24, g1Blocks: 2, g1Data: 92, g2Blocks: 2, g2Data: 93, alignments: [6, 32, 58] },
];

// Tabelas GF(256) com polinômio primitivo 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if ((x & 0x100) !== 0) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function gerarPolinomioGerador(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function calcularReedSolomon(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = gerarPolinomioGerador(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function utf8Bytes(texto: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(texto);
  }
  const arr: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    arr.push(texto.charCodeAt(i) & 0xff);
  }
  return new Uint8Array(arr);
}

function montarCodewords(bytes: Uint8Array, spec: VersionSpec): number[] {
  const totalDataCodewords = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const totalDataBits = totalDataCodewords * 8;
  const bits: number[] = [];

  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Modo Byte (0100) + contagem de caracteres (8 bits v1-9, 16 bits v10+)
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  // Terminador (até 4 zeros)
  const remaining = totalDataBits - bits.length;
  for (let i = 0; i < Math.min(4, remaining); i++) {
    bits.push(0);
  }
  // Alinha ao múltiplo de 8
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) {
      b = (b << 1) | bits[i + j];
    }
    dataBytes.push(b);
  }

  // Bytes de preenchimento alternados (0xEC, 0x11)
  let padIdx = 0;
  while (dataBytes.length < totalDataCodewords) {
    dataBytes.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  // Divide em blocos e gera bytes de correção de erro
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < spec.g1Blocks; i++) {
    const slice = new Uint8Array(dataBytes.slice(offset, offset + spec.g1Data));
    dataBlocks.push(slice);
    ecBlocks.push(calcularReedSolomon(slice, spec.ecPerBlock));
    offset += spec.g1Data;
  }
  for (let i = 0; i < spec.g2Blocks; i++) {
    const slice = new Uint8Array(dataBytes.slice(offset, offset + spec.g2Data));
    dataBlocks.push(slice);
    ecBlocks.push(calcularReedSolomon(slice, spec.ecPerBlock));
    offset += spec.g2Data;
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
  for (let col = 0; col < maxDataLen; col++) {
    for (const blk of dataBlocks) {
      if (col < blk.length) interleaved.push(blk[col]);
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const blk of ecBlocks) {
      interleaved.push(blk[col]);
    }
  }

  return interleaved;
}

function bchFormatInfo(mask: number): number {
  // ECC Level L = 01
  const data = (0b01 << 3) | mask;
  let d = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((d & (1 << i)) !== 0) {
      d ^= poly << (i - 10);
    }
  }
  return ((data << 10) | d) ^ 0x5412;
}

function bchVersionInfo(version: number): number {
  let d = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((d & (1 << i)) !== 0) {
      d ^= poly << (i - 12);
    }
  }
  return (version << 12) | d;
}

function construirMatrizBase(spec: VersionSpec): {
  modules: boolean[][];
  reserved: boolean[][];
  size: number;
} {
  const size = spec.version * 4 + 17;
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const isBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const isBlack =
          !isBorder &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(rr, cc, isBlack);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const pos = spec.alignments;
  for (const r of pos) {
    for (const c of pos) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFixed(r + dr, c + dc, dist !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Dark module obrigatório
  setFixed(spec.version * 4 + 9, 8, true);

  // Reserva áreas de Format Info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) {
      reserved[size - 1 - i][8] = true;
    }
  }

  // Version info para versões >= 7
  if (spec.version >= 7) {
    const vBits = bchVersionInfo(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      setFixed(a, size - 11 + b, bit);
      setFixed(size - 11 + b, a, bit);
    }
  }

  return { modules, reserved, size };
}

function aplicarFormatInfo(modules: boolean[][], size: number, mask: number): void {
  const fmt = bchFormatInfo(mask);
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >>> i) & 1) === 1;

    // Vertical (coluna 8)
    if (i < 6) {
      modules[i][8] = bit;
    } else if (i < 8) {
      modules[i + 1][8] = bit;
    } else {
      modules[size - 15 + i][8] = bit;
    }

    // Horizontal (linha 8)
    if (i < 8) {
      modules[8][size - 1 - i] = bit;
    } else if (i < 9) {
      modules[8][7] = bit;
    } else {
      modules[8][14 - i] = bit;
    }
  }
}

function aplicarDadosEMascara(
  baseModules: boolean[][],
  reserved: boolean[][],
  size: number,
  codewords: number[],
  mask: number,
): boolean[][] {
  const modules = baseModules.map((row) => [...row]);
  const totalBits = codewords.length * 8;

  const maskBit = (r: number, c: number): boolean => {
    switch (mask) {
      case 0:
        return (r + c) % 2 === 0;
      case 1:
        return r % 2 === 0;
      case 2:
        return c % 3 === 0;
      case 3:
        return (r + c) % 3 === 0;
      case 4:
        return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5:
        return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6:
        return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default:
        return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  let bitIdx = 0;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = rightCol - dc;
        if (reserved[r][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          const byte = codewords[bitIdx >>> 3];
          bit = ((byte >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        modules[r][c] = maskBit(r, c) ? !bit : bit;
      }
    }
    upward = !upward;
  }

  aplicarFormatInfo(modules, size, mask);
  return modules;
}

function calcularPenalidade(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Regra 1: corridas horizontais e verticais >= 5
  for (let r = 0; r < n; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Regra 2: blocos 2x2 da mesma cor
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (modules[r][c + 1] === v && modules[r + 1][c] === v && modules[r + 1][c + 1] === v) {
        penalty += 3;
      }
    }
  }

  // Regra 4: proporção escuro/claro
  let darkCount = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const pct = (darkCount * 100) / (n * n);
  const prev5 = Math.floor(pct / 5) * 5;
  const next5 = Math.ceil(pct / 5) * 5;
  penalty += Math.min(Math.abs(prev5 - 50), Math.abs(next5 - 50)) * 2;

  return penalty;
}

/**
 * Gera a matriz booleana (true = módulo escuro) de um QR Code ISO/IEC 18004.
 */
export function gerarMatrizQrCode(texto: string): boolean[][] {
  const bytes = utf8Bytes(texto);
  const spec = VERSION_SPECS.find((v) => {
    const capBytes = v.g1Blocks * v.g1Data + v.g2Blocks * v.g2Data;
    const headerBits = v.version >= 10 ? 20 : 12;
    return bytes.length * 8 + headerBits <= capBytes * 8;
  });

  if (!spec) {
    throw new Error('Conteúdo excede a capacidade máxima do gerador QR Code.');
  }

  const codewords = montarCodewords(bytes, spec);
  const { modules: base, reserved, size } = construirMatrizBase(spec);

  let melhorMatriz: boolean[][] | null = null;
  let menorPenalidade = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    const candidata = aplicarDadosEMascara(base, reserved, size, codewords, mask);
    const p = calcularPenalidade(candidata);
    if (p < menorPenalidade) {
      menorPenalidade = p;
      melhorMatriz = candidata;
    }
  }

  return melhorMatriz!;
}

/**
 * Converte a matriz do QR Code em um único `<Path d="..." />` SVG com margem silenciosa.
 */
export function gerarSvgPathQrCode(
  matriz: boolean[][],
  quietZone = 4,
): { size: number; path: string } {
  const n = matriz.length;
  const size = n + quietZone * 2;
  const chunks: string[] = [];

  for (let r = 0; r < n; r++) {
    let runStart = -1;
    for (let c = 0; c <= n; c++) {
      const dark = c < n ? matriz[r][c] : false;
      if (dark && runStart === -1) {
        runStart = c;
      } else if (!dark && runStart !== -1) {
        const x = runStart + quietZone;
        const y = r + quietZone;
        const w = c - runStart;
        chunks.push(`M${x},${y}h${w}v1h-${w}z`);
        runStart = -1;
      }
    }
  }

  return { size, path: chunks.join('') };
}
