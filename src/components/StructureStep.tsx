import { lazy, Suspense, useCallback, useState } from 'react';
import { Upload, AlertTriangle, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { CrystalStructure } from '@/core/types';
import { PRESET_LIST } from '@/core/presets';
import { scienceEngine } from '@/services/engine';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const CrystalViewer = lazy(() => import('./CrystalViewer'));

interface StructureStepProps {
  structure: CrystalStructure;
  cifWarnings: string[];
  onStructureSelect: (structure: CrystalStructure, warnings?: string[]) => void;
}

export function StructureStep({
  structure,
  cifWarnings,
  onStructureSelect,
}: StructureStepProps) {
  const [tab, setTab] = useState<'preset' | 'cif'>(structure.source === 'cif' ? 'cif' : 'preset');
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const handleCifFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.cif')) {
        toast.error('Please upload a .cif file');
        return;
      }
      setParsing(true);
      try {
        const result = await scienceEngine.parseCif(await file.text());
        if (result.error || !result.structure) {
          toast.error(result.error || 'Failed to parse CIF');
          return;
        }
        onStructureSelect(result.structure, result.warnings);
        toast.success(`Loaded ${result.structure.formula} (${result.structure.sites.length} atoms)`);
      } finally {
        setParsing(false);
      }
    },
    [onStructureSelect]
  );

  return (
    <section className="apple-card p-6 space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <span className="text-[11px] font-medium text-[#86868b] tracking-[0.04em] uppercase">Step 1</span>
          <h2 className="text-[20px] font-semibold tracking-[-0.022em] text-[#1d1d1f] leading-tight mt-0.5">
            Structure
          </h2>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-[#6e6e73] tabular-nums">
          <span className="font-semibold text-[#1d1d1f]">{structure.formula}</span>
          <span>·</span>
          <span>ibrav {structure.ibrav}</span>
          <span>·</span>
          <span>
            {structure.sites.length} atom{structure.sites.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* macOS Segmented Switch */}
      <div className="apple-segment w-full grid grid-cols-2">
        <button
          type="button"
          data-active={tab === 'preset'}
          onClick={() => setTab('preset')}
          className="apple-segment-btn w-full py-1.5"
        >
          Presets
        </button>
        <button
          type="button"
          data-active={tab === 'cif'}
          onClick={() => setTab('cif')}
          className="apple-segment-btn w-full py-1.5"
        >
          Import CIF
        </button>
      </div>

      {tab === 'preset' ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-0.5">
          {PRESET_LIST.map((preset) => {
            const selected = structure.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onStructureSelect(preset, [])}
                className={cn(
                  'px-3 py-2.5 rounded-xl text-left transition-all duration-150 border',
                  selected
                    ? 'border-[#0071e3] bg-[#0071e3]/[0.05] ring-1 ring-[#0071e3]/20'
                    : 'border-black/[0.06] bg-[#f5f5f7]/70 hover:bg-[#f5f5f7] hover:border-black/[0.12]'
                )}
              >
                <div className="text-[14px] font-semibold tracking-[-0.015em] text-[#1d1d1f] leading-tight">
                  {preset.formula}
                </div>
                <div className="text-[11px] text-[#6e6e73] truncate mt-0.5">{preset.name}</div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          <label
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleCifFile(f);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            className={cn(
              'block cursor-pointer border border-dashed rounded-2xl p-7 text-center transition-colors',
              dragOver
                ? 'border-[#0071e3] bg-[#0071e3]/[0.04]'
                : 'border-black/[0.15] bg-[#f5f5f7]/60 hover:bg-[#f5f5f7]'
            )}
          >
            <input
              type="file"
              accept=".cif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCifFile(f);
              }}
            />
            {parsing ? (
              <Loader2 className="h-5 w-5 mx-auto text-[#0071e3] animate-spin mb-2" />
            ) : (
              <Upload className="h-5 w-5 mx-auto text-[#6e6e73] mb-2" />
            )}
            <p className="text-[13px] font-medium text-[#1d1d1f]">
              {parsing ? 'Parsing CIF...' : 'Drop a .cif file here or click to browse'}
            </p>
          </label>

          {cifWarnings.length > 0 && (
            <div className="rounded-xl bg-[#fff8ed] border border-[#f5d0a9] px-3.5 py-2.5 text-[12px] text-[#8a4100] flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{cifWarnings[0]}</span>
            </div>
          )}
        </div>
      )}

      <Suspense
        fallback={
          <div className="h-64 rounded-2xl bg-[#f5f5f7] flex items-center justify-center text-[12px] text-[#86868b] gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#6e6e73]" />
            Loading 3D structure
          </div>
        }
      >
        <CrystalViewer structure={structure} />
      </Suspense>

      {/* Collapsible Structure Details */}
      <div className="border-t border-black/[0.06] pt-3">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="w-full flex items-center justify-between text-[12px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] transition-colors"
        >
          <span>Structure Details · {structure.spaceGroup}</span>
          {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {showDetails && (
          <div className="mt-3 rounded-xl bg-[#f5f5f7] p-3.5 space-y-2 text-[12px] font-mono tabular-nums">
            <div className="flex flex-wrap justify-between gap-2 text-[#1d1d1f]">
              <span>
                a={structure.latticeParams.a.toFixed(3)} b={structure.latticeParams.b.toFixed(3)} c=
                {structure.latticeParams.c.toFixed(3)} Å
              </span>
              <span className="text-[#6e6e73]">
                α={structure.latticeParams.alpha.toFixed(0)}° β={structure.latticeParams.beta.toFixed(0)}° γ=
                {structure.latticeParams.gamma.toFixed(0)}°
              </span>
            </div>
            <div className="max-h-28 overflow-y-auto border-t border-black/[0.06] pt-2 space-y-0.5 text-[11px]">
              {structure.sites.slice(0, 12).map((s, idx) => (
                <div key={idx} className="text-[#1d1d1f]">
                  <span className="text-[#0071e3] font-semibold inline-block w-6">{s.element}</span>
                  {s.x.toFixed(4)} &nbsp; {s.y.toFixed(4)} &nbsp; {s.z.toFixed(4)}
                </div>
              ))}
              {structure.sites.length > 12 && (
                <div className="text-[#86868b]">+ {structure.sites.length - 12} more sites</div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
