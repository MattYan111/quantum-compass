import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronUp, Loader2, Upload } from 'lucide-react';
import { ParsedQEResult } from '@/core/types';
import { classifyQEOutputFile, QEUploadSlotKey } from '@/core/qeParser';
import { scienceEngine } from '@/services/engine';
import { GlossaryTerm } from './GlossaryTerm';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const BandDosPlots = lazy(() => import('./BandDosPlots'));

interface AnalyzeStepProps {
  result: ParsedQEResult | null;
  onResultLoaded: (result: ParsedQEResult | null) => void;
  resetToken?: number;
}

const SLOTS: { key: QEUploadSlotKey; label: string; accept: string }[] = [
  { key: 'pwOutput', label: 'scf.out', accept: '.out,.log,.txt' },
  { key: 'bandsData', label: 'bands / ↑', accept: '.gnu,.dat,.txt' },
  { key: 'bandsDataDown', label: 'bands ↓', accept: '.gnu,.dat,.txt' },
  { key: 'bandsOut', label: 'bands.out', accept: '.out,.log,.txt' },
  { key: 'dosData', label: '.dos', accept: '.dos,.dat,.txt' },
];

export function AnalyzeStep({ result, onResultLoaded, resetToken = 0 }: AnalyzeStepProps) {
  const [files, setFiles] = useState<Partial<Record<QEUploadSlotKey, { name: string; content: string }>>>({});
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [showPhysics, setShowPhysics] = useState(false);

  useEffect(() => {
    if (resetToken > 0) {
      setFiles({});
      setShowPhysics(false);
    }
  }, [resetToken]);

  const handleFilePick = useCallback(async (key: QEUploadSlotKey, file: File) => {
    const content = await file.text();
    setFiles((prev) => ({ ...prev, [key]: { name: file.name, content } }));
    toast.success(`Attached ${file.name}`);
  }, []);

  const handleMultiFiles = useCallback(async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const updates: Partial<Record<QEUploadSlotKey, { name: string; content: string }>> = {};
    const skipped: string[] = [];

    for (const file of incoming) {
      const content = await file.text();
      const slot = classifyQEOutputFile(file.name, content);
      if (slot) {
        updates[slot] = { name: file.name, content };
      } else {
        skipped.push(file.name);
      }
    }

    const matchedCount = Object.keys(updates).length;
    if (matchedCount > 0) {
      setFiles((prev) => ({ ...prev, ...updates }));
      toast.success(
        matchedCount === 1
          ? `Attached ${Object.values(updates)[0]?.name}`
          : `Auto-matched ${matchedCount} QE output files`
      );
    }
    if (skipped.length > 0) {
      toast.error(`Unrecognized file${skipped.length > 1 ? 's' : ''}: ${skipped.join(', ')}`);
    }
  }, []);

  const handleParse = async () => {
    if (Object.keys(files).length === 0) return;
    setParsing(true);
    try {
      const parsed = await scienceEngine.parseOutputs({
        pwOutput: files.pwOutput?.content,
        bandsData: files.bandsData?.content,
        bandsDataDown: files.bandsDataDown?.content,
        bandsOut: files.bandsOut?.content,
        dosData: files.dosData?.content,
        label:
          files.pwOutput?.name ||
          files.bandsData?.name ||
          files.bandsDataDown?.name ||
          files.dosData?.name ||
          'QE Output',
      });
      onResultLoaded(parsed);
    } finally {
      setParsing(false);
    }
  };

  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasChartData = Boolean(result?.bandData || result?.dosData);

  return (
    <section className="specimen-plate p-6 space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] leading-tight">
          Electronic Structure
        </h2>

        {result && (
          <div className="flex items-center gap-4 text-[12px] shrink-0">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="text-[var(--color-accent)] hover:underline underline-offset-4 font-medium whitespace-nowrap"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setFiles({});
                onResultLoaded(null);
              }}
              className="text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] font-medium transition-colors duration-150 whitespace-nowrap"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Multi-file Drag-and-Drop Auto-Classification Strip */}
      <label
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            handleMultiFiles(e.dataTransfer.files);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        className={cn(
          'flex items-center justify-between gap-4 px-4 py-3 cursor-pointer border border-dashed rounded-[var(--radius-control)] transition-colors duration-150',
          dragOver
            ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
            : 'border-[var(--color-hairline-strong)] bg-[var(--color-surface-recessed)] hover:bg-[var(--color-surface-hover)]'
        )}
      >
        <input
          type="file"
          multiple
          accept=".out,.log,.gnu,.dat,.dos,.txt"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              handleMultiFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <div className="flex items-center gap-2.5 min-w-0">
          <Upload className="h-4 w-4 shrink-0 text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
          <span className="text-[12px] text-[var(--color-ink-primary)] font-medium truncate">
            Drop QE outputs here to auto-match (scf.out, bands_up/dn.gnu, bands.out, .dos)
          </span>
        </div>
        <span className="text-[12px] font-medium text-[var(--color-accent)] shrink-0">Browse</span>
      </label>

      {/* Individual Slot Controls + Plot Trigger */}
      <div className="flex flex-wrap items-center gap-2">
        {SLOTS.map((slot) => {
          const attached = files[slot.key];
          return (
            <label
              key={slot.key}
              className={cn(
                'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-[12px] font-mono transition-colors duration-150 border',
                attached
                  ? 'border-[var(--color-success)] bg-[var(--color-success-soft)] text-[var(--color-success)] font-medium'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface-recessed)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-ink-primary)]'
              )}
            >
              <input
                type="file"
                accept={slot.accept}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFilePick(slot.key, f);
                  e.target.value = '';
                }}
              />
              {attached ? (
                <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
              ) : (
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
              <span className="max-w-[140px] truncate">{attached ? attached.name : slot.label}</span>
            </label>
          );
        })}

        {Object.keys(files).length > 0 && (
          <button
            type="button"
            onClick={handleParse}
            disabled={parsing}
            className="zurich-btn-primary h-8 px-4 text-[12px] font-semibold ml-auto inline-flex items-center gap-1.5"
          >
            {parsing && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
            Plot
          </button>
        )}
      </div>

      {result ? (
        <div className="space-y-6">
          {/* Actionable Diagnostics Banner (only shown when QE output carries warnings) */}
          {result.warnings.length > 0 && (
            <div className="rounded-[var(--radius-control)] bg-[var(--color-warning-soft)] px-4 py-3 space-y-1.5 text-[12px] text-[var(--color-warning)]">
              {result.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span className="leading-relaxed">{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Open Typographic Telemetry Row (Zero Nested Boxes) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 py-4 border-y border-[var(--color-hairline)]">
            <div>
              <div className="text-[12px] text-[var(--color-ink-muted)]">
                <GlossaryTerm id="band_gap">Band Gap</GlossaryTerm>
              </div>
              <div
                className={cn(
                  'text-[22px] font-bold tracking-[-0.025em] tabular-nums leading-tight mt-1',
                  result.bandGap && !result.bandGap.isMetal
                    ? 'text-[var(--color-accent)]'
                    : 'text-[var(--color-ink-primary)]'
                )}
              >
                {result.bandGap
                  ? result.bandGap.isMetal
                    ? 'Metal'
                    : `${result.bandGap.value.toFixed(3)} eV`
                  : '—'}
              </div>
            </div>

            <div>
              <div className="text-[12px] text-[var(--color-ink-muted)]">
                <GlossaryTerm id="fermi_energy">Fermi Level</GlossaryTerm>
              </div>
              <div className="text-[22px] font-bold tracking-[-0.025em] tabular-nums leading-tight text-[var(--color-ink-primary)] mt-1">
                {result.fermiEnergyEv !== null ? `${result.fermiEnergyEv.toFixed(3)} eV` : '—'}
              </div>
            </div>

            <div>
              <div className="text-[12px] text-[var(--color-ink-muted)]">Total Energy</div>
              <div className="text-[22px] font-bold tracking-[-0.025em] tabular-nums leading-tight text-[var(--color-ink-primary)] mt-1">
                {result.totalEnergyRy !== null ? `${result.totalEnergyRy.toFixed(2)} Ry` : '—'}
              </div>
            </div>

            <div>
              <div className="text-[12px] text-[var(--color-ink-muted)]">Magnetism</div>
              <div className="text-[22px] font-bold tracking-[-0.025em] tabular-nums leading-tight text-[var(--color-ink-primary)] mt-1">
                {result.totalMagnetization !== null
                  ? `${result.totalMagnetization.toFixed(2)} μB`
                  : result.dosData?.spinPolarized || result.bandData?.bandsDown?.length
                    ? 'Polarized'
                    : 'Non-mag'}
              </div>
            </div>
          </div>

          {hasChartData && (
            <Suspense
              fallback={
                <div className="h-[400px] rounded-[var(--radius-surface)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)] flex items-center justify-center text-[12px] text-[var(--color-ink-muted)] gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
                  Rendering plot
                </div>
              }
            >
              <BandDosPlots
                bandData={result.bandData}
                dosData={result.dosData}
                bandGap={result.bandGap}
              />
            </Suspense>
          )}

          {/* Collapsible Physics Interpretation (Editorial Serif Body) */}
          <div className="border-t border-[var(--color-hairline)] pt-3.5">
            <button
              type="button"
              onClick={() => setShowPhysics((v) => !v)}
              className="w-full flex items-center justify-between text-[12px] font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] transition-colors duration-150"
            >
              <span>Physics Notes</span>
              {showPhysics ? (
                <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>

            {showPhysics && (
              <ul className="mt-3 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] p-4 font-serif text-[14px] text-[var(--color-ink-primary)] space-y-2 list-disc pl-7 leading-[1.68]">
                {result.bandGap &&
                  (result.bandGap.isMetal ? (
                    <li>
                      <span className="font-sans text-[13px] font-semibold">Metallic / semimetallic:</span>{' '}
                      Bands cross or touch E − Ef = 0 eV.
                    </li>
                  ) : (
                    <li>
                      <span className="font-sans text-[13px] font-semibold">
                        {result.bandGap.isDirect ? 'Direct' : 'Indirect'} gap ({result.bandGap.value.toFixed(3)} eV):
                      </span>{' '}
                      Standard PBE DFT typically underestimates experimental band gaps by 30–50%.
                    </li>
                  ))}
                {result.dosData?.spinPolarized ? (
                  <li>
                    <span className="font-sans text-[13px] font-semibold">Spin-resolved DOS:</span>{' '}
                    Asymmetric Spin ↑ / Spin ↓ peaks around Ef indicate ferromagnetic exchange splitting.
                  </li>
                ) : result.dosData ? (
                  <li>
                    <span className="font-sans text-[13px] font-semibold">Total DOS:</span>{' '}
                    Sharp peaks mark flat bands (Van Hove singularities); zero DOS at 0 eV confirms a gap.
                  </li>
                ) : null}
                {result.totalEnergyRy !== null && (
                  <li>
                    <span className="font-sans text-[13px] font-semibold">
                      Total energy ({result.totalEnergyRy.toFixed(4)} Ry):
                    </span>{' '}
                    Compare only across identical pseudopotentials and cutoffs.
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="py-10 px-6 text-center rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)]">
          <p className="font-serif text-[14px] text-[var(--color-ink-secondary)]">
            Drop QE outputs above or select a{' '}
            <span className="font-sans font-semibold text-[var(--color-ink-primary)]">QE Demo</span> in the navigation bar.
          </p>
        </div>
      )}
    </section>
  );
}
