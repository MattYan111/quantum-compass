import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Loader2, Upload } from 'lucide-react';
import { ParsedQEResult } from '@/core/types';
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

type UploadKey = 'pwOutput' | 'bandsData' | 'bandsOut' | 'dosData';

const SLOTS: { key: UploadKey; label: string; accept: string }[] = [
  { key: 'pwOutput', label: 'scf.out', accept: '.out,.log,.txt' },
  { key: 'bandsData', label: 'bands.gnu / .dat', accept: '.gnu,.dat,.txt' },
  { key: 'bandsOut', label: 'bands.out', accept: '.out,.log,.txt' },
  { key: 'dosData', label: '.dos', accept: '.dos,.dat,.txt' },
];

export function AnalyzeStep({ result, onResultLoaded, resetToken = 0 }: AnalyzeStepProps) {
  const [files, setFiles] = useState<Partial<Record<UploadKey, { name: string; content: string }>>>({});
  const [parsing, setParsing] = useState(false);
  const [showPhysics, setShowPhysics] = useState(false);

  useEffect(() => {
    if (resetToken > 0) {
      setFiles({});
      setShowPhysics(false);
    }
  }, [resetToken]);

  const handleFilePick = useCallback(async (key: UploadKey, file: File) => {
    const content = await file.text();
    setFiles((prev) => ({ ...prev, [key]: { name: file.name, content } }));
    toast.success(`Attached ${file.name}`);
  }, []);

  const handleParse = async () => {
    if (Object.keys(files).length === 0) return;
    setParsing(true);
    try {
      const parsed = await scienceEngine.parseOutputs({
        pwOutput: files.pwOutput?.content,
        bandsData: files.bandsData?.content,
        bandsOut: files.bandsOut?.content,
        dosData: files.dosData?.content,
        label: files.pwOutput?.name || files.bandsData?.name || files.dosData?.name || 'QE Output',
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
    <section className="apple-card p-6 space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="text-[11px] font-medium text-[#86868b] tracking-[0.04em] uppercase">Step 4</span>
          <h2 className="text-[20px] font-semibold tracking-[-0.022em] text-[#1d1d1f] leading-tight mt-0.5">
            Electronic Structure
          </h2>
        </div>

        {result && (
          <div className="flex items-center gap-3 text-[12px]">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="text-[#0071e3] hover:underline font-medium"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setFiles({});
                onResultLoaded(null);
              }}
              className="text-[#6e6e73] hover:text-[#1d1d1f] font-medium"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Compact Upload Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SLOTS.map((slot) => {
          const attached = files[slot.key];
          return (
            <label
              key={slot.key}
              className={cn(
                'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-mono transition-colors',
                attached
                  ? 'bg-[#e8f5ec] text-[#1d6f35] font-medium'
                  : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]'
              )}
            >
              <input
                type="file"
                accept={slot.accept}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFilePick(slot.key, f);
                }}
              />
              {attached ? <Check className="h-3 w-3 stroke-[2.5]" /> : <Upload className="h-3 w-3" />}
              <span>{attached ? attached.name : slot.label}</span>
            </label>
          );
        })}

        {Object.keys(files).length > 0 && (
          <button
            type="button"
            onClick={handleParse}
            disabled={parsing}
            className="h-8 px-4 rounded-full bg-[#0071e3] hover:bg-[#0077ed] text-white text-[12px] font-medium ml-auto inline-flex items-center gap-1.5"
          >
            {parsing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Plot
          </button>
        )}
      </div>

      {result ? (
        <div className="space-y-4">
          {/* Apple-style Key Metric Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-[#f5f5f7] px-3.5 py-3">
              <div className="text-[11px] text-[#6e6e73]">
                <GlossaryTerm id="band_gap">Band Gap</GlossaryTerm>
              </div>
              <div className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-[#1d1d1f] mt-1">
                {result.bandGap
                  ? result.bandGap.isMetal
                    ? 'Metal'
                    : `${result.bandGap.value.toFixed(3)} eV`
                  : '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#f5f5f7] px-3.5 py-3">
              <div className="text-[11px] text-[#6e6e73]">
                <GlossaryTerm id="fermi_energy">Fermi Level</GlossaryTerm>
              </div>
              <div className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-[#1d1d1f] mt-1">
                {result.fermiEnergyEv !== null ? `${result.fermiEnergyEv.toFixed(3)} eV` : '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#f5f5f7] px-3.5 py-3">
              <div className="text-[11px] text-[#6e6e73]">Total Energy</div>
              <div className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-[#1d1d1f] mt-1">
                {result.totalEnergyRy !== null ? `${result.totalEnergyRy.toFixed(2)} Ry` : '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#f5f5f7] px-3.5 py-3">
              <div className="text-[11px] text-[#6e6e73]">Magnetism</div>
              <div className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-[#1d1d1f] mt-1">
                {result.totalMagnetization !== null
                  ? `${result.totalMagnetization.toFixed(2)} μB`
                  : result.dosData?.spinPolarized
                    ? 'Polarized'
                    : 'Non-mag'}
              </div>
            </div>
          </div>

          {hasChartData && (
            <Suspense
              fallback={
                <div className="h-[380px] rounded-2xl bg-[#f5f5f7] flex items-center justify-center text-[12px] text-[#86868b] gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6e6e73]" />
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

          {/* Collapsible Physics Interpretation */}
          <div className="border-t border-black/[0.06] pt-3">
            <button
              type="button"
              onClick={() => setShowPhysics((v) => !v)}
              className="w-full flex items-center justify-between text-[12px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] transition-colors"
            >
              <span>Physics Notes</span>
              {showPhysics ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {showPhysics && (
              <ul className="mt-3 rounded-xl bg-[#f5f5f7] p-3.5 text-[12px] text-[#1d1d1f] space-y-1.5 list-disc pl-7 leading-relaxed">
                {result.bandGap &&
                  (result.bandGap.isMetal ? (
                    <li>
                      <span className="font-semibold">Metallic / semimetallic:</span> Bands cross or touch E − Ef = 0 eV.
                    </li>
                  ) : (
                    <li>
                      <span className="font-semibold">
                        {result.bandGap.isDirect ? 'Direct' : 'Indirect'} gap ({result.bandGap.value.toFixed(3)} eV):
                      </span>{' '}
                      Standard PBE DFT typically underestimates experimental band gaps by 30–50%.
                    </li>
                  ))}
                {result.dosData?.spinPolarized ? (
                  <li>
                    <span className="font-semibold">Spin-resolved DOS:</span> Asymmetric Spin ↑ / Spin ↓ peaks around Ef indicate ferromagnetic exchange splitting.
                  </li>
                ) : result.dosData ? (
                  <li>
                    <span className="font-semibold">Total DOS:</span> Sharp peaks mark flat bands (Van Hove singularities); zero DOS at 0 eV confirms a gap.
                  </li>
                ) : null}
                {result.totalEnergyRy !== null && (
                  <li>
                    <span className="font-semibold">Total energy ({result.totalEnergyRy.toFixed(4)} Ry):</span> Compare only across identical pseudopotentials and cutoffs.
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="py-12 text-center text-[13px] text-[#86868b] rounded-2xl bg-[#f5f5f7]">
          Upload QE outputs above or select a <span className="text-[#1d1d1f] font-medium">QE Demo</span> in the navigation bar.
        </div>
      )}
    </section>
  );
}
