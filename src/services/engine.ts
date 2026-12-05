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

/**
 * Clean async engine interface so Phase 1 runs 100% locally in-browser (Cloudflare Workers Static Assets),
 * while Phase 2 (Cloudflare Workers `/api/*` endpoints for Materials Project + AI diagnostics) and Phase 3
 * (optional Python FastAPI + pymatgen/seekpath backend) drop in without rewriting UI code.
 */
export interface ScienceEngine {
  readonly mode: 'local-ts' | 'remote-api';
  parseCif(content: string): Promise<CifParseResult>;
  validateConfig(structure: CrystalStructure, config: CalculationConfig): Promise<ValidationIssue[]>;
  generateBundle(structure: CrystalStructure, config: CalculationConfig): Promise<GeneratedBundle>;
  exportZip(bundle: GeneratedBundle): Promise<Blob>;
  parseOutputs(payload: QEOutputUploadPayload): Promise<ParsedQEResult>;
}

class LocalScienceEngine implements ScienceEngine {
  readonly mode = 'local-ts' as const;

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
}

export const scienceEngine: ScienceEngine = new LocalScienceEngine();
