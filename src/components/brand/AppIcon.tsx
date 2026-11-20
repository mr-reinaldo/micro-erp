import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { beadPath, icons, type IconName } from './icons';

export type AppIconProps = {
  /** Nome do ícone (ver `iconNames`). */
  name: IconName;
  /** Tamanho em dp. Padrão: 24. */
  size?: number;
  /** Cor do traço. Padrão: tinta da marca. */
  color?: string;
  /** Cor de destaque (a "conta" do ábaco). Padrão: brasa da marca. Use a mesma cor do traço para um ícone monocromático. */
  accent?: string;
  /** Espessura do traço na grade de 24. Padrão: 1.75. */
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
  /** Rótulo para leitores de tela. Sem rótulo, o ícone é tratado como decorativo. */
  accessibilityLabel?: string;
};

export function AppIcon({
  name,
  size = 24,
  color = '#0B1B1E',
  accent = '#FF7043',
  strokeWidth = 1.75,
  style,
  accessibilityLabel,
}: AppIconProps) {
  const def = icons[name] as {
    d: readonly string[];
    a?: readonly string[];
    b?: readonly (readonly [number, number, number])[];
  };

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={style}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}>
      <G stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {def.d.map((d, i) => (
          <Path key={`d${i}`} d={d} />
        ))}
      </G>
      {def.a ? (
        <G stroke={accent} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          {def.a.map((d, i) => (
            <Path key={`a${i}`} d={d} />
          ))}
        </G>
      ) : null}
      {def.b ? (
        <G fill={accent} stroke={accent} strokeWidth={1} strokeLinejoin="round">
          {def.b.map(([cx, cy, s], i) => (
            <Path key={`b${i}`} d={beadPath(cx, cy, s)} />
          ))}
        </G>
      ) : null}
    </Svg>
  );
}
