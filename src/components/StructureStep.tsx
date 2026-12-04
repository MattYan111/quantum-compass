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
    <section className="specimen-plate p-6 space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] leading-tight">
          Structure
        </h2>
        <div className="flex items-center gap-3 text-[12px] text-[var(--color-ink-secondary)] tabular-nums">
          <span className="font-semibold text-[var(--color-ink-primary)]">{structure.formula}</span>
          <span>ibrav {structure.ibrav}</span>
          <span>
            {structure.sites.length} atom{structure.sites.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Crisp Underline Mode Switch */}
      <div
        role="tablist"
        aria-label="Structure source"
        className="flex items-center gap-6 border-b border-[var(--color-hairline)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'preset'}
          data-active={tab === 'preset'}
          onClick={() => setTab('preset')}
          className="zurich-tab pb-2.5 text-[13px] font-medium"
        >
          Presets
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'cif'}
          data-active={tab === 'cif'}
          onClick={() => setTab('cif')}
          className="zurich-tab pb-2.5 text-[13px] font-medium"
        >
          Import CIF
        </button>
      </div>

      {tab === 'preset' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-0.5">
          {PRESET_LIST.map((preset) => {
            const selected = structure.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onStructureSelect(preset, [])}
                className={cn(
                  'px-2.5 py-2 rounded-[var(--radius-control)] text-left transition-colors duration-150 border',
                  selected
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
                    : 'border-transparent bg-[var(--color-surface-recessed)] hover:bg-[var(--color-surface-hover)]'
                )}
              >
                <div
                  className={cn(
                    'text-[14px] font-semibold tracking-[-0.015em] leading-tight',
                    selected ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink-primary)]'
                  )}
                >
                  {preset.formula}
                </div>
                <div className="text-[11px] text-[var(--color-ink-secondary)] truncate mt-0.5">
                  {preset.name}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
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
              'block cursor-pointer border border-dashed rounded-[var(--radius-control)] p-7 text-center transition-colors duration-150',
              dragOver
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
                : 'border-[var(--color-hairline-strong)] bg-[var(--color-surface-recessed)] hover:bg-[var(--color-surface-hover)]'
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
            <span className="zurich-icon-box mx-auto mb-2">
              {parsing ? (
                <Loader2 className="h-[18px] w-[18px] text-[var(--color-accent)] animate-spin" strokeWidth={1.5} />
              ) : (
                <Upload className="h-[18px] w-[18px] text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
              )}
            </span>
            <p className="text-[13px] font-medium text-[var(--color-ink-primary)]">
              {parsing ? 'Parsing CIF...' : 'Drop a .cif file here or click to browse'}
            </p>
          </label>

          {cifWarnings.length > 0 && (
            <div className="rounded-[var(--radius-control)] bg-[var(--color-warning-soft)] px-3.5 py-2.5 text-[12px] text-[var(--color-warning)] flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span>{cifWarnings[0]}</span>
            </div>
          )}
        </div>
      )}

      <Suspense
        fallback={
          <div className="h-64 rounded-[var(--radius-surface)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)] flex items-center justify-center text-[12px] text-[var(--color-ink-muted)] gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
            Loading 3D structure
          </div>
        }
      >
        <CrystalViewer structure={structure} />
      </Suspense>

      {/* Collapsible Structure Details */}
      <div className="border-t border-[var(--color-hairline)] pt-3.5">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="w-full flex items-center justify-between text-[12px] font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] transition-colors duration-150"
        >
          <span>Structure Details</span>
          <span className="inline-flex items-center gap-2 text-[var(--color-ink-muted)] tabular-nums">
            <span>{structure.spaceGroup}</span>
            {showDetails ? (
              <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
            )}
          </span>
        </button>

        {showDetails && (
          <div className="mt-3 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] p-3.5 space-y-2 text-[12px] font-mono tabular-nums">
            <div className="flex flex-wrap justify-between gap-2 text-[var(--color-ink-primary)]">
              <span>
                a={structure.latticeParams.a.toFixed(3)} b={structure.latticeParams.b.toFixed(3)} c=
                {structure.latticeParams.c.toFixed(3)} Å
              </span>
              <span className="text-[var(--color-ink-secondary)]">
                α={structure.latticeParams.alpha.toFixed(0)}° β={structure.latticeParams.beta.toFixed(0)}° γ=
                {structure.latticeParams.gamma.toFixed(0)}°
              </span>
            </div>
            <div className="max-h-28 overflow-y-auto border-t border-[var(--color-hairline)] pt-2 space-y-0.5 text-[11px]">
              {structure.sites.slice(0, 12).map((s, idx) => (
                <div key={idx} className="text-[var(--color-ink-primary)]">
                  <span className="text-[var(--color-accent)] font-semibold inline-block w-6">{s.element}</span>
                  {s.x.toFixed(4)} &nbsp; {s.y.toFixed(4)} &nbsp; {s.z.toFixed(4)}
                </div>
              ))}
              {structure.sites.length > 12 && (
                <div className="text-[var(--color-ink-muted)]">+ {structure.sites.length - 12} more sites</div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
