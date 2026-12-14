import { FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Loader2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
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
  open: boolean;
  onClose: () => void;
  structure: CrystalStructure;
  config: CalculationConfig;
  issues: ValidationIssue[];
  result: ParsedQEResult | null;
  capabilities: BackendCapabilities;
  customMpKey: string;
  onStructureSelect: (structure: CrystalStructure, warnings?: string[]) => void;
  onApplyConfigPatch: (patch: Partial<CalculationConfig>, andGenerate?: boolean) => void;
}

const STARTER_PROMPTS = [
  'Search TiO2 on Materials Project',
  'bands ecutwfc=60 k-grid 12x12x12',
  'Load Graphene 2D',
  'Why does SCF fail to converge?',
];

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-sans text-[13px] font-semibold text-[var(--color-ink-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] px-1 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] text-[var(--color-ink-primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedReply({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  return (
    <div className="space-y-2.5 font-serif text-[14px] leading-[1.7] text-[var(--color-ink-primary)]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        const isList = lines.every((l) => /^\s*(?:[-*]|\d+\.)\s+/.test(l));
        if (isList) {
          return (
            <ul key={bIdx} className="list-disc pl-5 space-y-1">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineMarkdown(line.replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bIdx} className="whitespace-pre-wrap">
            {renderInlineMarkdown(block)}
          </p>
        );
      })}
    </div>
  );
}

export function AssistantPanel({
  open,
  onClose,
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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

      // Tier 2: Materials Project structured lookup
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

      // Tier 3: DeepSeek Flash (or configured LLM) for natural questions & troubleshooting
      let llmReply: string | undefined;
      let llmModel: string | undefined;
      let llmError: string | undefined;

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
        } else if (chatRes.mode === 'error' && chatRes.error) {
          llmError = chatRes.error;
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
        mpError: llmError || (mpResults ? undefined : mpError),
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

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      runPrompt(input);
    }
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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Assistant">
      {/* Quiet Scrim (click outside to close, zero blur) */}
      <button
        type="button"
        aria-label="Close assistant"
        onClick={onClose}
        className="flex-1 bg-black/15 cursor-default"
      />

      {/* Right-hand Zürich Specimen Chat Drawer */}
      <aside className="w-full sm:w-[420px] max-w-full h-full bg-[var(--color-surface)] border-l border-[var(--color-hairline-strong)] flex flex-col">
        {/* Unified 20px Header */}
        <div className="h-14 px-6 border-b border-[var(--color-hairline)] flex items-center justify-between gap-3 shrink-0">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] leading-tight">
            Assistant
          </h2>

          <div className="flex items-center gap-2">
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => setTurns([])}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="zurich-icon-box rounded-[var(--radius-control)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-recessed)] transition-colors duration-150"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close assistant"
              className="zurich-icon-box rounded-[var(--radius-control)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-recessed)] transition-colors duration-150"
            >
              <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Scrollable Chat Thread */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {turns.length === 0 ? (
            <div className="space-y-6 pt-2">
              <p className="font-serif text-[14px] leading-[1.7] text-[var(--color-ink-secondary)]">
                Search Materials Project structures, apply Quantum ESPRESSO parameter commands, or ask physics and convergence questions about your active crystal ({structure.formula}).
              </p>

              <div className="space-y-2">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => runPrompt(q)}
                    className="w-full text-left px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] hover:bg-[var(--color-surface-hover)] text-[13px] text-[var(--color-ink-primary)] transition-colors duration-150"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {turns.map((turn) =>
                turn.role === 'user' ? (
                  <div key={turn.id} className="flex justify-end">
                    <div className="max-w-[85%] px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-ink-primary)] text-[var(--color-surface)] text-[13px] leading-relaxed whitespace-pre-wrap">
                      {turn.content}
                    </div>
                  </div>
                ) : (
                  <div key={turn.id} className="space-y-3">
                    <FormattedReply text={turn.content} />

                    {turn.mpError && turn.mpError !== turn.content && (
                      <div className="rounded-[var(--radius-control)] bg-[var(--color-warning-soft)] px-3 py-2 text-[12px] text-[var(--color-warning)] flex items-start gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" strokeWidth={1.5} />
                        <span className="leading-relaxed">{turn.mpError}</span>
                      </div>
                    )}

                    {/* Built-in Preset Action */}
                    {turn.presetSuggestion && (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)]">
                        <div className="min-w-0 text-[12px] tabular-nums">
                          <div className="font-semibold text-[var(--color-ink-primary)] truncate">
                            {turn.presetSuggestion.formula} {turn.presetSuggestion.name}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--color-ink-muted)]">
                            {turn.presetSuggestion.spaceGroup}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLoadStructureFromTurn(turn.id, turn.presetSuggestion!)}
                          className={cn(
                            'h-7 px-3 text-[12px] font-medium inline-flex items-center gap-1 shrink-0',
                            turn.appliedPresetId === turn.presetSuggestion.id
                              ? 'zurich-btn-secondary text-[var(--color-success)]'
                              : 'zurich-btn-primary'
                          )}
                        >
                          {turn.appliedPresetId === turn.presetSuggestion.id && (
                            <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                          )}
                          {turn.appliedPresetId === turn.presetSuggestion.id ? 'Loaded' : 'Load'}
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
                              className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)]"
                            >
                              <div className="min-w-0 text-[12px] tabular-nums space-y-0.5">
                                <div className="flex items-baseline gap-2">
                                  <span className="font-semibold text-[var(--color-ink-primary)]">{item.formula}</span>
                                  <span className="font-mono text-[11px] text-[var(--color-accent)]">
                                    {item.materialId}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2.5 text-[11px] text-[var(--color-ink-muted)]">
                                  <span>{item.spaceGroup}</span>
                                  <span>
                                    {item.isMetal
                                      ? 'Metal'
                                      : item.bandGapEv !== null
                                        ? `Eg ${item.bandGapEv.toFixed(2)} eV`
                                        : ''}
                                  </span>
                                  {item.energyAboveHullEv !== null && (
                                    <span>Ehull {item.energyAboveHullEv.toFixed(3)} eV</span>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleLoadStructureFromTurn(turn.id, item.structure)}
                                className={cn(
                                  'h-7 px-2.5 text-[11px] font-medium inline-flex items-center gap-1 shrink-0',
                                  loaded ? 'zurich-btn-secondary text-[var(--color-success)]' : 'zurich-btn-primary'
                                )}
                              >
                                {loaded && <Check className="h-3 w-3" strokeWidth={1.8} />}
                                {loaded ? 'Loaded' : 'Load'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Regex Parameter Patch Action */}
                    {turn.configPatch && turn.patchSummary && turn.patchSummary.length > 0 && (
                      <div className="px-3.5 py-3 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)] space-y-2.5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums">
                          <SlidersHorizontal
                            className="h-3.5 w-3.5 text-[var(--color-ink-secondary)] shrink-0"
                            strokeWidth={1.5}
                          />
                          {turn.patchSummary.map((item) => (
                            <span key={item.label} className="font-mono">
                              <span className="text-[var(--color-ink-muted)]">{item.label} </span>
                              <span className="font-semibold text-[var(--color-ink-primary)]">{item.value}</span>
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyPatchFromTurn(turn.id, turn.configPatch!, false)}
                          className={cn(
                            'w-full h-8 text-[12px] font-medium inline-flex items-center justify-center gap-1.5',
                            turn.appliedPatch ? 'zurich-btn-secondary text-[var(--color-success)]' : 'zurich-btn-primary'
                          )}
                        >
                          {turn.appliedPatch && <Check className="h-3.5 w-3.5" strokeWidth={1.8} />}
                          {turn.appliedPatch ? 'Applied to Parameters' : 'Apply Parameters'}
                        </button>
                      </div>
                    )}
                  </div>
                )
              )}

              {busy && (
                <div className="flex items-center gap-2 text-[13px] text-[var(--color-ink-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" strokeWidth={1.5} />
                  <span>Thinking…</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Docked Chat Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[var(--color-hairline)] p-4 bg-[var(--color-surface)] shrink-0 space-y-2.5"
        >
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='Ask QE physics, search TiO2 / mp-149, or type "bands ecutwfc=60"...'
            className="zurich-field w-full px-3 py-2 text-[13px] leading-relaxed resize-none placeholder:text-[var(--color-ink-muted)]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--color-ink-muted)]">Enter to send</span>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="zurich-btn-primary h-8 px-3.5 text-[12px] font-semibold inline-flex items-center gap-1.5"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
              ) : (
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
              <span>Send</span>
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
