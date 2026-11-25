import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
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
import { scienceEngine } from '@/services/engine';
import { StructureStep } from '@/components/StructureStep';
import { ParametersStep } from '@/components/ParametersStep';
import { GenerateStep } from '@/components/GenerateStep';
import { AnalyzeStep } from '@/components/AnalyzeStep';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const PROGRESS_STEPS = [
  { id: 1, label: 'Structure' },
  { id: 2, label: 'Parameters' },
  { id: 3, label: 'Input Files' },
  { id: 4, label: 'Run QE' },
  { id: 5, label: 'Plots' },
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

  const hasErrors = issues.some((i) => i.severity === 'error');
  const currentMilestone = result ? 5 : bundle ? 4 : hasErrors ? 2 : 3;

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f5f7] text-[#1d1d1f]">
      {/* Apple-style Frosted Global Navigation */}
      <header className="sticky top-0 z-40 apple-nav">
        <div className="max-w-[1280px] mx-auto px-6 h-[52px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-[#1d1d1f]">
              <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.6" />
              <ellipse cx="12" cy="12" rx="9.25" ry="3.75" stroke="currentColor" strokeWidth="1.4" transform="rotate(-32 12 12)" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
            </svg>
            <h1 className="text-[15px] font-semibold tracking-[-0.022em] text-[#1d1d1f]">
              Quantum Compass
            </h1>
          </div>

          <nav aria-label="Reference Calculations" className="flex items-center gap-1">
            <span className="text-[12px] text-[#86868b] mr-1.5 hidden sm:inline">QE Demos</span>
            <div className="apple-segment">
              {DEMO_DATASETS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  data-active={activeDemoId === demo.id}
                  onClick={() => handleSelectDemo(demo)}
                  className="apple-segment-btn"
                >
                  {demo.title}
                </button>
              ))}
            </div>
          </nav>

          <div className="flex items-center gap-4 text-[12px]">
            <button
              type="button"
              onClick={handleResetWorkflow}
              className="text-[#6e6e73] hover:text-[#1d1d1f] transition-colors font-medium"
              title="Clear files, plots, and reset workflow"
            >
              Reset
            </button>
            <a
              href="https://www.quantum-espresso.org/Doc/INPUT_PW.html"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0071e3] hover:underline hidden sm:inline font-medium"
            >
              QE Docs
            </a>
          </div>
        </div>

        {/* Quiet Hairline Step Indicator */}
        <div className="border-t border-black/[0.06] bg-[#fbfbfd]/80">
          <div className="max-w-[1280px] mx-auto px-6 h-9 flex items-center justify-between gap-3 overflow-x-auto">
            {PROGRESS_STEPS.map((step, idx) => {
              const done = step.id < currentMilestone || (step.id === 5 && Boolean(result));
              const active = step.id === currentMilestone && !done;
              return (
                <div key={step.id} className="flex items-center flex-1 last:flex-none min-w-fit">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        'h-4 w-4 rounded-full text-[10px] font-medium flex items-center justify-center transition-colors',
                        done
                          ? 'bg-[#1d1d1f] text-white'
                          : active
                            ? 'bg-[#0071e3] text-white'
                            : 'bg-[#e8e8ed] text-[#86868b]'
                      )}
                    >
                      {done ? <Check className="h-2.5 w-2.5 stroke-[2.5]" /> : step.id}
                    </span>
                    <span
                      className={cn(
                        'text-[12px] tracking-[-0.01em] whitespace-nowrap',
                        active
                          ? 'text-[#1d1d1f] font-semibold'
                          : done
                            ? 'text-[#1d1d1f] font-medium'
                            : 'text-[#86868b]'
                      )}
                    >
                      {step.label}
                    </span>
                  </div>
                  {idx < PROGRESS_STEPS.length - 1 && (
                    <div
                      className={cn(
                        'h-px flex-1 mx-4 min-w-[20px]',
                        done ? 'bg-black/20' : 'bg-black/[0.07]'
                      )}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Generous Two-Column Workspace */}
      <main className="max-w-[1280px] w-full mx-auto px-6 py-8 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 items-start">
          <div className="space-y-6">
            <div className="text-[12px] font-semibold tracking-[-0.01em] text-[#6e6e73] px-1">
              Input
            </div>
            <StructureStep
              structure={structure}
              cifWarnings={cifWarnings}
              onStructureSelect={handleStructureSelect}
            />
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

          <div className="space-y-6">
            <div className="text-[12px] font-semibold tracking-[-0.01em] text-[#6e6e73] px-1">
              Output
            </div>
            <GenerateStep bundle={bundle} />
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
      </main>
    </div>
  );
}
