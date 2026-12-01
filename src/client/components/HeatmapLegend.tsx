import { formatHeatmapTotalLabel, MICROCOPY } from '../../brand/copy';

export interface HeatmapLegendProps {
  readonly totalCatches: number;
}

const LEGEND_CSS = `
  .dd-legend { margin: 0; display: flex; flex-direction: column; align-items: center; gap: var(--dd-space-1);
    font-size: var(--dd-text-caption); line-height: var(--dd-lh-caption); font-weight: 800; color: var(--dd-text-muted); }
  .dd-legend-ramp { display: flex; align-items: center; gap: var(--dd-space-1); }
  .dd-legend-swatch { width: 16px; height: 12px; border-radius: 3px; border: 1.5px solid var(--dd-outline); }
`;

const BINS = [1, 2, 3, 4, 5] as const;

/** "Eaten here" legend under the board (M5 · R21, BG §16.1): Fewer ▢▢▢▢▢ More + today's total. */
export function HeatmapLegend({ totalCatches }: HeatmapLegendProps) {
  return (
    <div className="dd-legend">
      <style>{LEGEND_CSS}</style>
      {totalCatches > 0 ? (
        <>
          <span className="dd-legend-ramp" aria-hidden="true">
            {MICROCOPY.heatmapLegendFewer}
            {BINS.map((b) => (
              <span key={b} className="dd-legend-swatch" style={{ backgroundColor: `var(--dd-heat-${b})` }} />
            ))}
            {MICROCOPY.heatmapLegendMore}
          </span>
          <span>{formatHeatmapTotalLabel(totalCatches)}</span>
        </>
      ) : (
        <span>{MICROCOPY.heatmapEmpty}</span>
      )}
    </div>
  );
}
