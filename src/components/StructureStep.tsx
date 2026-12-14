import { FormEvent, lazy, Suspense, useCallback, useState } from 'react';
import { Upload, AlertTriangle, Loader2, ChevronDown, ChevronUp, Search, KeyRound, Check } from 'lucide-react';
import { CrystalStructure } from '@/core/types';
import { PRESET_LIST } from '@/core/presets';
import { BackendCapabilities, MPMaterialSummary } from '@/core/materialsProject';
import { scienceEngine } from '@/services/engine';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const CrystalViewer = lazy(() => import('./CrystalViewer'));

interface StructureStepProps {
  structure: CrystalStructure;
  cifWarnings: string[];
  capabilities: BackendCapabilities;
  customMpKey: string;
  onCustomMpKeyChange: (key: string) => void;
  onStructureSelect: (structure: CrystalStructure, warnings?: string[]) => void;
}

const MP_EXAMPLES = ['TiO2', 'BaTiO3', 'LiFePO4', 'mp-149'];

export function StructureStep({
  structure,
  cifWarnings,
  capabilities,
  customMpKey,
  onCustomMpKeyChange,
  onStructureSelect,
}: StructureStepProps) {
  const [tab, setTab] = useState<'preset' | 'mp' | 'cif'>(
    structure.source === 'cif' ? 'cif' : structure.source === 'materials_project' ? 'mp' : 'preset'
  );
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  // Materials Project search state
  const [mpQuery, setMpQuery] = useState('');
  const [mpLoading, setMpLoading] = useState(false);
  const [mpResults, setMpResults] = useState<MPMaterialSummary[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [showKeyInput, setShowKeyInput] = useState(false);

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

  const runMpSearch = useCallback(
    async (queryStr: string) => {
      const q = queryStr.trim();
      if (!q) return;
      setMpQuery(q);
      setMpLoading(true);
      setMpError(null);
      try {
        const res = await scienceEngine.searchMaterialsProject(q, customMpKey);
        if (res.error && res.results.length === 0) {
          setMpResults([]);
          setMpError(res.error);
          return;
        }
        setMpResults(res.results);
        if (res.results.length === 0) {
          setMpError(`No entries found in Materials Project for "${q}".`);
        }
      } finally {
        setMpLoading(false);
      }
    },
    [customMpKey]
  );

  const handleMpSubmit = (e: FormEvent) => {
    e.preventDefault();
    runMpSearch(mpQuery);
  };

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
        className="flex items-center gap-5 border-b border-[var(--color-hairline)] overflow-x-auto overflow-y-hidden no-scrollbar"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'preset'}
          data-active={tab === 'preset'}
          onClick={() => setTab('preset')}
          className="zurich-tab pb-2.5 text-[13px] font-medium whitespace-nowrap"
        >
          Presets
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'mp'}
          data-active={tab === 'mp'}
          onClick={() => setTab('mp')}
          className="zurich-tab pb-2.5 text-[13px] font-medium whitespace-nowrap"
        >
          Materials Project
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'cif'}
          data-active={tab === 'cif'}
          onClick={() => setTab('cif')}
          className="zurich-tab pb-2.5 text-[13px] font-medium whitespace-nowrap"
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
      ) : tab === 'mp' ? (
        <div className="space-y-3">
          <form onSubmit={handleMpSubmit} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                className="h-3.5 w-3.5 text-[var(--color-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={mpQuery}
                onChange={(e) => setMpQuery(e.target.value)}
                placeholder="Formula, mp-id, or chemsys (e.g. TiO2, mp-149, Fe-O)"
                className="zurich-field w-full h-9 pl-8 pr-3 text-[12px] font-mono placeholder:font-sans placeholder:text-[var(--color-ink-muted)]"
              />
            </div>
            <button
              type="submit"
              disabled={mpLoading || !mpQuery.trim()}
              className="zurich-btn-primary h-9 px-3.5 text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              {mpLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {MP_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => runMpSearch(ex)}
                  className="zurich-btn-recessed px-2 py-0.5 font-mono text-[11px]"
                >
                  {ex}
                </button>
              ))}
            </div>

            {!capabilities.mpEnabled && (
              <button
                type="button"
                onClick={() => setShowKeyInput((v) => !v)}
                className="inline-flex items-center gap-1 text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] font-medium"
              >
                <KeyRound className="h-3 w-3" strokeWidth={1.5} />
                <span>{customMpKey ? 'Key Set' : 'API Key'}</span>
              </button>
            )}
          </div>

          {!capabilities.mpEnabled && showKeyInput && (
            <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] space-y-2 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--color-ink-secondary)]">Temporary Materials Project API Key (session only)</span>
                <a
                  href="https://next-gen.materialsproject.org/api"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--color-accent)] hover:underline underline-offset-4 font-medium"
                >
                  Get free key
                </a>
              </div>
              <input
                type="password"
                value={customMpKey}
                onChange={(e) => onCustomMpKeyChange(e.target.value)}
                placeholder="Paste MP API key (or set MP_API_KEY secret in Cloudflare Workers)"
                className="zurich-field w-full h-8 px-2.5 text-[12px] font-mono bg-[var(--color-surface)]"
              />
            </div>
          )}

          {mpError && (
            <div className="rounded-[var(--radius-control)] bg-[var(--color-warning-soft)] px-3.5 py-2.5 text-[12px] text-[var(--color-warning)] flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span className="leading-relaxed">{mpError}</span>
            </div>
          )}

          {mpResults.length > 0 && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              {mpResults.map((item) => {
                const selected = structure.id === item.materialId;
                return (
                  <div
                    key={item.materialId}
                    className={cn(
                      'flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-control)] border transition-colors duration-150',
                      selected
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
                        : 'border-[var(--color-hairline)] bg-[var(--color-surface-recessed)]'
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-baseline gap-2 text-[13px] tabular-nums">
                        <span className="font-semibold text-[var(--color-ink-primary)]">{item.formula}</span>
                        <span className="font-mono text-[11px] text-[var(--color-accent)]">{item.materialId}</span>
                        <span className="text-[11px] text-[var(--color-ink-secondary)] truncate">
                          {item.spaceGroup}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--color-ink-muted)] tabular-nums">
                        <span>
                          {item.isMetal
                            ? 'Metal'
                            : item.bandGapEv !== null
                              ? `Eg ${item.bandGapEv.toFixed(2)} eV`
                              : 'Gap n/a'}
                        </span>
                        {item.energyAboveHullEv !== null && (
                          <span>Ehull {item.energyAboveHullEv.toFixed(3)} eV</span>
                        )}
                        <span>{item.nsites} sites</span>
                        {item.isMagnetic && <span>Magnetic</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onStructureSelect(item.structure, []);
                        toast.success(`Loaded ${item.formula} (${item.materialId})`);
                      }}
                      className={cn(
                        'h-7 px-2.5 text-[11px] font-medium shrink-0 inline-flex items-center gap-1',
                        selected ? 'zurich-btn-secondary text-[var(--color-accent)]' : 'zurich-btn-primary'
                      )}
                    >
                      {selected && <Check className="h-3 w-3" strokeWidth={1.8} />}
                      {selected ? 'Active' : 'Load'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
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
