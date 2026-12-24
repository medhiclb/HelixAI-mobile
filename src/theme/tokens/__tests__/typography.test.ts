/** Les tailles et les polices de Helix. */
import {FONT_FAMILIES, resolveTokens, typography} from '../index';
import {darkColors, lightColors} from '../colors';

describe('typography tokens', () => {
  it('donne à chaque style une hauteur de ligne en pixels', () => {
    for (const style of Object.values(typography)) {
      expect(Number.isFinite(style.lineHeight)).toBe(true);
      expect(style.lineHeight).toBeGreaterThanOrEqual(style.fontSize);
    }
  });

  it("n'emploie que les polices livrées avec l'application", () => {
    const livrees = Object.values(FONT_FAMILIES) as string[];
    for (const style of Object.values(typography)) {
      expect(livrees).toContain(style.fontFamily);
    }
    expect(typography.codeM.fontFamily).toBe(
      FONT_FAMILIES.JETBRAINS_MONO_REGULAR,
    );
  });

  describe('mode resolution', () => {
    it('resolveTokens("light") returns lightColors bound', () => {
      const t = resolveTokens('light');
      expect(t.colors.background).toBe(lightColors.background);
    });

    it('resolveTokens("dark") returns darkColors bound', () => {
      const t = resolveTokens('dark');
      expect(t.colors.background).toBe(darkColors.background);
    });

    it('typography binding is shared across modes (locale swap is in builder)', () => {
      const l = resolveTokens('light');
      const d = resolveTokens('dark');
      expect(l.typography).toBe(d.typography);
    });
  });
});
