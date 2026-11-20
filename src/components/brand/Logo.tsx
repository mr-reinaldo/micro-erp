import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import {
  BEAD_HALF,
  SYMBOL_ACCENT,
  SYMBOL_BEADS,
  SYMBOL_BEAM,
  SYMBOL_DY,
  WORDMARK_BOUNDS,
  WORDMARK_DOT,
  WORDMARK_HYPHEN,
  WORDMARK_STROKES,
} from './logoData';

const INK = '#0B1B1E';
const IVORY = '#FFF4DC';
const CORAL = '#FF7043';
const TEAL = '#0F6B73';
const TEAL_DEEP = '#06252B';

export type LogoVariant =
  /** Símbolo dentro do tile em gradiente (ícone do app). */
  | 'tile'
  /** Somente as contas do ábaco, sem fundo. */
  | 'symbol'
  /** Somente o nome "micro-erp". */
  | 'wordmark'
  /** Tile + nome. */
  | 'horizontal';

export type LogoProps = {
  variant?: LogoVariant;
  /** `light` = para fundos claros · `dark` = para fundos escuros. */
  mode?: 'light' | 'dark';
  /** Altura em dp. A largura acompanha a proporção de cada variante. */
  height?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

const beadPoly = (cx: number, cy: number, hw: number, hh: number) =>
  `M${cx - hw} ${cy}L${cx} ${cy - hh}L${cx + hw} ${cy}L${cx} ${cy + hh}Z`;

function Glyph({ main, accent, scale, cx, cy }: { main: string; accent: string; scale: number; cx: number; cy: number }) {
  const beads = SYMBOL_BEADS.map(([x, y]) => beadPoly(x, y, BEAD_HALF.w, BEAD_HALF.h)).join('');
  return (
    <G transform={`translate(${cx} ${cy}) scale(${scale}) translate(0 ${SYMBOL_DY})`}>
      <Path
        d={`M${SYMBOL_BEAM.x1} ${SYMBOL_BEAM.y}H${SYMBOL_BEAM.x2}`}
        stroke={main}
        strokeWidth={26}
        strokeLinecap="round"
        fill="none"
      />
      <Path d={beads} fill={main} stroke={main} strokeWidth={28} strokeLinejoin="round" />
      <Path
        d={beadPoly(SYMBOL_ACCENT[0], SYMBOL_ACCENT[1], BEAD_HALF.w, BEAD_HALF.h)}
        fill={accent}
        stroke={accent}
        strokeWidth={28}
        strokeLinejoin="round"
      />
    </G>
  );
}

function Wordmark({ main }: { main: string }) {
  return (
    <>
      <G fill="none" stroke={main} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round">
        {WORDMARK_STROKES.map((d, i) => (
          <Path key={i} d={d} />
        ))}
      </G>
      <Path d={WORDMARK_DOT} fill={main} stroke={main} strokeWidth={10} strokeLinejoin="round" />
      <Path d={WORDMARK_HYPHEN} fill={CORAL} stroke={CORAL} strokeWidth={14} strokeLinejoin="round" />
    </>
  );
}

function TileBg({ id, rx }: { id: string; rx: number }) {
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={TEAL} />
          <Stop offset="1" stopColor={TEAL_DEEP} />
        </LinearGradient>
        <RadialGradient id={`${id}-glow`} cx="0.25" cy="0.2" r="0.85">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.16} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={1024} height={1024} rx={rx} fill={`url(#${id}-bg)`} />
      <Rect width={1024} height={1024} rx={rx} fill={`url(#${id}-glow)`} />
    </>
  );
}

export function Logo({ variant = 'horizontal', mode = 'light', height = 40, style, accessibilityLabel = 'micro-erp' }: LogoProps) {
  const a11y = { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel };
  const text = mode === 'light' ? INK : IVORY;

  if (variant === 'tile') {
    return (
      <Svg width={height} height={height} viewBox="0 0 1024 1024" style={style} {...a11y}>
        <TileBg id="t" rx={230} />
        <Glyph main={IVORY} accent={CORAL} scale={1.1} cx={512} cy={512} />
      </Svg>
    );
  }

  if (variant === 'symbol') {
    return (
      <Svg width={height} height={height} viewBox="0 0 1024 1024" style={style} {...a11y}>
        <Glyph main={mode === 'light' ? TEAL : IVORY} accent={CORAL} scale={1} cx={512} cy={512} />
      </Svg>
    );
  }

  const { minX, minY, maxX, maxY } = WORDMARK_BOUNDS;
  const pad = 20;
  const vbW = maxX - minX + pad * 2;
  const vbH = maxY - minY + pad * 2;

  if (variant === 'wordmark') {
    return (
      <Svg width={(height * vbW) / vbH} height={height} viewBox={`${minX - pad} ${minY - pad} ${vbW} ${vbH}`} style={style} {...a11y}>
        <Wordmark main={text} />
      </Svg>
    );
  }

  // horizontal: tile 200 + texto, no mesmo desenho do arquivo SVG de marca
  const k = 1.15;
  const textW = (maxX - minX) * k;
  const W = 20 + 200 + 44 + textW + 24;
  const baseY = 120 - ((minY + maxY) / 2) * k;
  const tx = 264 - minX * k;
  return (
    <Svg width={(height * W) / 240} height={height} viewBox={`0 0 ${W} 240`} style={style} {...a11y}>
      <G transform="translate(20 20) scale(0.1953125)">
        <TileBg id="h" rx={230} />
        <Glyph main={IVORY} accent={CORAL} scale={1.1} cx={512} cy={512} />
      </G>
      <G transform={`translate(${tx} ${baseY}) scale(${k})`}>
        <Wordmark main={text} />
      </G>
    </Svg>
  );
}
