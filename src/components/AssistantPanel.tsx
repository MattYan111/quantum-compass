import { FormEvent, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, ChevronUp, Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  CalculationConfig,
  CrystalStructure,
  ParsedQEResult,
  ValidationIssue,
} from '@/core/types';
import { BackendCapabilities, MPMaterialSummary } from '@/core/materialsProject';
import { ChatTurn, parseAssistantPrompt } from '@/core/assistant';
import { scienceEngine } from '@/services/engine';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface AssistantPanelProps {
  structure: CrystalStructure;
  config: CalculationConfig;
  issues: ValidationIssue[];
  result: ParsedQEResult | null;
  capabilities: BackendCapabilities;
  customMpKey: string;
  onStructureSelect: (structure: CrystalStructure, warnings?: string[]) => void;
  onApplyConfigPatch: (patch: Partial<CalculationConfig>, andGenerate?: boolean) => void;
}

const QUICK_PROMPTS = [
  'Search TiO2 on Materials Project',
  'bands ecutwfc=60 k-grid 12x12x12',
  'Load Graphene 2D',
  'Why does SCF fail to converge?',
];

export function AssistantPanel({
  structure,
  config,
  issues,
  result,
  capabilities,
  customMpKey,
  onStructureSelect,
  onApplyConfigPatch,
}: AssistantPanelProps) {
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
  };

  const runPrompt = async (rawPrompt: string) => {
    const text = rawPrompt.trim();
    if (!text || busy) return;

    setInput('');
    setExpanded(true);
    setBusy(true);

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    scrollToBottom();

    try {
      const local = parseAssistantPrompt(text, structure, config);

      let mpResults: MPMaterialSummary[] | undefined;
      let mpError: string | undefined;
      if (local.mpSearchQuery) {
        const res = await scienceEngine.searchMaterialsProject(local.mpSearchQuery, customMpKey);
        if (res.results.length > 0) {
          mpResults = res.results.slice(0, 5);
        } else if (res.error) {
          mpError = res.error;
        } else {
          mpError = `No Materials Project entries found for "${local.mpSearchQuery}".`;
        }
      }

      let llmReply: string | undefined;
      let llmModel: string | undefined;

      if (capabilities.llmEnabled && local.shouldEscalateToLLM) {
        const chatRes = await scienceEngine.chatWithAssistant({
          message: text,
          history: turns.slice(-6).map((t) => ({ role: t.role, content: t.content })),
          context: {
            formula: structure.formula,
            name: structure.name,
            spaceGroup: structure.spaceGroup,
            workflow: config.workflow,
            ecutwfc: config.ecutwfc,
            ecutrho: config.ecutrho,
            kpoints: config.kpoints,
            spinPolarized: config.spinPolarized,
            warnings: [
              ...issues.filter((i) => i.severity !== 'info').map((i) => i.title),
              ...(result?.warnings ?? []),
            ],
            bandGapText: result?.bandGap
              ? result.bandGap.isMetal
                ? 'Metal'
                : `${result.bandGap.value.toFixed(3)} eV (${result.bandGap.isDirect ? 'Direct' : 'Indirect'})`
              : undefined,
            fermiEnergyEv: result?.fermiEnergyEv,
          },
        });
        if (chatRes.mode === 'llm' && chatRes.reply) {
          llmReply = chatRes.reply;
          llmModel = chatRes.model;
        }
      }

      let content = llmReply || local.reply;
      if (!llmReply && mpResults && mpResults.length > 0) {
        content = `Found ${mpResults.length} Materials Project candidate${mpResults.length > 1 ? 's' : ''} for "${local.mpSearchQuery}" sorted by thermodynamic stability (Ehull). Select one below to inspect in 3D.`;
        if (local.patchSummary && local.patchSummary.length > 0) {
          content += ` Also extracted ${local.patchSummary.length} parameter update${local.patchSummary.length > 1 ? 's' : ''}.`;
        }
      } else if (!llmReply && mpError && !local.matchedPreset && !local.configPatch) {
        content = mpError;
      }

      const source: ChatTurn['source'] = llmReply
        ? mpResults || local.configPatch
          ? 'hybrid'
          : 'llm'
        : mpResults
          ? 'mp'
          : 'regex';

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        content,
        source,
        model: llmModel,
        presetSuggestion: local.matchedPreset,
        mpResults,
        mpError: mpResults ? undefined : mpError,
        configPatch: local.configPatch,
        patchSummary: local.patchSummary,
      };

      setTurns((prev) => [...prev, assistantTurn]);
      scrollToBottom();
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runPrompt(input);
  };

  const handleLoadStructureFromTurn = (turnId: string, nextStructure: CrystalStructure) => {
    onStructureSelect(nextStructure, []);
    setTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, appliedPresetId: nextStructure.id } : t))
    );
    toast.success(`Loaded ${nextStructure.formula} (${nextStructure.spaceGroup})`);
  };

  const handleApplyPatchFromTurn = (
    turnId: string,
    patch: Partial<CalculationConfig>,
    andGenerate = false
  ) => {
    onApplyConfigPatch(patch, andGenerate);
    setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, appliedPatch: true } : t)));
    toast.success(andGenerate ? 'Applied parameters and generated input files' : 'Applied parameter updates');
  };

  return (
    <section aria-label="Command and Assistant" className="specimen-plate p-4 sm:p-5 space-y-3.5">
      {/* Top Bar: Title + Runtime Capabilities + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--color-ink-primary)]">
            Assistant
          </h2>
          <div className="flex items-center gap-3 text-[12px] text-[var(--color-ink-muted)]">
            <span className="text-[var(--color-ink-secondary)]">Regex Ready</span>
            <span className={capabilities.mpEnabled || customMpKey ? 'text-[var(--color-success)] font-medium' : ''}>
              {capabilities.mpEnabled || customMpKey ? 'Materials Project Connected' : 'MP Key Optional'}
            </span>
            <span className={capabilities.llmEnabled ? 'text-[var(--color-accent)] font-medium' : ''}>
              {capabilities.llmEnabled ? `LLM (${capabilities.llmProvider})` : 'LLM Unconfigured'}
            </span>
          </div>
        </div>

        {turns.length > 0 && (
          <div className="flex items-center gap-3 text-[12px]">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] font-medium transition-colors duration-150"
            >
              <span>{expanded ? 'Hide Log' : `Show Log (${turns.length})`}</span>
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTurns([])}
              className="inline-flex items-center gap-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink-primary)] transition-colors duration-150"
              title="Clear conversation"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Clear</span>
            </button>
          </div>
        )}
      </div>

      {/* Prompt Input Row */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="h-4 w-4 text-[var(--color-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Search Materials Project (TiO2, mp-149), set params ("bands ecutwfc=60 k-grid 12x12x12"), or ask QE physics...'
            className="zurich-field w-full h-10 pl-9 pr-3 text-[13px] placeholder:text-[var(--color-ink-muted)]"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="zurich-btn-primary h-10 px-4 text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          ) : (
            <ArrowUp className="h-4 w-4" strokeWidth={1.7} />
          )}
          <span>Send</span>
        </button>
      </form>

      {/* Quiet Quick Prompts (shown when conversation is empty) */}
      {turns.length === 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => runPrompt(q)}
              className="zurich-btn-recessed px-2.5 py-1 text-[12px] font-medium"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Expandable Conversation Log */}
      {turns.length > 0 && expanded && (
        <div
          ref={scrollRef}
          className="border-t border-[var(--color-hairline)] pt-4 space-y-4 max-h-80 overflow-y-auto pr-1"
        >
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={cn(
                'space-y-2.5',
                turn.role === 'user' ? 'bg-[var(--color-surface-recessed)] px-3.5 py-2.5 rounded-[var(--radius-control)]' : ''
              )}
            >
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span
                  className={cn(
                    'font-semibold',
                    turn.role === 'user' ? 'text-[var(--color-ink-primary)]' : 'text-[var(--color-accent)]'
                  )}
                >
                  {turn.role === 'user' ? 'You' : 'Quantum Compass'}
                </span>
                {turn.role === 'assistant' && turn.source && (
                  <span className="font-mono text-[var(--color-ink-muted)]">
                    {turn.model || (turn.source === 'mp' ? 'Materials Project' : turn.source === 'regex' ? 'Local Regex' : 'Hybrid')}
                  </span>
                )}
              </div>

              <p
                className={cn(
                  'whitespace-pre-wrap',
                  turn.role === 'user'
                    ? 'text-[13px] text-[var(--color-ink-primary)] leading-relaxed'
                    : 'font-serif text-[14px] text-[var(--color-ink-primary)] leading-[1.68]'
                )}
              >
                {turn.content}
              </p>

              {/* Built-in Preset Action */}
              {turn.presetSuggestion && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)]">
                  <div className="text-[12px] tabular-nums">
                    <span className="font-semibold text-[var(--color-ink-primary)]">
                      {turn.presetSuggestion.formula}
                    </span>
                    <span className="text-[var(--color-ink-secondary)] ml-2">
                      {turn.presetSuggestion.name}
                    </span>
                    <span className="text-[var(--color-ink-muted)] ml-2 font-mono">
                      {turn.presetSuggestion.spaceGroup}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadStructureFromTurn(turn.id, turn.presetSuggestion!)}
                    className={cn(
                      'h-7 px-3 text-[12px] font-medium inline-flex items-center gap-1',
                      turn.appliedPresetId === turn.presetSuggestion.id
                        ? 'zurich-btn-secondary text-[var(--color-success)]'
                        : 'zurich-btn-primary'
                    )}
                  >
                    {turn.appliedPresetId === turn.presetSuggestion.id && (
                      <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                    )}
                    {turn.appliedPresetId === turn.presetSuggestion.id ? 'Loaded' : 'Load Preset'}
                  </button>
                </div>
              )}

              {/* Live Materials Project Candidates */}
              {turn.mpResults && turn.mpResults.length > 0 && (
                <div className="space-y-1.5">
                  {turn.mpResults.map((item) => {
                    const loaded = turn.appliedPresetId === item.materialId;
                    return (
                      <div
                        key={item.materialId}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)]"
                      >
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[12px] tabular-nums">
                          <span className="font-semibold text-[var(--color-ink-primary)]">{item.formula}</span>
                          <span className="font-mono text-[var(--color-accent)]">{item.materialId}</span>
                          <span className="text-[var(--color-ink-secondary)]">{item.spaceGroup}</span>
                          <span className="text-[var(--color-ink-muted)]">
                            {item.isMetal
                              ? 'Metal'
                              : item.bandGapEv !== null
                                ? `Eg ${item.bandGapEv.toFixed(2)} eV`
                                : ''}
                          </span>
                          {item.energyAboveHullEv !== null && (
                            <span className="text-[var(--color-ink-muted)]">
                              Ehull {item.energyAboveHullEv.toFixed(3)} eV
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLoadStructureFromTurn(turn.id, item.structure)}
                          className={cn(
                            'h-7 px-3 text-[12px] font-medium inline-flex items-center gap-1 shrink-0',
                            loaded ? 'zurich-btn-secondary text-[var(--color-success)]' : 'zurich-btn-primary'
                          )}
                        >
                          {loaded && <Check className="h-3.5 w-3.5" strokeWidth={1.8} />}
                          {loaded ? 'Loaded' : 'Load'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Regex Parameter Patch Action */}
              {turn.configPatch && turn.patchSummary && turn.patchSummary.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] tabular-nums">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
                    {turn.patchSummary.map((item) => (
                      <span key={item.label} className="font-mono">
                        <span className="text-[var(--color-ink-muted)]">{item.label} </span>
                        <span className="font-semibold text-[var(--color-ink-primary)]">{item.value}</span>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApplyPatchFromTurn(turn.id, turn.configPatch!, false)}
                      className={cn(
                        'h-7 px-3 text-[12px] font-medium inline-flex items-center gap-1',
                        turn.appliedPatch ? 'zurich-btn-secondary text-[var(--color-success)]' : 'zurich-btn-primary'
                      )}
                    >
                      {turn.appliedPatch && <Check className="h-3.5 w-3.5" strokeWidth={1.8} />}
                      {turn.appliedPatch ? 'Applied' : 'Apply Parameters'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
