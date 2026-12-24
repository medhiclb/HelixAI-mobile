import {
  MD3DarkTheme,
  DefaultTheme as PaperLightTheme,
  configureFonts,
} from 'react-native-paper';

import {Theme} from './types';
import {type Mode, resolveTokens, typography} from '../theme/tokens';

// Note: the previous `AppTheme` enum ({Light, Dark, X1}) is gone. x1 was
// dead code (UIStore.colorScheme has been typed `'light' | 'dark'` for
// some time). The builder takes a `Mode` from the tokens module directly.

/**
 * Legacy weight map. Preserved verbatim — `ChatInput/styles.ts`
 * still imports `fontStyles` directly; the export will be removed in a
 * later cleanup phase once consumers migrate to `theme.typography.*`.
 */
export const fontStyles = {
  regular: {fontFamily: 'PlusJakartaSans-Regular'},
  medium: {fontFamily: 'PlusJakartaSans-Medium'},
  bold: {fontFamily: 'PlusJakartaSans-Bold'},
  thin: {fontFamily: 'PlusJakartaSans-Thin'},
  light: {fontFamily: 'PlusJakartaSans-Light'},
  semibold: {fontFamily: 'PlusJakartaSans-SemiBold'},
  extraBold: {fontFamily: 'PlusJakartaSans-ExtraBold'},
};

const baseFontVariants = configureFonts({
  config: {...fontStyles.regular},
});

const customVariants = {
  // Add custom variants:
  bold: {
    ...baseFontVariants.bodyMedium,
    ...fontStyles.bold,
  },
  medium: {
    ...baseFontVariants.bodyMedium,
    ...fontStyles.medium,
  },
  thin: {
    ...baseFontVariants.bodyMedium,
    ...fontStyles.thin,
  },
  light: {
    ...baseFontVariants.bodyMedium,
    ...fontStyles.light,
  },
  semibold: {
    ...baseFontVariants.bodyMedium,
    ...fontStyles.semibold,
  },
} as const;

const configuredFonts = configureFonts({
  config: {
    ...baseFontVariants,
    ...customVariants,
    displayMedium: {
      ...baseFontVariants.displayMedium,
      ...fontStyles.bold,
    },
    titleSmall: {
      ...baseFontVariants.titleSmall,
      ...fontStyles.medium,
    },
  },
});

/**
 * Build a Theme for a given mode.
 *
 * `mode` selects the token binding (light vs dark).
 *
 * The output is a superset:
 *   - `colors`: every MD3 key Paper expects, sourced from the tokens
 *     module (values copied verbatim from today's createBaseColors +
 *     createSemanticColors output).
 *   - `typography`, `radius`, `stroke`: new surface — what later
 *     per-screen restyle work migrates consumers to.
 *   - `fonts`, `spacing.default`, `borders`, `insets`, `icons`: legacy
 *     surface preserved verbatim — pinned to today's values so the ~18
 *     MD3-typescale consumers + 4 spacing.default consumers continue to
 *     render unchanged.
 *   - Non-color/non-font Paper internals (`isV3`, `dark`, `roundness`,
 *     `animation`): inherited via `...baseTheme` spread.
 *
 * The two surfaces do NOT cross-feed: the legacy `fonts` block is
 * constructed from `configureFonts(...)` exactly as today, NOT derived
 * from `theme.typography.*`.
 */
export const buildTheme = ({mode}: {mode: Mode}): Theme => {
  const baseTheme = mode === 'dark' ? MD3DarkTheme : PaperLightTheme;
  const tokens = resolveTokens(mode);

  return {
    ...baseTheme,
    colors: {
      // Keep any Paper-internal keys (e.g. elevation tints) the tokens
      // module doesn't explicitly enumerate.
      ...baseTheme.colors,
      // Token-resolved color surface — same values as today's
      // createBaseColors + createSemanticColors output.
      ...tokens.colors,
    },
    borders: {
      inputBorderRadius: 16,
      messageBorderRadius: 15,
      default: 12,
    },
    // Legacy fonts surface — preserved VERBATIM.
    // Components that read `theme.fonts.bodyMedium`, `theme.fonts.titleSmall`,
    // `theme.fonts.titleMediumLight`, etc., see the exact same shape and
    // values as before this slice.
    fonts: {
      ...baseTheme.fonts,
      ...configuredFonts,
      titleMediumLight: {
        ...fontStyles.regular,
        fontSize: 16,
        lineHeight: 22,
      },
      dateDividerTextStyle: {
        ...fontStyles.extraBold,
        color: tokens.colors.onSurface,
        fontSize: 12,
        lineHeight: 16,
        opacity: 0.4,
      },
      emptyChatPlaceholderTextStyle: {
        color: tokens.colors.onSurface,
        fontSize: 16,
        lineHeight: 24,
        ...fontStyles.medium,
      },
      inputTextStyle: {
        fontSize: 16,
        lineHeight: 24,
        ...fontStyles.medium,
      },
      receivedMessageBodyTextStyle: {
        color: tokens.colors.onPrimary,
        fontSize: 16,
        lineHeight: 24,
        ...fontStyles.medium,
      },
      receivedMessageCaptionTextStyle: {
        color: tokens.colors.onSurfaceVariant,
        fontSize: 12,
        lineHeight: 16,
        ...fontStyles.medium,
      },
      receivedMessageLinkDescriptionTextStyle: {
        color: tokens.colors.onPrimary,
        fontSize: 14,
        lineHeight: 20,
        ...fontStyles.regular,
      },
      receivedMessageLinkTitleTextStyle: {
        color: tokens.colors.onPrimary,
        fontSize: 16,
        lineHeight: 22,
        ...fontStyles.extraBold,
      },
      sentMessageBodyTextStyle: {
        color: tokens.colors.onSurface,
        fontSize: 16,
        lineHeight: 24,
        ...fontStyles.medium,
      },
      sentMessageCaptionTextStyle: {
        color: tokens.colors.onSurfaceVariant,
        fontSize: 12,
        lineHeight: 16,
        ...fontStyles.medium,
      },
      sentMessageLinkDescriptionTextStyle: {
        color: tokens.colors.onSurface,
        fontSize: 14,
        lineHeight: 20,
        ...fontStyles.regular,
      },
      sentMessageLinkTitleTextStyle: {
        color: tokens.colors.onSurface,
        fontSize: 16,
        lineHeight: 22,
        ...fontStyles.extraBold,
      },
      userAvatarTextStyle: {
        color: tokens.colors.onSurface,
        fontSize: 12,
        lineHeight: 16,
        ...fontStyles.extraBold,
      },
      userNameTextStyle: {
        fontSize: 12,
        lineHeight: 16,
        ...fontStyles.extraBold,
      },
    },
    insets: {
      messageInsetsHorizontal: 20,
      messageInsetsVertical: 10,
    },
    // Spacing is the token scale + the legacy `default` key.
    // `default === spacing.m === 16` matches today's `theme.spacing.default`.
    spacing: {
      ...tokens.spacing,
      default: 16,
    },
    radius: tokens.radius,
    stroke: tokens.stroke,
    typography: typography,
    icons: {},
  };
};

// En-locale snapshot exports — used by jest fixtures and any non-React
// caller that doesn't have access to `useTheme()`. Locale-swapped values
// are only observable via the hook.
export const lightTheme = buildTheme({mode: 'light'});
export const darkTheme = buildTheme({mode: 'dark'});
