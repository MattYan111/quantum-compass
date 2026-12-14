import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Check, MessageSquare, RotateCcw } from 'lucide-react';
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
    toast.info('Workflow reset');
  }, []);

  const hasErrors = issues.some((i) => i.severity === 'error');
  const currentMilestone = result ? 5 : bundle ? 4 : hasErrors ? 2 : 3;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-ink-primary)]">
      {/* Locked Global Header + Workflow Progress Bar */}
      <header className="fixed top-0 inset-x-0 z-40">
        <div className="zurich-nav">
          <div className="max-w-[1280px] mx-auto px-6 h-14 flex items-center justify-between gap-6">
            <a
              href="#top"
              className="flex items-center gap-2.5 shrink-0 hover:opacity-85 transition-opacity duration-150"
            >
              <svg
                width="20"
                height="20"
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
              <span className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] whitespace-nowrap">
                Quantum Compass
              </span>
            </a>

            <a
              href="https://www.quantum-espresso.org/Doc/INPUT_PW.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[14px] font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] underline decoration-[1.5px] underline-offset-4 transition-colors duration-150 whitespace-nowrap"
            >
              <span>QE Docs</span>
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.7} />
            </a>
          </div>
        </div>

        {/* Workflow Progress Bar + Reset */}
        <div className="zurich-subnav">
          <div className="max-w-[1280px] mx-auto px-6 h-12 flex items-center justify-between gap-4">
            <nav
              aria-label="Workflow steps"
              className="flex items-center flex-1 min-w-0 overflow-x-auto overflow-y-hidden no-scrollbar"
            >
              {WORKFLOW_STEPS.map((step, idx) => {
                const done = step.id < currentMilestone || (step.id === 5 && Boolean(result));
                const active = step.id === currentMilestone && !done;
                return (
                  <div key={step.id} className="flex items-center flex-1 last:flex-none min-w-fit">
                    <a
                      href={`#${step.targetId}`}
                      className={cn(
                        'flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-control)] border transition-colors duration-150 whitespace-nowrap',
                        active
                          ? 'bg-[var(--color-surface)] border-[var(--color-hairline-strong)] text-[var(--color-ink-primary)] font-semibold'
                          : 'border-transparent hover:bg-[var(--color-surface)] hover:border-[var(--color-hairline-strong)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] font-medium'
                      )}
                    >
                      <span
                        className={cn(
                          'h-5 w-5 rounded-[var(--radius-control)] text-[11px] font-semibold tabular-nums flex items-center justify-center transition-colors duration-150',
                          done
                            ? 'bg-[var(--color-ink-primary)] text-[var(--color-surface)]'
                            : active
                              ? 'bg-[var(--color-accent)] text-[var(--color-accent-foreground)]'
                              : 'border border-[var(--color-hairline-strong)] bg-[var(--color-surface)] text-[var(--color-ink-secondary)]'
                        )}
                      >
                        {done ? <Check className="h-3 w-3" strokeWidth={2.2} /> : step.id}
                      </span>
                      <span className="text-[13px] tracking-[-0.01em]">{step.label}</span>
                    </a>
                    {idx < WORKFLOW_STEPS.length - 1 && (
                      <div
                        className={cn(
                          'h-px flex-1 mx-3 min-w-[16px]',
                          done ? 'bg-[var(--color-hairline-strong)]' : 'bg-[var(--color-hairline)]'
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="pl-4 border-l border-[var(--color-hairline-strong)] shrink-0">
              <button
                type="button"
                onClick={handleResetWorkflow}
                className="zurich-btn-secondary h-8 px-3 text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content (offset below 104px locked header) */}
      <main id="top" className="max-w-[1280px] w-full mx-auto px-6 pt-[132px] pb-24 flex-1 space-y-7">
        {/* Specimen Masthead + Clickable Demos Bar */}
        <section className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="text-[38px] sm:text-[44px] font-bold leading-[1.06] tracking-[-0.03em] text-[var(--color-ink-primary)]">
                {structure.formula}
              </h1>
              <span className="text-[20px] sm:text-[22px] font-semibold leading-[1.25] tracking-[-0.02em] text-[var(--color-ink-secondary)]">
                {structure.name}
              </span>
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
          </div>

          {/* Clickable Reference Demos Bar */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="text-[13px] font-semibold text-[var(--color-ink-secondary)] mr-1">
              Demos
            </span>
            {DEMO_DATASETS.map((demo) => {
              const active = activeDemoId === demo.id;
              return (
                <button
                  key={demo.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectDemo(demo)}
                  className={cn(
                    'h-9 px-4 text-[13px] font-medium inline-flex items-center gap-2 rounded-[var(--radius-control)] border transition-colors duration-150 cursor-pointer',
                    active
                      ? 'bg-[var(--color-ink-primary)] text-[var(--color-surface)] border-[var(--color-ink-primary)]'
                      : 'zurich-btn-secondary'
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                  <span>{demo.title}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Asymmetric 5 : 7 Two-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div id="section-structure" className="scroll-mt-32">
              <StructureStep
                structure={structure}
                cifWarnings={cifWarnings}
                capabilities={capabilities}
                customMpKey={customMpKey}
                onCustomMpKeyChange={setCustomMpKey}
                onStructureSelect={handleStructureSelect}
              />
            </div>
            <div id="section-parameters" className="scroll-mt-32">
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
            <div id="section-generate" className="scroll-mt-32">
              <GenerateStep bundle={bundle} />
            </div>
            <div id="section-analyze" className="scroll-mt-32">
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

      {/* Prominent Fixed Side Assistant Button (Apple Blue) */}
      {!assistantOpen && (
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          aria-expanded={assistantOpen}
          className="zurich-btn-assistant fixed right-6 bottom-6 z-40 h-12 px-5 text-[15px] font-semibold inline-flex items-center gap-2.5 cursor-pointer"
        >
          <MessageSquare className="h-5 w-5" strokeWidth={1.8} />
          <span>Assistant</span>
        </button>
      )}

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
