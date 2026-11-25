import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  CalculationConfig,
  CrystalStructure,
  OccupationScheme,
  SmearingType,
  ValidationIssue,
  WorkflowType,
} from '@/core/types';
import { PrecisionTier, applyPrecisionTier } from '@/core/presets';
import { getElementSSSP } from '@/core/sssp';
import { GlossaryTerm } from './GlossaryTerm';
import { cn } from '@/lib/utils';

interface ParametersStepProps {
  structure: CrystalStructure;
  config: CalculationConfig;
  issues: ValidationIssue[];
  onConfigChange: (config: CalculationConfig) => void;
  onGenerate: () => void;
}

const WORKFLOWS: { id: WorkflowType; label: string }[] = [
  { id: 'scf', label: 'SCF' },
  { id: 'bands', label: 'Bands' },
  { id: 'dos', label: 'DOS' },
  { id: 'bands_dos', label: 'Bands + DOS' },
  { id: 'vc_relax_bands_dos', label: 'Relax + All' },
];

const TIERS: { id: PrecisionTier; label: string }[] = [
  { id: 'fast', label: 'Fast' },
  { id: 'standard', label: 'Standard' },
  { id: 'accurate', label: 'Accurate' },
];

export function ParametersStep({
  structure,
  config,
  issues,
  onConfigChange,
  onGenerate,
}: ParametersStepProps) {
  const [tier, setTier] = useState<PrecisionTier>('standard');
  const [showPP, setShowPP] = useState(false);

  const actionable = issues.filter((i) => i.severity === 'error' || i.severity === 'warning');
  const fixable = actionable.filter((i) => Boolean(i.applyFix));

  const update = (patch: Partial<CalculationConfig>) => onConfigChange({ ...config, ...patch });

  const handleTierSelect = (nextTier: PrecisionTier) => {
    setTier(nextTier);
    onConfigChange(applyPrecisionTier(structure, config, nextTier));
  };

  const handleFixAll = () => {
    let next = config;
    for (const issue of actionable) {
      if (issue.applyFix) next = issue.applyFix(next);
    }
    onConfigChange(next);
  };

  return (
    <section className="apple-card p-6 space-y-5">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <span className="text-[11px] font-medium text-[#86868b] tracking-[0.04em] uppercase">Step 2</span>
          <h2 className="text-[20px] font-semibold tracking-[-0.022em] text-[#1d1d1f] leading-tight mt-0.5">
            Parameters
          </h2>
        </div>

        {/* macOS Segmented Precision Control */}
        <div className="apple-segment">
          {TIERS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-active={tier === t.id}
              onClick={() => handleTierSelect(t.id)}
              className="apple-segment-btn text-[11px] px-2.5"
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Workflow Pills */}
      <div className="flex flex-wrap gap-1.5">
        {WORKFLOWS.map((wf) => {
          const active = config.workflow === wf.id;
          return (
            <button
              key={wf.id}
              type="button"
              onClick={() => update({ workflow: wf.id, includeVcRelax: wf.id === 'vc_relax_bands_dos' })}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-all duration-150',
                active
                  ? 'bg-[#1d1d1f] text-white'
                  : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]'
              )}
            >
              {wf.label}
            </button>
          );
        })}
      </div>

      {/* Clean Parameter Grid */}
      <div className="grid grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <Label className="text-[12px] text-[#6e6e73] font-normal">
            <GlossaryTerm id="ecutwfc">ecutwfc (Ry)</GlossaryTerm>
          </Label>
          <Input
            type="number"
            value={config.ecutwfc}
            onChange={(e) => {
              const wfc = Math.max(10, Number(e.target.value) || 0);
              update({ ecutwfc: wfc, ecutrho: wfc * 8 });
            }}
            className="h-9 rounded-xl font-mono text-[13px] tabular-nums bg-[#f5f5f7] border-transparent focus:bg-white focus:border-[#0071e3]"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px] text-[#6e6e73] font-normal">
            <GlossaryTerm id="ecutrho">ecutrho (Ry)</GlossaryTerm>
          </Label>
          <Input
            type="number"
            value={config.ecutrho}
            onChange={(e) => update({ ecutrho: Math.max(40, Number(e.target.value) || 0) })}
            className="h-9 rounded-xl font-mono text-[13px] tabular-nums bg-[#f5f5f7] border-transparent focus:bg-white focus:border-[#0071e3]"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px] text-[#6e6e73] font-normal">
            <GlossaryTerm id="kpoints">k-grid</GlossaryTerm>
          </Label>
          <div className="grid grid-cols-3 gap-1.5">
            {config.kpoints.map((k, idx) => (
              <Input
                key={idx}
                type="number"
                min={1}
                value={k}
                onChange={(e) => {
                  const next = [...config.kpoints] as [number, number, number];
                  next[idx] = Math.max(1, Math.round(Number(e.target.value) || 1));
                  update({ kpoints: next });
                }}
                className="h-9 rounded-xl font-mono text-[13px] tabular-nums text-center bg-[#f5f5f7] border-transparent focus:bg-white focus:border-[#0071e3] px-1"
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px] text-[#6e6e73] font-normal">
            <GlossaryTerm id="occupations">occupations</GlossaryTerm>
          </Label>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={config.occupations}
              onChange={(e) => update({ occupations: e.target.value as OccupationScheme })}
              className="h-9 rounded-xl border border-transparent bg-[#f5f5f7] px-2.5 text-[12px] font-mono text-[#1d1d1f] focus:bg-white focus:border-[#0071e3] outline-none"
            >
              <option value="smearing">smearing</option>
              <option value="fixed">fixed</option>
              <option value="tetrahedra">tetrahedra</option>
            </select>
            {config.occupations === 'smearing' ? (
              <select
                value={config.smearing}
                onChange={(e) => update({ smearing: e.target.value as SmearingType })}
                className="h-9 rounded-xl border border-transparent bg-[#f5f5f7] px-2.5 text-[12px] font-mono text-[#1d1d1f] focus:bg-white focus:border-[#0071e3] outline-none"
              >
                <option value="cold">cold</option>
                <option value="gaussian">gauss</option>
                <option value="methfessel-paxton">m-p</option>
              </select>
            ) : (
              <div className="h-9 rounded-xl bg-[#f5f5f7]/60 px-2.5 flex items-center text-[12px] font-mono text-[#86868b]">
                —
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Spin Toggle Row */}
      <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#f5f5f7]">
        <Label className="text-[13px] font-medium text-[#1d1d1f]">
          <GlossaryTerm id="nspin">Spin-Polarized (nspin = 2)</GlossaryTerm>
        </Label>
        <Switch
          checked={config.spinPolarized}
          onCheckedChange={(checked) => {
            const mags = { ...config.startingMagnetization };
            if (checked) {
              for (const el of structure.elements) {
                if (mags[el] === undefined) mags[el] = structure.magneticElements?.[el] ?? 0.5;
              }
            }
            update({ spinPolarized: checked, startingMagnetization: mags, mixingBeta: checked ? 0.4 : 0.7 });
          }}
        />
      </div>

      {/* Collapsible Pseudopotentials */}
      <div className="border-t border-black/[0.06] pt-3">
        <button
          type="button"
          onClick={() => setShowPP((v) => !v)}
          className="w-full flex items-center justify-between text-[12px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] transition-colors"
        >
          <span>Pseudopotentials · SSSP ({structure.elements.join(', ')})</span>
          {showPP ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {showPP && (
          <div className="mt-3 space-y-2">
            {structure.elements.map((el) => {
              const info = getElementSSSP(el);
              return (
                <div key={el} className="flex items-center gap-2">
                  <span className="w-9 text-center py-1 rounded-lg bg-[#f5f5f7] text-[#1d1d1f] font-mono text-[12px] font-semibold shrink-0">
                    {el}
                  </span>
                  <Input
                    value={config.pseudopotentialFiles[el] ?? info.upf}
                    onChange={(e) =>
                      update({
                        pseudopotentialFiles: { ...config.pseudopotentialFiles, [el]: e.target.value },
                      })
                    }
                    className="h-8 rounded-lg font-mono text-[12px] bg-[#f5f5f7] border-transparent focus:bg-white focus:border-[#0071e3]"
                  />
                  <a
                    href={info.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Download ${info.upf}`}
                    className="text-[12px] text-[#0071e3] hover:underline shrink-0 font-medium px-1"
                  >
                    UPF
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quiet Health Check Strip */}
      {actionable.length === 0 ? (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#f5f5f7] text-[12px] text-[#248a3d] font-medium">
          <Check className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
          <span>SSSP physics &amp; QE syntax verified</span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#b25000]">
              {actionable.length} check{actionable.length > 1 ? 's' : ''} recommended
            </span>
            {fixable.length > 1 && (
              <button
                type="button"
                onClick={handleFixAll}
                className="text-[12px] font-medium text-[#0071e3] hover:underline"
              >
                Fix All
              </button>
            )}
          </div>
          {actionable.map((issue) => (
            <div
              key={issue.id}
              className={cn(
                'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-[12px]',
                issue.severity === 'error'
                  ? 'bg-[#fff2f4] text-[#9b0014]'
                  : 'bg-[#fff8ed] text-[#8a4100]'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {issue.severity === 'error' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">{issue.title}</span>
              </div>
              {issue.applyFix && issue.fixLabel && (
                <button
                  type="button"
                  onClick={() => onConfigChange(issue.applyFix!(config))}
                  className="px-2.5 py-1 rounded-full bg-white border border-black/[0.1] text-[#1d1d1f] text-[11px] font-medium hover:bg-[#f5f5f7] shrink-0"
                >
                  {issue.fixLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Authentic Apple Pill Primary Button */}
      <button
        type="button"
        onClick={onGenerate}
        className="w-full h-11 rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.995] text-white text-[14px] font-medium tracking-[-0.01em] transition-all"
      >
        Generate QE Input Files
      </button>
    </section>
  );
}
