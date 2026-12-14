import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, MessageSquare } from 'lucide-react';
import {
  CalculationConfig,
  CrystalStructure,
  DemoDataset,
  GeneratedBundle,
  ParsedQEResult,
  ValidationIssue,
} from '@/core/types';
import { PRESET_STRUCTURES, buildDefaultConfig } from '@/core/presets';
import { DEMO_DATASETS } from '@/core/demos';
import { BackendCapabilities } from '@/core/materialsProject';
import { scienceEngine } from '@/services/engine';
import { AssistantPanel } from '@/components/AssistantPanel';
import { StructureStep } from '@/components/StructureStep';
import { ParametersStep } from '@/components/ParametersStep';
import { GenerateStep } from '@/components/GenerateStep';
import { AnalyzeStep } from '@/components/AnalyzeStep';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const WORKFLOW_STEPS = [
  { id: 1, label: 'Structure', targetId: 'section-structure' },
  { id: 2, label: 'Parameters', targetId: 'section-parameters' },
  { id: 3, label: 'Input Files', targetId: 'section-generate' },
  { id: 4, label: 'Run QE', targetId: 'section-generate' },
  { id: 5, label: 'Plots', targetId: 'section-analyze' },
];

export default function Home() {
  const [structure, setStructure] = useState<CrystalStructure>(PRESET_STRUCTURES.si);
  const [cifWarnings, setCifWarnings] = useState<string[]>([]);
  const [config, setConfig] = useState<CalculationConfig>(() => buildDefaultConfig(PRESET_STRUCTURES.si));
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [bundle, setBundle] = useState<GeneratedBundle | null>(null);
  const [result, setResult] = useState<ParsedQEResult | null>(null);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [customMpKey, setCustomMpKey] = useState('');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [capabilities, setCapabilities] = useState<BackendCapabilities>({
    mpEnabled: false,
    llmEnabled: false,
    llmProvider: null,
  });

  useEffect(() => {
    let cancelled = false;
    scienceEngine.getCapabilities().then((caps) => {
      if (!cancelled) setCapabilities(caps);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAssistantOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let cancelled = false;
    scienceEngine.validateConfig(structure, config).then((list) => {
      if (!cancelled) setIssues(list);
    });
    return () => {
      cancelled = true;
    };
  }, [structure, config]);

  const handleStructureSelect = useCallback((next: CrystalStructure, warnings: string[] = []) => {
    setStructure(next);
    setCifWarnings(warnings);
    setConfig(buildDefaultConfig(next));
    setBundle(null);
    setActiveDemoId(null);
  }, []);

  const handleGenerate = useCallback(async () => {
    const generated = await scienceEngine.generateBundle(structure, config);
    setBundle(generated);
    toast.success(`Generated ${generated.files.length} files for ${structure.formula}`);
  }, [structure, config]);

  const handleApplyConfigPatch = useCallback(
    async (patch: Partial<CalculationConfig>, andGenerate = false) => {
      const next: CalculationConfig = { ...config, ...patch };
      if (patch.spinPolarized && Object.keys(next.startingMagnetization).length === 0) {
        const mags: Record<string, number> = {};
        for (const el of structure.elements) {
          mags[el] = structure.magneticElements?.[el] ?? 0.5;
        }
        next.startingMagnetization = mags;
      }
      setConfig(next);
      if (andGenerate) {
        const generated = await scienceEngine.generateBundle(structure, next);
        setBundle(generated);
      } else {
        setBundle(null);
      }
    },
    [config, structure]
  );

  const handleSelectDemo = useCallback(async (demo: DemoDataset) => {
    const preset = PRESET_STRUCTURES[demo.presetId];
    if (!preset) return;
    const merged: CalculationConfig = { ...buildDefaultConfig(preset), ...demo.configOverrides };
    setStructure(preset);
    setCifWarnings([]);
    setConfig(merged);
    setActiveDemoId(demo.id);
    setBundle(await scienceEngine.generateBundle(preset, merged));
    setResult(demo.result);
    toast.success(`Loaded ${demo.title}`);
  }, []);

  const handleResetWorkflow = useCallback(() => {
    const base = PRESET_STRUCTURES.si;
    setStructure(base);
    setCifWarnings([]);
    setConfig(buildDefaultConfig(base));
    setBundle(null);
    setResult(null);
    setActiveDemoId(null);
    setResetToken((t) => t + 1);
    toast.info('Workflow cleared');
  }, []);

  const activeDemo = useMemo(
    () => DEMO_DATASETS.find((d) => d.id === activeDemoId) ?? null,
    [activeDemoId]
  );

  const hasErrors = issues.some((i) => i.severity === 'error');
  const currentMilestone = result ? 5 : bundle ? 4 : hasErrors ? 2 : 3;

  const specimenNote =
    activeDemo?.highlight ??
    structure.description ??
    'Physically verified Quantum ESPRESSO workflow for crystal structure inspection, SSSP input generation, and electronic band-structure analysis.';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-ink-primary)]">
      {/* Crisp Architectural Global Navigation */}
      <header className="sticky top-0 z-40">
        <div className="zurich-nav">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6">
            <div className="flex items-center gap-2 shrink-0">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="text-[var(--color-ink-primary)]"
              >
                <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" />
                <ellipse
                  cx="12"
                  cy="12"
                  rx="9.25"
                  ry="3.6"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  transform="rotate(-32 12 12)"
                />
                <circle cx="12" cy="12" r="1.9" fill="var(--color-accent)" />
              </svg>
              <span className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] whitespace-nowrap">
                Quantum Compass
              </span>
            </div>

            <nav
              aria-label="Reference Calculations"
              className="flex items-center gap-3 sm:gap-5 h-14 overflow-x-auto overflow-y-hidden no-scrollbar sm:overflow-visible"
            >
              <span className="text-[12px] text-[var(--color-ink-muted)] hidden md:inline whitespace-nowrap">
                QE Demos
              </span>
              <div role="tablist" aria-label="Reference Calculations" className="flex items-center gap-3 sm:gap-5 h-14">
                {DEMO_DATASETS.map((demo) => {
                  const active = activeDemoId === demo.id;
                  return (
                    <button
                      key={demo.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-active={active}
                      onClick={() => handleSelectDemo(demo)}
                      className="zurich-tab h-14 text-[12px] sm:text-[13px] font-medium whitespace-nowrap"
                    >
                      {demo.title}
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="flex items-center gap-3 sm:gap-4 text-[12px] sm:text-[13px] shrink-0">
              <button
                type="button"
                onClick={() => setAssistantOpen((v) => !v)}
                aria-expanded={assistantOpen}
                title="Open Assistant (⌘K)"
                className={cn(
                  'h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-[12px] font-medium',
                  assistantOpen ? 'zurich-btn-primary' : 'zurich-btn-secondary'
                )}
              >
                <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span className="hidden sm:inline">Assistant</span>
              </button>
              <button
                type="button"
                onClick={handleResetWorkflow}
                className="text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] transition-colors duration-150 font-medium"
                title="Clear files, plots, and reset workflow"
              >
                Reset
              </button>
              <a
                href="https://www.quantum-espresso.org/Doc/INPUT_PW.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--color-accent)] hover:underline underline-offset-4 hidden md:inline font-medium"
              >
                QE Docs
              </a>
            </div>
          </div>
        </div>

        {/* Interactive Workflow Navigation Strip */}
        <div className="zurich-subnav">
          <div className="max-w-[1280px] mx-auto px-6 h-10 flex items-center justify-between gap-4 overflow-x-auto overflow-y-hidden no-scrollbar">
            {WORKFLOW_STEPS.map((step, idx) => {
              const done = step.id < currentMilestone || (step.id === 5 && Boolean(result));
              const active = step.id === currentMilestone && !done;
              return (
                <div key={step.id} className="flex items-center flex-1 last:flex-none min-w-fit">
                  <a href={`#${step.targetId}`} className="flex items-center gap-2 group py-1">
                    <span
                      className={cn(
                        'h-4 w-4 rounded-[var(--radius-control)] text-[10px] font-semibold tabular-nums flex items-center justify-center transition-colors duration-150',
                        done
                          ? 'bg-[var(--color-ink-primary)] text-[var(--color-surface)]'
                          : active
                            ? 'bg-[var(--color-accent)] text-[var(--color-accent-foreground)]'
                            : 'border border-[var(--color-hairline-strong)] bg-[var(--color-surface)] text-[var(--color-ink-muted)]'
                      )}
                    >
                      {done ? <Check className="h-2.5 w-2.5" strokeWidth={2.2} /> : step.id}
                    </span>
                    <span
                      className={cn(
                        'text-[12px] tracking-[-0.01em] whitespace-nowrap transition-colors duration-150',
                        active
                          ? 'text-[var(--color-ink-primary)] font-semibold'
                          : done
                            ? 'text-[var(--color-ink-primary)] font-medium'
                            : 'text-[var(--color-ink-muted)] group-hover:text-[var(--color-ink-primary)]'
                      )}
                    >
                      {step.label}
                    </span>
                  </a>
                  {idx < WORKFLOW_STEPS.length - 1 && (
                    <div
                      className={cn(
                        'h-px flex-1 mx-4 min-w-[20px]',
                        done ? 'bg-[var(--color-hairline-strong)]' : 'bg-[var(--color-hairline)]'
                      )}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1280px] w-full mx-auto px-6 pt-8 pb-14 flex-1 space-y-8">
        {/* Typographic Specimen Masthead (Scale Contrast Directly on Alabaster Canvas) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="text-[36px] sm:text-[44px] font-bold leading-[1.06] tracking-[-0.03em] text-[var(--color-ink-primary)]">
                {structure.formula}
              </h1>
              <span className="text-[20px] sm:text-[22px] font-semibold leading-[1.25] tracking-[-0.02em] text-[var(--color-ink-secondary)]">
                {structure.name}
              </span>
            </div>
            <p className="font-serif text-[15px] leading-[1.68] text-[var(--color-ink-secondary)] max-w-[60ch]">
              {specimenNote}
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-5 lg:justify-items-end">
            <div className="lg:text-right">
              <div className="text-[12px] text-[var(--color-ink-muted)]">Space Group</div>
              <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--color-ink-primary)] mt-0.5">
                {structure.spaceGroup}
              </div>
            </div>

            <div className="lg:text-right">
              <div className="text-[12px] text-[var(--color-ink-muted)]">Primitive Cell</div>
              <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--color-ink-primary)] mt-0.5">
                {structure.sites.length} atom{structure.sites.length > 1 ? 's' : ''}
              </div>
            </div>

            <div className="lg:text-right">
              <div className="text-[12px] text-[var(--color-ink-muted)]">
                {result?.bandGap ? 'Band Gap' : 'Cutoffs (Ry)'}
              </div>
              <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--color-accent)] mt-0.5">
                {result?.bandGap
                  ? result.bandGap.isMetal
                    ? 'Metal'
                    : `${result.bandGap.value.toFixed(3)} eV`
                  : `${config.ecutwfc} / ${config.ecutrho}`}
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric 5 : 7 Two-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div id="section-structure" className="scroll-mt-28">
              <StructureStep
                structure={structure}
                cifWarnings={cifWarnings}
                capabilities={capabilities}
                customMpKey={customMpKey}
                onCustomMpKeyChange={setCustomMpKey}
                onStructureSelect={handleStructureSelect}
              />
            </div>
            <div id="section-parameters" className="scroll-mt-28">
              <ParametersStep
                structure={structure}
                config={config}
                issues={issues}
                onConfigChange={(next) => {
                  setConfig(next);
                  setBundle(null);
                }}
                onGenerate={handleGenerate}
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div id="section-generate" className="scroll-mt-28">
              <GenerateStep bundle={bundle} />
            </div>
            <div id="section-analyze" className="scroll-mt-28">
              <AnalyzeStep
                result={result}
                resetToken={resetToken}
                onResultLoaded={(next) => {
                  setResult(next);
                  if (!next) setActiveDemoId(null);
                }}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Optional Right-Side Assistant Drawer */}
      <AssistantPanel
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        structure={structure}
        config={config}
        issues={issues}
        result={result}
        capabilities={capabilities}
        customMpKey={customMpKey}
        onStructureSelect={handleStructureSelect}
        onApplyConfigPatch={handleApplyConfigPatch}
      />
    </div>
  );
}
