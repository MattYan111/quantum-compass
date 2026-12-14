import {
  CalculationConfig,
  CrystalStructure,
  GeneratedBundle,
  ParsedQEResult,
  ValidationIssue,
} from '@/core/types';
import { parseCIF, CifParseResult } from '@/core/cifParser';
import { validateCalculationConfig } from '@/core/validator';
import { generateQEBundle, createZipBlob } from '@/core/qeGenerator';
import { parseQEOutputs, QEOutputUploadPayload } from '@/core/qeParser';
import { BackendCapabilities, MPSearchResponse } from '@/core/materialsProject';

export type ReasoningEffort = 'none' | 'low' | 'high' | 'max';

export interface AssistantChatPayload {
  message: string;
  reasoningEffort?: ReasoningEffort;
  history?: { role: 'user' | 'assistant'; content: string }[];
  context?: {
    formula?: string;
    name?: string;
    spaceGroup?: string;
    workflow?: string;
    ecutwfc?: number;
    ecutrho?: number;
    kpoints?: [number, number, number];
    spinPolarized?: boolean;
    warnings?: string[];
    bandGapText?: string;
    fermiEnergyEv?: number | null;
  };
}

export interface AssistantChatResponse {
  mode: 'llm' | 'unconfigured' | 'error';
  reply?: string;
  model?: string;
  reasoningEffort?: ReasoningEffort;
  error?: string;
}

/**
 * Clean async engine interface: core physics runs 100% locally in-browser,
 * while Phase 2 Cloudflare Workers `/api/*` endpoints supply Materials Project search
 * and optional LLM assistance without rewriting UI code.
 */
export interface ScienceEngine {
  readonly mode: 'local-ts' | 'hybrid-worker';
  parseCif(content: string): Promise<CifParseResult>;
  validateConfig(structure: CrystalStructure, config: CalculationConfig): Promise<ValidationIssue[]>;
  generateBundle(structure: CrystalStructure, config: CalculationConfig): Promise<GeneratedBundle>;
  exportZip(bundle: GeneratedBundle): Promise<Blob>;
  parseOutputs(payload: QEOutputUploadPayload): Promise<ParsedQEResult>;
  getCapabilities(): Promise<BackendCapabilities>;
  searchMaterialsProject(query: string, customApiKey?: string): Promise<MPSearchResponse>;
  chatWithAssistant(payload: AssistantChatPayload): Promise<AssistantChatResponse>;
}

class HybridScienceEngine implements ScienceEngine {
  readonly mode = 'hybrid-worker' as const;

  async parseCif(content: string): Promise<CifParseResult> {
    return parseCIF(content);
  }

  async validateConfig(
    structure: CrystalStructure,
    config: CalculationConfig
  ): Promise<ValidationIssue[]> {
    return validateCalculationConfig(structure, config);
  }

  async generateBundle(
    structure: CrystalStructure,
    config: CalculationConfig
  ): Promise<GeneratedBundle> {
    return generateQEBundle(structure, config);
  }

  async exportZip(bundle: GeneratedBundle): Promise<Blob> {
    return createZipBlob(bundle);
  }

  async parseOutputs(payload: QEOutputUploadPayload): Promise<ParsedQEResult> {
    return parseQEOutputs(payload);
  }

  async getCapabilities(): Promise<BackendCapabilities> {
    try {
      const res = await fetch('/api/capabilities', { headers: { Accept: 'application/json' } });
      if (!res.ok) return { mpEnabled: false, llmEnabled: false, llmProvider: null };
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        return { mpEnabled: false, llmEnabled: false, llmProvider: null };
      }
      return (await res.json()) as BackendCapabilities;
    } catch {
      return { mpEnabled: false, llmEnabled: false, llmProvider: null };
    }
  }

  async searchMaterialsProject(query: string, customApiKey?: string): Promise<MPSearchResponse> {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (customApiKey?.trim()) {
        headers['X-MP-API-KEY'] = customApiKey.trim();
      }
      const res = await fetch(`/api/mp/search?q=${encodeURIComponent(query)}&limit=8`, { headers });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        return {
          results: [],
          total: 0,
          source: 'materials_project',
          configured: false,
          error: 'Materials Project proxy (/api/mp/search) requires Cloudflare Workers deployment or wrangler dev.',
        };
      }
      return (await res.json()) as MPSearchResponse;
    } catch (err) {
      return {
        results: [],
        total: 0,
        source: 'materials_project',
        configured: false,
        error: err instanceof Error ? err.message : 'Network error reaching /api/mp/search',
      };
    }
  }

  async chatWithAssistant(payload: AssistantChatPayload): Promise<AssistantChatResponse> {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        return { mode: 'unconfigured' };
      }
      return (await res.json()) as AssistantChatResponse;
    } catch {
      return { mode: 'unconfigured' };
    }
  }
}

export const scienceEngine: ScienceEngine = new HybridScienceEngine();
