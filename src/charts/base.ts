import { COLORS, type Mode } from '../theme';

export const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

/** Shared tooltip, axis and label styling so every chart reads as one system. */
export function chartTheme(mode: Mode) {
  const c = COLORS[mode];
  return {
    c,
    tooltip: {
      // Kept inside the chart, so on a phone it never runs off the screen.
      confine: true,
      backgroundColor: c.card,
      borderColor: c.grid,
      borderWidth: 1,
      padding: [8, 10],
      textStyle: { color: c.ink, fontFamily: FONT, fontSize: 12 },
      extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.14); border-radius: 10px;',
    },
    axisPointer: { type: 'shadow' as const, shadowStyle: { color: mode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(37,99,235,0.06)' } },
    axis: {
      axisLine: { lineStyle: { color: c.axis } },
      axisTick: { show: false },
      axisLabel: { color: c.muted, fontFamily: FONT, fontSize: 11 },
      splitLine: { lineStyle: { color: c.grid } },
    },
    label: { color: c.ink2, fontFamily: FONT, fontSize: 11 },
    legend: { textStyle: { color: c.ink2, fontFamily: FONT, fontSize: 12 }, itemWidth: 10, itemHeight: 10, icon: 'roundRect' },
  };
}

/** One tooltip row: colour swatch, name, right-aligned value. */
export const tipRow = (color: string, name: string, value: string) =>
  `<div style="display:flex;gap:14px;justify-content:space-between;align-items:center;min-width:150px">` +
  `<span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};margin-right:7px"></span>${name}</span>` +
  `<b style="font-variant-numeric:tabular-nums;font-weight:600">${value}</b></div>`;

export const tipTitle = (t: string) => `<div style="font-weight:600;margin-bottom:5px">${escapeHtml(t)}</div>`;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}
