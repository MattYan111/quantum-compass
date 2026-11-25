import { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-cartesian-dist-min';
import { Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { BandData, BandGapAnalysis, DosData } from '@/core/types';
import { computeAutoEnergyWindow, computeFullEnergyWindow } from '@/core/plotRange';
import { cn } from '@/lib/utils';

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
            color: hasSpinDown ? '#0071e3' : crossesFermi ? '#d97706' : isValence ? '#0071e3' : '#1d1d1f',
            width: hasSpinDown ? 1.7 : 1.9,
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
              color: '#ff9500',
              width: 1.5,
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
          marker: { size: 7.5, color: ['#0071e3', '#1d1d1f'], line: { color: '#ffffff', width: 1.5 } },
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
          line: { color: 'rgba(0,0,0,0.1)', width: 1, dash: 'dot' },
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
          fillcolor: 'rgba(0, 113, 227, 0.14)',
          line: { color: '#0071e3', width: 1.7 },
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
          fillcolor: 'rgba(255, 149, 0, 0.16)',
          line: { color: '#ff9500', width: 1.7 },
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
          fillcolor: 'rgba(0, 113, 227, 0.12)',
          line: { color: '#0071e3', width: 1.8 },
        });
      }
    };

    const baseFont = { family: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif', color: '#1d1d1f', size: 12 };
    const axisLine = '#d2d2d7';
    const gridColor = '#f0f0f5';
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
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });

      layout = {
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        font: baseFont,
        margin: { l: 54, r: 16, t: 22, b: 42 },
        showlegend: true,
        legend: { orientation: 'h', y: 1.1, x: 0.66, font: { size: 11 } },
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
          zerolinecolor: '#94a3b8',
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
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });

      layout = {
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        font: baseFont,
        margin: { l: 54, r: 18, t: 22, b: 42 },
        showlegend: Boolean(bandGap && !bandGap.isMetal),
        legend: { orientation: 'h', y: 1.1, x: 0.02, font: { size: 11 } },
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
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });

      layout = {
        paper_bgcolor: '#ffffff',
        plot_bgcolor: '#ffffff',
        font: baseFont,
        margin: { l: 54, r: 18, t: 22, b: 42 },
        showlegend: true,
        legend: { orientation: 'h', y: 1.1, x: 0.02, font: { size: 11 } },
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
          zerolinecolor: '#94a3b8',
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="apple-segment">
          {hasBoth && (
            <button
              type="button"
              data-active={mode === 'combined'}
              onClick={() => setMode('combined')}
              className="apple-segment-btn text-[11px] px-2.5"
            >
              Band + DOS
            </button>
          )}
          {bandData && (
            <button
              type="button"
              data-active={mode === 'bands'}
              onClick={() => setMode('bands')}
              className="apple-segment-btn text-[11px] px-2.5"
            >
              Bands
            </button>
          )}
          {dosData && (
            <button
              type="button"
              data-active={mode === 'dos'}
              onClick={() => setMode('dos')}
              className="apple-segment-btn text-[11px] px-2.5"
            >
              DOS
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setEnergyWindow(p.window);
                setActivePreset(p.id);
              }}
              className={cn(
                'px-2.5 py-1 rounded-full font-mono text-[11px] transition-colors',
                activePreset === p.id
                  ? 'bg-[#1d1d1f] text-white font-medium'
                  : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]'
              )}
              title={`${p.window[0]}..${p.window[1]} eV`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => zoomWindow(0.75)}
            className="h-6 w-6 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#6e6e73] hover:text-[#1d1d1f] inline-flex items-center justify-center transition-colors"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomWindow(1.35)}
            className="h-6 w-6 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#6e6e73] hover:text-[#1d1d1f] inline-flex items-center justify-center transition-colors"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          {activePreset === 'custom' && (
            <button
              type="button"
              onClick={() => {
                setEnergyWindow(autoWindow);
                setActivePreset('auto');
              }}
              className="h-6 w-6 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#6e6e73] hover:text-[#1d1d1f] inline-flex items-center justify-center transition-colors"
              title="Reset to Auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExport('svg')}
            className="ml-1 h-6 px-2.5 rounded-full border border-[#d2d2d7] bg-white hover:bg-[#f5f5f7] text-[11px] font-medium text-[#1d1d1f] inline-flex items-center gap-1 transition-colors"
          >
            <Download className="h-3 w-3 text-[#6e6e73]" />
            SVG
          </button>
          <button
            type="button"
            onClick={() => handleExport('png')}
            className="h-6 px-2.5 rounded-full border border-[#d2d2d7] bg-white hover:bg-[#f5f5f7] text-[11px] font-medium text-[#1d1d1f] inline-flex items-center gap-1 transition-colors"
          >
            <Download className="h-3 w-3 text-[#6e6e73]" />
            PNG
          </button>
        </div>
      </div>

      <div ref={plotRef} className="w-full h-[380px] rounded-2xl border border-black/[0.06] bg-white overflow-hidden" />
    </div>
  );
}
