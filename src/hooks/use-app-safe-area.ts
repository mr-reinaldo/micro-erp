import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Platform } from 'react-native';

/**
 * Hook centralizado para gerenciar Safe Area, identificando se o dispositivo
 * Android utiliza barra clássica de 3 botões ou navegação por gestos,
 * evitando que botões e modais fiquem ocultos ou colidindo com a interface do sistema.
 */
export function useAppSafeArea() {
  const insets = useSafeAreaInsets();

  // No Android, se insets.bottom for maior ou igual a 28dp, é navegação por botões (Back, Home, Recent)
  const isAndroid = Platform.OS === 'android';
  const isButtonNavigation = isAndroid && insets.bottom >= 28;
  const isGestureNavigation = isAndroid && insets.bottom > 0 && insets.bottom < 28;

  // Inset inferior seguro para Modals e Bottom Sheets
  const modalBottomInset = Math.max(
    insets.bottom,
    isAndroid ? (isButtonNavigation ? insets.bottom + 12 : 24) : 32
  );

  // Inset inferior seguro para telas e listas gerais fora da TabBar
  const bottomInset = Math.max(
    insets.bottom,
    isAndroid ? (isButtonNavigation ? insets.bottom + 8 : 16) : 20
  );

  // Inset inferior seguro para a Tab Bar principal
  const tabBottomInset = Math.max(
    insets.bottom,
    isAndroid ? (isButtonNavigation ? insets.bottom + 4 : 12) : 24
  );

  // Inset superior seguro para o cabeçalho / notification bar
  const topInset = Math.max(insets.top, isAndroid ? 38 : 46);

  return {
    insets,
    isAndroid,
    isButtonNavigation,
    isGestureNavigation,
    bottomInset,
    modalBottomInset,
    tabBottomInset,
    topInset,
  };
}
