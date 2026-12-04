import { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-cartesian-dist-min';
import { Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { BandData, BandGapAnalysis, DosData } from '@/core/types';
import { computeAutoEnergyWindow, computeFullEnergyWindow } from '@/core/plotRange';
import { getPlotThemeTokens } from '@/lib/designTokens';

interface BandDosPlotsProps {
  bandData?: BandData;
  dosData?: DosData;
  bandGap?: BandGapAnalysis | null;
}

type PlotMode = 'combined' | 'bands' | 'dos';
type WindowPreset = 'auto' | 'tight' | 'full' | 'custom';

export default function BandDosPlots({ bandData, dosData, bandGap }: BandDosPlotsProps) {
  const hasBoth = Boolean(bandData && dosData);
  const [mode, setMode] = useState<PlotMode>(hasBoth ? 'combined' : bandData ? 'bands' : 'dos');
  const autoWindow = useMemo(
    () => computeAutoEnergyWindow(bandData, dosData, bandGap),
    [bandData, dosData, bandGap]
  );
  const fullWindow = useMemo(
    () => computeFullEnergyWindow(bandData, dosData),
    [bandData, dosData]
  );
  const [energyWindow, setEnergyWindow] = useState<[number, number]>(autoWindow);
  const [activePreset, setActivePreset] = useState<WindowPreset>('auto');
  const plotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEnergyWindow(autoWindow);
    setActivePreset('auto');
  }, [autoWindow]);

  useEffect(() => {
    if (bandData && dosData) {
      setMode((prev) => prev);
    } else if (bandData) {
      setMode('bands');
    } else if (dosData) {
      setMode('dos');
    }
  }, [bandData, dosData]);

  const zoomWindow = (factor: number) => {
    setEnergyWindow(([lo, hi]) => {
      const mid = (lo + hi) / 2;
      const half = Math.max(0.5, Math.min(40, ((hi - lo) / 2) * factor));
      return [Number((mid - half).toFixed(2)), Number((mid + half).toFixed(2))];
    });
    setActivePreset('custom');
  };

  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;

    const theme = getPlotThemeTokens();
    const traces: Plotly.Data[] = [];
    const shapes: Partial<Plotly.Shape>[] = [];
    const [yMin, yMax] = energyWindow;

    const addBandTraces = (xaxis = 'x', yaxis = 'y') => {
      if (!bandData) return;
      const ef = bandData.fermiEnergy;
      const hasSpinDown = Boolean(bandData.bandsDown && bandData.bandsDown.length > 0);

      bandData.bands.forEach((band, idx) => {
        const shifted = band.map((e) => e - ef);
        const maxE = Math.max(...shifted);
        const minE = Math.min(...shifted);
        const crossesFermi = minE < -1e-3 && maxE > 1e-3;
        const isValence = maxE <= 1e-3;

        traces.push({
          type: 'scatter',
          mode: 'lines',
          x: bandData.kpoints,
          y: shifted,
          xaxis,
          yaxis,
          name: hasSpinDown ? 'Spin ↑' : undefined,
          showlegend: hasSpinDown && idx === 0,
          hovertemplate: `${hasSpinDown ? 'Spin ↑ ' : ''}Band ${idx + 1}<br>k = %{x:.3f}<br>E − Ef = %{y:.3f} eV<extra></extra>`,
          line: {
            color: hasSpinDown
              ? theme.bandPrimary
              : crossesFermi
                ? theme.accent
                : isValence
                  ? theme.bandPrimary
                  : theme.bandSecondary,
            width: hasSpinDown ? 1.65 : 1.8,
          },
        });
      });

      if (hasSpinDown && bandData.bandsDown) {
        bandData.bandsDown.forEach((band, idx) => {
          const shifted = band.map((e) => e - ef);
          traces.push({
            type: 'scatter',
            mode: 'lines',
            x: bandData.kpoints,
            y: shifted,
            xaxis,
            yaxis,
            name: 'Spin ↓',
            showlegend: idx === 0,
            hovertemplate: `Spin ↓ Band ${idx + 1}<br>k = %{x:.3f}<br>E − Ef = %{y:.3f} eV<extra></extra>`,
            line: {
              color: theme.bandSecondary,
              width: 1.45,
              dash: 'dash',
            },
          });
        });
      }

      if (
        bandGap &&
        !bandGap.isMetal &&
        bandGap.vbm !== undefined &&
        bandGap.cbm !== undefined &&
        bandGap.vbmK !== undefined &&
        bandGap.cbmK !== undefined
      ) {
        traces.push({
          type: 'scatter',
          mode: 'markers',
          x: [bandGap.vbmK, bandGap.cbmK],
          y: [bandGap.vbm - ef, bandGap.cbm - ef],
          xaxis,
          yaxis,
          name: 'VBM / CBM',
          marker: {
            size: 7.5,
            color: [theme.accent, theme.bandPrimary],
            line: { color: theme.surface, width: 1.5 },
          },
          text: ['VBM', 'CBM'],
          hovertemplate: '%{text}<br>E − Ef = %{y:.3f} eV<extra></extra>',
        });
      }

      for (const tick of bandData.ticks) {
        shapes.push({
          type: 'line',
          xref: xaxis === 'x' ? 'x' : 'x2',
          yref: 'paper',
          x0: tick.position,
          x1: tick.position,
          y0: 0,
          y1: 1,
          line: { color: theme.hairline, width: 1 },
        });
      }
    };

    const addDosTraces = (horizontalEnergy: boolean, xaxis = 'x', yaxis = 'y') => {
      if (!dosData) return;
      const ef = dosData.fermiEnergy;
      const eRel = dosData.energy.map((e) => e - ef);

      if (dosData.spinPolarized && dosData.dosUp && dosData.dosDown) {
        const negDown = dosData.dosDown.map((v) => -Math.abs(v));
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'Spin ↑',
          x: horizontalEnergy ? eRel : dosData.dosUp,
          y: horizontalEnergy ? dosData.dosUp : eRel,
          xaxis,
          yaxis,
          fill: horizontalEnergy ? 'tozeroy' : 'tozerox',
          fillcolor: theme.dosFill,
          line: { color: theme.dosPrimary, width: 1.7 },
        });
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'Spin ↓',
          x: horizontalEnergy ? eRel : negDown,
          y: horizontalEnergy ? negDown : eRel,
          xaxis,
          yaxis,
          fill: horizontalEnergy ? 'tozeroy' : 'tozerox',
          fillcolor: theme.spinDownFill,
          line: { color: theme.bandSecondary, width: 1.6, dash: 'dash' },
        });
      } else if (dosData.dosTotal) {
        traces.push({
          type: 'scatter',
          mode: 'lines',
          name: 'DOS',
          x: horizontalEnergy ? eRel : dosData.dosTotal,
          y: horizontalEnergy ? dosData.dosTotal : eRel,
          xaxis,
          yaxis,
          fill: horizontalEnergy ? 'tozeroy' : 'tozerox',
          fillcolor: theme.dosFill,
          line: { color: theme.dosPrimary, width: 1.75 },
        });
      }
    };

    const baseFont = { family: theme.headingFamily, color: theme.inkPrimary, size: 12 };
    const axisLine = theme.axis;
    const gridColor = theme.grid;
    let layout: Partial<Plotly.Layout>;

    if (mode === 'combined' && bandData && dosData) {
      addBandTraces('x', 'y');
      addDosTraces(false, 'x2', 'y');
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: 0,
        y1: 0,
        line: { color: theme.fermiLine, width: 1.35, dash: 'dash' },
      });

      layout = {
        paper_bgcolor: theme.surface,
        plot_bgcolor: theme.surface,
        font: baseFont,
        margin: { l: 54, r: 16, t: 26, b: 42 },
        showlegend: true,
        legend: { orientation: 'h', y: 1.11, x: 0.62, font: { size: 11 } },
        xaxis: {
          domain: [0, 0.72],
          tickvals: bandData.ticks.map((t) => t.position),
          ticktext: bandData.ticks.map((t) => t.label),
          range: [bandData.kpoints[0], bandData.kpoints[bandData.kpoints.length - 1]],
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zeroline: false,
        },
        xaxis2: {
          domain: [0.76, 1],
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zerolinecolor: axisLine,
          title: { text: 'DOS', standoff: 8 },
        },
        yaxis: {
          range: [yMin, yMax],
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zeroline: false,
          title: { text: 'E − Ef (eV)', standoff: 6 },
        },
        shapes,
      };
    } else if (mode === 'bands' && bandData) {
      addBandTraces('x', 'y');
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: 0,
        y1: 0,
        line: { color: theme.fermiLine, width: 1.35, dash: 'dash' },
      });

      layout = {
        paper_bgcolor: theme.surface,
        plot_bgcolor: theme.surface,
        font: baseFont,
        margin: { l: 54, r: 18, t: 26, b: 42 },
        showlegend: Boolean((bandGap && !bandGap.isMetal) || bandData.bandsDown?.length),
        legend: { orientation: 'h', y: 1.11, x: 0.02, font: { size: 11 } },
        xaxis: {
          tickvals: bandData.ticks.map((t) => t.position),
          ticktext: bandData.ticks.map((t) => t.label),
          range: [bandData.kpoints[0], bandData.kpoints[bandData.kpoints.length - 1]],
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zeroline: false,
        },
        yaxis: {
          range: [yMin, yMax],
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zeroline: false,
          title: { text: 'E − Ef (eV)', standoff: 6 },
        },
        shapes,
      };
    } else if (dosData) {
      addDosTraces(true, 'x', 'y');
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: 0,
        x1: 0,
        y0: 0,
        y1: 1,
        line: { color: theme.fermiLine, width: 1.35, dash: 'dash' },
      });

      layout = {
        paper_bgcolor: theme.surface,
        plot_bgcolor: theme.surface,
        font: baseFont,
        margin: { l: 54, r: 18, t: 26, b: 42 },
        showlegend: true,
        legend: { orientation: 'h', y: 1.11, x: 0.02, font: { size: 11 } },
        xaxis: {
          range: [yMin, yMax],
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zeroline: false,
          title: { text: 'E − Ef (eV)', standoff: 8 },
        },
        yaxis: {
          gridcolor: gridColor,
          linecolor: axisLine,
          mirror: true,
          zerolinecolor: axisLine,
          title: { text: 'DOS (states/eV)', standoff: 6 },
        },
        shapes,
      };
    } else {
      return;
    }

    Plotly.react(el, traces, layout, {
      responsive: true,
      scrollZoom: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
    });

    return () => {
      Plotly.purge(el);
    };
  }, [bandData, dosData, bandGap, mode, energyWindow]);

  const handleExport = (format: 'svg' | 'png') => {
    if (!plotRef.current) return;
    Plotly.downloadImage(plotRef.current, {
      format,
      filename: `quantum_compass_${mode}`,
      width: 1200,
      height: 680,
      scale: format === 'png' ? 2 : 1,
    });
  };

  const presets: { id: WindowPreset; label: string; window: [number, number] }[] = [
    { id: 'auto', label: 'Auto', window: autoWindow },
    { id: 'tight', label: '±4 eV', window: [-4, 4] },
    { id: 'full', label: 'Full', window: fullWindow },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Crisp Underline Mode Tabs */}
        <div role="tablist" aria-label="Plot mode" className="flex items-center gap-4">
          {hasBoth && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'combined'}
              data-active={mode === 'combined'}
              onClick={() => setMode('combined')}
              className="zurich-tab pb-1 text-[12px] font-medium"
            >
              Band + DOS
            </button>
          )}
          {bandData && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'bands'}
              data-active={mode === 'bands'}
              onClick={() => setMode('bands')}
              className="zurich-tab pb-1 text-[12px] font-medium"
            >
              Bands
            </button>
          )}
          {dosData && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'dos'}
              data-active={mode === 'dos'}
              onClick={() => setMode('dos')}
              className="zurich-tab pb-1 text-[12px] font-medium"
            >
              DOS
            </button>
          )}
        </div>

        {/* Energy Window + Zoom + Export Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              data-active={activePreset === p.id}
              onClick={() => {
                setEnergyWindow(p.window);
                setActivePreset(p.id);
              }}
              className="zurich-btn-recessed px-2.5 py-1 font-mono text-[11px] tabular-nums font-medium"
              title={`${p.window[0]}..${p.window[1]} eV`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => zoomWindow(0.75)}
            className="zurich-btn-recessed h-7 w-7 inline-flex items-center justify-center"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => zoomWindow(1.35)}
            className="zurich-btn-recessed h-7 w-7 inline-flex items-center justify-center"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          {activePreset === 'custom' && (
            <button
              type="button"
              onClick={() => {
                setEnergyWindow(autoWindow);
                setActivePreset('auto');
              }}
              className="zurich-btn-recessed h-7 w-7 inline-flex items-center justify-center"
              title="Reset to Auto"
              aria-label="Reset to Auto"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExport('svg')}
            className="zurich-btn-secondary ml-1 h-7 px-2.5 text-[11px] font-medium inline-flex items-center gap-1"
          >
            <Download className="h-3 w-3 text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
            SVG
          </button>
          <button
            type="button"
            onClick={() => handleExport('png')}
            className="zurich-btn-secondary h-7 px-2.5 text-[11px] font-medium inline-flex items-center gap-1"
          >
            <Download className="h-3 w-3 text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
            PNG
          </button>
        </div>
      </div>

      <div
        ref={plotRef}
        className="w-full h-[400px] rounded-[var(--radius-surface)] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden"
      />
    </div>
  );
}
