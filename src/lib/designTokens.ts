import tokens from '../../design-tokens.json';

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function getPlotThemeTokens() {
  return {
    surface: readCssVar('--color-surface', tokens.color.surface),
    inkPrimary: readCssVar('--color-ink-primary', tokens.color.inkPrimary),
    inkSecondary: readCssVar('--color-ink-secondary', tokens.color.inkSecondary),
    inkMuted: readCssVar('--color-ink-muted', tokens.color.inkMuted),
    hairline: readCssVar('--color-hairline', tokens.color.hairline),
    accent: readCssVar('--color-accent', tokens.color.accent),
    bandPrimary: readCssVar('--color-plot-band-primary', tokens.color.plot.bandPrimary),
    bandSecondary: readCssVar('--color-plot-band-secondary', tokens.color.plot.bandSecondary),
    dosPrimary: readCssVar('--color-plot-dos-primary', tokens.color.plot.dosPrimary),
    dosFill: readCssVar('--color-plot-dos-fill', tokens.color.plot.dosFill),
    spinDownFill: readCssVar('--color-plot-spin-down-fill', tokens.color.plot.spinDownFill),
    fermiLine: readCssVar('--color-plot-fermi', tokens.color.plot.fermiLine),
    grid: readCssVar('--color-plot-grid', tokens.color.plot.grid),
    axis: readCssVar('--color-plot-axis', tokens.color.plot.axis),
    headingFamily: readCssVar('--font-heading', tokens.typography.headingFamily),
  };
}

export function getCrystalThemeTokens() {
  return {
    cellWireframe: readCssVar('--color-accent', tokens.color.accent),
    bondColor: readCssVar('--color-ink-muted', tokens.color.inkMuted),
  };
}
