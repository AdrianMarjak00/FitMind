/**
 * Farby témy pre kód v TypeScripte (grafy ECharts, status bar v natívnej appke).
 *
 * Hodnoty sa čítajú z CSS premenných --fm-*, ktoré vznikajú zo src/styles/_theme.scss,
 * takže zmena farby v _theme.scss sa prejaví aj v grafoch. Záložné hodnoty platia,
 * kým sa štýly nenačítajú (alebo mimo prehliadača, napr. v testoch).
 */
function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function themeColors() {
  return {
    bg: cssVar('--fm-bg', '#0b0d0c'),
    surface: cssVar('--fm-surface', '#141615'),
    surface2: cssVar('--fm-surface-2', '#1a1d1b'),
    line: cssVar('--fm-border', 'rgba(238, 242, 238, 0.08)'),
    text: cssVar('--fm-text', '#eef2ee'),
    textSoft: cssVar('--fm-text-soft', '#b4b8b4'),
    muted: cssVar('--fm-muted', '#868986'),
    faint: cssVar('--fm-faint', '#5f635f'),
    primary: cssVar('--fm-primary', '#3ddc84'),
    primaryStrong: cssVar('--fm-primary-strong', '#2fbf6d'),
    font: cssVar('--fm-font', 'Manrope, system-ui, sans-serif'),
    // kategórie v grafoch – vždy v tomto poradí
    series: [
      cssVar('--fm-chart-1', '#27b065'),
      cssVar('--fm-chart-2', '#338ced'),
      cssVar('--fm-chart-3', '#d28e05'),
      cssVar('--fm-chart-4', '#e24d8b'),
      cssVar('--fm-chart-5', '#9887ef')
    ]
  };
}
