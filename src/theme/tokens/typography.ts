/**
 * Typographie de Helix : Plus Jakarta Sans, la police de l'application de
 * bureau, et JetBrains Mono pour le code.
 *
 * Les fichiers de `src/assets/fonts` sont des graisses fixes tirées de la
 * police variable (latin et latin étendu, licence OFL jointe). Pour le
 * cyrillique, l'arabe, le chinois, le japonais et le hindi, le système prend
 * le relais avec les siennes : les embarquer pèserait plusieurs mégaoctets.
 *
 * Chaque nom ci-dessous est à la fois le nom PostScript (iOS) et le nom du
 * fichier sans `.ttf` (Android) ; `scripts/verify-fonts.js` le contrôle.
 */
import {TokenTypography} from './types';

export const FONT_FAMILIES = {
  REGULAR: 'PlusJakartaSans-Regular',
  MEDIUM: 'PlusJakartaSans-Medium',
  SEMIBOLD: 'PlusJakartaSans-SemiBold',
  JETBRAINS_MONO_REGULAR: 'JetBrainsMono-Regular',
  JETBRAINS_MONO_MEDIUM: 'JetBrainsMono-Medium',
} as const;

/** Hauteurs de ligne en pixels, jamais en multiplicateur. */
export const typography: TokenTypography = {
  // Body
  bodyM: {
    fontFamily: FONT_FAMILIES.REGULAR,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
  },
  bodyS: {
    fontFamily: FONT_FAMILIES.REGULAR,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },

  // UI
  uiM: {
    fontFamily: FONT_FAMILIES.MEDIUM,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  uiS: {
    fontFamily: FONT_FAMILIES.MEDIUM,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },

  // Title
  titleL: {
    fontFamily: FONT_FAMILIES.MEDIUM,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '500',
  },
  titleM: {
    fontFamily: FONT_FAMILIES.MEDIUM,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '500',
  },
  titleS: {
    fontFamily: FONT_FAMILIES.MEDIUM,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },

  // Caption
  captionM: {
    fontFamily: FONT_FAMILIES.REGULAR,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
  captionS: {
    fontFamily: FONT_FAMILIES.REGULAR,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '400',
  },

  headlineH1: {
    fontFamily: FONT_FAMILIES.SEMIBOLD,
    fontSize: 30,
    lineHeight: 40,
    fontWeight: '600',
  },

  styledXs: {
    fontFamily: FONT_FAMILIES.REGULAR,
    fontSize: 14,
    lineHeight: 14,
    fontWeight: '400',
    fontStyle: 'italic',
  },

  // Code
  codeM: {
    fontFamily: FONT_FAMILIES.JETBRAINS_MONO_REGULAR,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  codeS: {
    fontFamily: FONT_FAMILIES.JETBRAINS_MONO_REGULAR,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
};
