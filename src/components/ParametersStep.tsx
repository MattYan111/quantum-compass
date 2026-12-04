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
    <section className="specimen-plate p-6 space-y-5">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] leading-tight">
          Parameters
        </h2>

        {/* Crisp Underline Precision Control */}
        <div role="tablist" aria-label="Precision tier" className="flex items-center gap-4">
          {TIERS.map((t) => {
            const active = tier === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                onClick={() => handleTierSelect(t.id)}
                className="zurich-tab pb-1 text-[12px] font-medium"
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Architectural Workflow Selector */}
      <div className="flex flex-wrap gap-1.5">
        {WORKFLOWS.map((wf) => {
          const active = config.workflow === wf.id;
          return (
            <button
              key={wf.id}
              type="button"
              data-active={active}
              onClick={() => update({ workflow: wf.id, includeVcRelax: wf.id === 'vc_relax_bands_dos' })}
              className="zurich-btn-recessed px-3 py-1.5 text-[12px] font-medium"
            >
              {wf.label}
            </button>
          );
        })}
      </div>

      {/* Clean Parameter Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label className="text-[12px] text-[var(--color-ink-secondary)] font-normal">
            <GlossaryTerm id="ecutwfc">ecutwfc (Ry)</GlossaryTerm>
          </Label>
          <Input
            type="number"
            value={config.ecutwfc}
            onChange={(e) => {
              const wfc = Math.max(10, Number(e.target.value) || 0);
              update({ ecutwfc: wfc, ecutrho: wfc * 8 });
            }}
            className="font-mono tabular-nums"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px] text-[var(--color-ink-secondary)] font-normal">
            <GlossaryTerm id="ecutrho">ecutrho (Ry)</GlossaryTerm>
          </Label>
          <Input
            type="number"
            value={config.ecutrho}
            onChange={(e) => update({ ecutrho: Math.max(40, Number(e.target.value) || 0) })}
            className="font-mono tabular-nums"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px] text-[var(--color-ink-secondary)] font-normal">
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
                className="font-mono tabular-nums text-center px-1"
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px] text-[var(--color-ink-secondary)] font-normal">
            <GlossaryTerm id="occupations">occupations</GlossaryTerm>
          </Label>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={config.occupations}
              onChange={(e) => update({ occupations: e.target.value as OccupationScheme })}
              className="zurich-field h-9 px-2 text-[12px] font-mono"
            >
              <option value="smearing">smearing</option>
              <option value="fixed">fixed</option>
              <option value="tetrahedra">tetrahedra</option>
            </select>
            {config.occupations === 'smearing' ? (
              <select
                value={config.smearing}
                onChange={(e) => update({ smearing: e.target.value as SmearingType })}
                className="zurich-field h-9 px-2 text-[12px] font-mono"
              >
                <option value="cold">cold</option>
                <option value="gaussian">gauss</option>
                <option value="methfessel-paxton">m-p</option>
              </select>
            ) : (
              <div className="h-9 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] px-2.5 flex items-center text-[12px] font-mono text-[var(--color-ink-muted)]">
                —
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Spin Toggle Row */}
      <div className="flex items-center justify-between px-4 py-3 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)]">
        <Label className="text-[13px] font-medium text-[var(--color-ink-primary)]">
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
      <div className="border-t border-[var(--color-hairline)] pt-3.5">
        <button
          type="button"
          onClick={() => setShowPP((v) => !v)}
          className="w-full flex items-center justify-between text-[12px] font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] transition-colors duration-150"
        >
          <span>Pseudopotentials</span>
          <span className="inline-flex items-center gap-2 text-[var(--color-ink-muted)]">
            <span>SSSP ({structure.elements.join(', ')})</span>
            {showPP ? (
              <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
            )}
          </span>
        </button>

        {showPP && (
          <div className="mt-3 space-y-2">
            {structure.elements.map((el) => {
              const info = getElementSSSP(el);
              return (
                <div key={el} className="flex items-center gap-2">
                  <span className="w-9 text-center py-1 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] text-[var(--color-ink-primary)] font-mono text-[12px] font-semibold shrink-0">
                    {el}
                  </span>
                  <Input
                    value={config.pseudopotentialFiles[el] ?? info.upf}
                    onChange={(e) =>
                      update({
                        pseudopotentialFiles: { ...config.pseudopotentialFiles, [el]: e.target.value },
                      })
                    }
                    className="h-8 font-mono text-[12px]"
                  />
                  <a
                    href={info.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Download ${info.upf}`}
                    className="text-[12px] text-[var(--color-accent)] hover:underline underline-offset-4 shrink-0 font-medium px-1"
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
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-success-soft)] text-[12px] text-[var(--color-success)] font-medium">
          <Check className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span>SSSP physics &amp; QE syntax verified</span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--color-warning)]">
              {actionable.length} check{actionable.length > 1 ? 's' : ''} recommended
            </span>
            {fixable.length > 1 && (
              <button
                type="button"
                onClick={handleFixAll}
                className="text-[12px] font-medium text-[var(--color-accent)] hover:underline underline-offset-4"
              >
                Fix All
              </button>
            )}
          </div>
          {actionable.map((issue) => (
            <div
              key={issue.id}
              className={cn(
                'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] text-[12px]',
                issue.severity === 'error'
                  ? 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
                  : 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {issue.severity === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                )}
                <span className="truncate">{issue.title}</span>
              </div>
              {issue.applyFix && issue.fixLabel && (
                <button
                  type="button"
                  onClick={() => onConfigChange(issue.applyFix!(config))}
                  className="zurich-btn-secondary px-2.5 py-1 text-[11px] font-medium shrink-0"
                >
                  {issue.fixLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Primary Laser Ruby Action */}
      <button
        type="button"
        onClick={onGenerate}
        className="zurich-btn-primary w-full h-11 text-[14px] font-semibold tracking-[-0.01em]"
      >
        Generate QE Input Files
      </button>
    </section>
  );
}
