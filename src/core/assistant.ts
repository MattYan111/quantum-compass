import {
  CalculationConfig,
  CrystalStructure,
  OccupationScheme,
  SmearingType,
  WorkflowType,
} from './types';
import { PRESET_LIST, PRESET_STRUCTURES, PrecisionTier, applyPrecisionTier } from './presets';
import { GLOSSARY } from './glossary';
import { MPMaterialSummary } from './materialsProject';

export interface ConfigPatchItem {
  label: string;
  value: string;
}

export interface AssistantLocalAnalysis {
  reply: string;
  matchedPreset?: CrystalStructure;
  mpSearchQuery?: string;
  configPatch?: Partial<CalculationConfig>;
  patchSummary?: ConfigPatchItem[];
  triggerGenerate?: boolean;
  shouldEscalateToLLM: boolean;
  tags: string[];
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'regex' | 'mp' | 'llm' | 'hybrid';
  model?: string;
  presetSuggestion?: CrystalStructure;
  mpResults?: MPMaterialSummary[];
  mpError?: string;
  configPatch?: Partial<CalculationConfig>;
  patchSummary?: ConfigPatchItem[];
  appliedPresetId?: string;
  appliedPatch?: boolean;
}

const PRESET_ALIASES: { id: string; patterns: RegExp[] }[] = [
  { id: 'si', patterns: [/\bsilicon\b/i, /\bSi\b/, /硅(?!酸|碳)/] },
  { id: 'gaas', patterns: [/\bgaas\b/i, /gallium\s*arsenide/i, /砷化镓/] },
  { id: 'diamond', patterns: [/\bdiamond\b/i, /金刚石/] },
  { id: 'fe', patterns: [/\biron\b/i, /\bbcc\s*fe\b/i, /\bFe\b/, /铁(?!电|氧)/] },
  { id: 'ni', patterns: [/\bnickel\b/i, /\bNi\b/, /镍/] },
  { id: 'cu', patterns: [/\bcopper\b/i, /\bCu\b/, /铜/] },
  { id: 'al', patterns: [/\balumin(?:um|ium)\b/i, /\bAl\b/, /铝/] },
  { id: 'au', patterns: [/\bgold\b/i, /\bAu\b/, /金(?!刚)/] },
  { id: 'nacl', patterns: [/\bnacl\b/i, /sodium\s*chloride/i, /氯化钠|食盐/] },
  { id: 'mgo', patterns: [/\bmgo\b/i, /magnesium\s*oxide/i, /氧化镁/] },
  { id: 'graphene', patterns: [/\bgraphene\b/i, /石墨烯/] },
  { id: 'hbn', patterns: [/\bh-?bn\b/i, /hexagonal\s*bn/i, /boron\s*nitride/i, /氮化硼/] },
  { id: 'mos2', patterns: [/\bmos2\b/i, /molybdenum\s*disulfide/i, /二硫化钼/] },
];

const VALID_ELEMENTS = new Set([
  'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
  'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca',
  'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn',
  'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr',
  'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn',
  'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd',
  'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb',
  'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg',
  'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th',
  'Pa', 'U', 'Np', 'Pu',
]);

const NON_FORMULA_WORDS = new Set([
  'SCF', 'DOS', 'PDOS', 'PBE', 'PAW', 'QE', 'DFT', 'CIF', 'UPF', 'HPC',
  'LLM', 'API', 'MP', 'VBM', 'CBM', 'SVG', 'PNG', 'ZIP', 'JSON', 'CSS',
  'FCC', 'BCC', 'HCP', 'Ry', 'eV', 'IN', 'ON', 'IS', 'AT', 'AS', 'NO',
  'IF', 'OR', 'BE', 'HE', 'AM', 'PM', 'AI', 'UI', 'OK', 'IT',
]);

function isPlausibleFormula(token: string): boolean {
  if (token.length < 2 || token.length > 20) return false;
  if (NON_FORMULA_WORDS.has(token) || NON_FORMULA_WORDS.has(token.toUpperCase())) return false;
  // Must match concatenation of valid element symbols with optional counts (e.g., TiO2, LiFePO4, BaTiO3)
  const parts = token.match(/[A-Z][a-z]?\d*/g);
  if (!parts || parts.join('') !== token) return false;
  // Require either >= 2 elements or a digit (so single plain words like "In" or "As" don't false-trigger)
  const hasDigit = /\d/.test(token);
  if (parts.length === 1 && !hasDigit) return false;
  return parts.every((part) => VALID_ELEMENTS.has(part.replace(/\d+$/, '')));
}

function detectMPQuery(input: string): string | undefined {
  // 1. Explicit Materials Project ID (e.g. mp-149, mp-ft)
  const mpId = input.match(/\bmp-[a-z0-9]+\b/i);
  if (mpId) return mpId[0].toLowerCase();

  // 2. Explicit chemsys like Fe-O, Li-Fe-P-O
  const chemsys = input.match(/\b([A-Z][a-z]?(?:-[A-Z][a-z]?)+)\b/);
  if (chemsys) {
    const els = chemsys[1].split('-');
    if (els.every((el) => VALID_ELEMENTS.has(el))) {
      return chemsys[1];
    }
  }

  // 3. Explicit search command + formula/keyword
  const explicitSearch = input.match(
    /(?:search|find|lookup|query|mp|materials?\s*project|检索|搜索|查(?:询|找)?)\s+([A-Za-z0-9-]{2,20})/i
  );
  if (explicitSearch && (isPlausibleFormula(explicitSearch[1]) || /^mp-[a-z0-9]+$/i.test(explicitSearch[1]))) {
    return explicitSearch[1];
  }

  // 4. Any plausible chemical formula token anywhere in the prompt (e.g. "TiO2 band gap", "查一下 BaTiO3")
  const tokens = input.match(/\b[A-Z][A-Za-z0-9]{1,19}\b/g) ?? [];
  for (const tok of tokens) {
    if (isPlausibleFormula(tok)) {
      return tok;
    }
  }

  return undefined;
}

function detectPreset(input: string): CrystalStructure | undefined {
  for (const entry of PRESET_ALIASES) {
    if (entry.patterns.some((re) => re.test(input))) {
      return PRESET_STRUCTURES[entry.id];
    }
  }
  const lower = input.toLowerCase();
  return PRESET_LIST.find((p) => lower.includes(p.name.toLowerCase()));
}

function detectPhysicsConcept(input: string): string | null {
  const q = input.toLowerCase();
  const isQuestion =
    /\?|？|\b(what|why|how|explain|difference|meaning)\b|什么|为什么|怎么|区别|意思|原理|报错|不收敛|诊断/i.test(
      input
    );
  if (!isQuestion) return null;

  if (/s\s*matrix|not positive definite|正定/i.test(input)) {
    return 'S matrix not positive definite usually comes from overlapping atoms (wrong ibrav or duplicate Wyckoff sites), an unrealistically small unit cell, or too-low ecutrho for PAW/USPP. Verify atomic distances in Structure Details, raise ecutrho to 8–12× ecutwfc, or try diagonalization = "cg".';
  }
  if (/converg|不收敛|oscillat|振荡/i.test(input)) {
    return 'When SCF fails to converge: (1) lower mixing_beta to 0.2–0.4 (essential for magnetic metals and slabs); (2) use smearing (cold or methfessel-paxton, degauss = 0.01–0.02 Ry) for metals; (3) confirm ecutwfc/ecutrho satisfy SSSP recommendations and k-grid is dense enough.';
  }
  if (/ecutwfc|截断能|cutoff/i.test(q)) {
    return `${GLOSSARY.ecutwfc.short} ${GLOSSARY.ecutwfc.whyItMatters}`;
  }
  if (/ecutrho|电荷密度/i.test(q)) {
    return `${GLOSSARY.ecutrho.short} ${GLOSSARY.ecutrho.whyItMatters}`;
  }
  if (/k-?point|k-?grid|k点|布里渊/i.test(q)) {
    return `${GLOSSARY.kpoints.short} ${GLOSSARY.kpoints.whyItMatters}`;
  }
  if (/smear|degauss|occupat|展宽|占据/i.test(q)) {
    return `${GLOSSARY.occupations.short} ${GLOSSARY.occupations.whyItMatters}`;
  }
  if (/nspin|spin|magnet|自旋|磁/i.test(q)) {
    return `${GLOSSARY.nspin.short} ${GLOSSARY.nspin.whyItMatters}`;
  }
  if (/band\s*gap|pbe|带隙|能隙|低估/i.test(q)) {
    return `${GLOSSARY.band_gap.short} ${GLOSSARY.band_gap.whyItMatters}`;
  }
  if (/fermi|费米/i.test(q)) {
    return `${GLOSSARY.fermi_energy.short} ${GLOSSARY.fermi_energy.whyItMatters}`;
  }
  if (/sssp|pseudo|upf|赝势/i.test(q)) {
    return 'SSSP Efficiency v1.3 provides benchmarked PBE pseudopotentials with verified minimum ecutwfc and ecutrho per element. Quantum Compass pre-fills these cutoffs and bundles download_pp.sh so your pw.x inputs run directly.';
  }
  return null;
}

/**
 * Local zero-latency regex + physics command parser.
 * Extracts material search intents, workflow/parameter overrides, and built-in physics answers,
 * and signals when to also escalate to the Worker LLM endpoint.
 */
export function parseAssistantPrompt(
  rawInput: string,
  currentStructure: CrystalStructure,
  currentConfig: CalculationConfig
): AssistantLocalAnalysis {
  const input = rawInput.trim();
  const tags: string[] = [];

  const mpSearchQuery = detectMPQuery(input);
  const explicitMPIntent = /\b(mp|materials?\s*project)\b|检索|搜索|查(?:询|找)/i.test(input);
  const matchedPreset = detectPreset(input);
  const targetStructure = matchedPreset ?? currentStructure;

  // Build parameter patch via clean regex rules
  const patch: Partial<CalculationConfig> = {};
  const patchSummary: ConfigPatchItem[] = [];

  // 1. Precision tier
  let requestedTier: PrecisionTier | null = null;
  if (/\baccurate\b|高精度|精细/i.test(input)) requestedTier = 'accurate';
  else if (/\bfast\b|\bquick\b|快速|粗算/i.test(input)) requestedTier = 'fast';
  else if (/\bstandard\b|标准精度/i.test(input)) requestedTier = 'standard';

  if (requestedTier) {
    const tiered = applyPrecisionTier(targetStructure, currentConfig, requestedTier);
    patch.ecutwfc = tiered.ecutwfc;
    patch.ecutrho = tiered.ecutrho;
    patch.kpoints = tiered.kpoints;
    patch.convThr = tiered.convThr;
    patchSummary.push({ label: 'Tier', value: requestedTier });
    tags.push('tier');
  }

  // 2. Workflow selection
  let workflow: WorkflowType | undefined;
  if (/vc[-_\s]?relax|relax|结构优化|晶胞优化|弛豫/i.test(input)) {
    workflow = 'vc_relax_bands_dos';
  } else if (/(band|能带|带隙|能隙).*(dos|态密度)|(dos|态密度).*(band|能带)/i.test(input)) {
    workflow = 'bands_dos';
  } else if (/\bband(?:\s*structure|\s*gap|s)?\b|能带|带隙|能隙/i.test(input)) {
    workflow = 'bands_dos';
  } else if (/\bdos\b|density\s+of\s+states|态密度/i.test(input)) {
    workflow = 'dos';
  } else if (/\bscf\b|自洽/i.test(input)) {
    workflow = 'scf';
  }
  if (workflow && !/\?|？|\b(what|why|explain)\b|什么|为什么/i.test(input)) {
    patch.workflow = workflow;
    patch.includeVcRelax = workflow === 'vc_relax_bands_dos';
    patchSummary.push({ label: 'Workflow', value: workflow });
    tags.push('workflow');
  }

  // 3. Explicit ecutwfc / ecutrho
  const wfcMatch = input.match(/(?:ecutwfc|cutoff|截断能)\s*(?:=|:|to|为)?\s*(\d+(?:\.\d+)?)/i);
  if (wfcMatch) {
    const wfc = Math.max(10, Math.round(Number(wfcMatch[1])));
    patch.ecutwfc = wfc;
    patchSummary.push({ label: 'ecutwfc', value: `${wfc} Ry` });
    tags.push('params');
  }

  const rhoMatch = input.match(/ecutrho\s*(?:=|:|to|为)?\s*(\d+(?:\.\d+)?)/i);
  if (rhoMatch) {
    const rho = Math.max(40, Math.round(Number(rhoMatch[1])));
    patch.ecutrho = rho;
    patchSummary.push({ label: 'ecutrho', value: `${rho} Ry` });
    tags.push('params');
  } else if (patch.ecutwfc && !requestedTier) {
    const autoRho = patch.ecutwfc * 8;
    patch.ecutrho = autoRho;
    patchSummary.push({ label: 'ecutrho', value: `${autoRho} Ry (8×)` });
  }

  // 4. Explicit k-grid (e.g. 12x12x12, 8 8 8, k-grid 6×6×1)
  const kMatch = input.match(
    /(?:k[-_\s]?(?:grid|mesh|points?)|k点)?\s*(?:=|:|为)?\s*(\d{1,2})\s*[x×,\s]\s*(\d{1,2})\s*[x×,\s]\s*(\d{1,2})\b/i
  );
  if (kMatch) {
    const kpts: [number, number, number] = [
      Math.max(1, parseInt(kMatch[1], 10)),
      Math.max(1, parseInt(kMatch[2], 10)),
      Math.max(1, parseInt(kMatch[3], 10)),
    ];
    patch.kpoints = kpts;
    patchSummary.push({ label: 'k-grid', value: kpts.join(' × ') });
    tags.push('params');
  }

  // 5. Spin polarization
  if (/\bnspin\s*=\s*2\b|\bspin[-_\s]?polarized\b|ferromagnetic|自旋极化|开启自旋|磁性计算/i.test(input)) {
    patch.spinPolarized = true;
    patch.mixingBeta = 0.4;
    patchSummary.push({ label: 'nspin', value: '2 (Spin-polarized)' });
    tags.push('spin');
  } else if (/\bnspin\s*=\s*1\b|non[-_\s]?magnetic|关闭自旋/i.test(input)) {
    patch.spinPolarized = false;
    patchSummary.push({ label: 'nspin', value: '1 (Non-magnetic)' });
    tags.push('spin');
  }

  // 6. Occupations / smearing
  if (/\btetrahedra\b/i.test(input)) {
    patch.occupations = 'tetrahedra' as OccupationScheme;
    patchSummary.push({ label: 'occupations', value: 'tetrahedra' });
  } else if (/\bfixed\s+occupations?\b|\boccupations?\s*=\s*['"]?fixed/i.test(input)) {
    patch.occupations = 'fixed' as OccupationScheme;
    patchSummary.push({ label: 'occupations', value: 'fixed' });
  } else if (/\b(?:cold|marzari-vanderbilt|mv)\s+smearing\b|smearing\s*=\s*['"]?cold/i.test(input)) {
    patch.occupations = 'smearing';
    patch.smearing = 'cold' as SmearingType;
    patchSummary.push({ label: 'smearing', value: 'cold' });
  } else if (/\bgaussian\s+smearing\b|smearing\s*=\s*['"]?gauss/i.test(input)) {
    patch.occupations = 'smearing';
    patch.smearing = 'gaussian' as SmearingType;
    patchSummary.push({ label: 'smearing', value: 'gaussian' });
  } else if (/\bmethfessel-paxton\b|\bm-?p\s+smearing\b/i.test(input)) {
    patch.occupations = 'smearing';
    patch.smearing = 'methfessel-paxton' as SmearingType;
    patchSummary.push({ label: 'smearing', value: 'methfessel-paxton' });
  }

  // 7. degauss / mixing_beta
  const degaussMatch = input.match(/degauss\s*(?:=|:|为)?\s*(0?\.\d+)/i);
  if (degaussMatch) {
    const val = Math.max(0.001, Math.min(0.1, Number(degaussMatch[1])));
    patch.degauss = val;
    patchSummary.push({ label: 'degauss', value: `${val} Ry` });
  }
  const betaMatch = input.match(/mixing_?beta\s*(?:=|:|为)?\s*(0?\.\d+)/i);
  if (betaMatch) {
    const val = Math.max(0.05, Math.min(0.9, Number(betaMatch[1])));
    patch.mixingBeta = val;
    patchSummary.push({ label: 'mixing_beta', value: `${val}` });
  }

  const triggerGenerate = /\b(generate|export|build)\b.*(input|files?|bundle|zip)|生成(?:输入|文件)/i.test(input);
  const conceptAnswer = detectPhysicsConcept(input);

  // Decide whether to trigger Materials Project search
  const shouldSearchMP = Boolean(
    mpSearchQuery && (explicitMPIntent || !matchedPreset || /^mp-[a-z0-9]+$/i.test(mpSearchQuery))
  );

  const hasPatch = Object.keys(patch).length > 0;
  const parts: string[] = [];

  if (conceptAnswer) {
    parts.push(conceptAnswer);
    tags.push('concept');
  }

  if (matchedPreset && !shouldSearchMP) {
    parts.push(
      `Matched built-in preset ${matchedPreset.name} (${matchedPreset.formula}, ${matchedPreset.spaceGroup}). Click Load Preset below to inspect its 3D lattice and SSSP defaults.`
    );
    tags.push('preset');
  }

  if (shouldSearchMP && mpSearchQuery) {
    parts.push(`Searching Materials Project for "${mpSearchQuery}".`);
    tags.push('mp');
  }

  if (hasPatch) {
    parts.push(
      `Parsed ${patchSummary.length} parameter update${patchSummary.length > 1 ? 's' : ''} (${patchSummary
        .map((p) => `${p.label}: ${p.value}`)
        .join(', ')}). Click Apply Parameters below to update your setup.`
    );
  }

  const handledLocally = Boolean(conceptAnswer || matchedPreset || shouldSearchMP || hasPatch || triggerGenerate);
  const isNaturalQuestion =
    /\?|？|\b(what|why|how|explain|compare|recommend|should|difference|meaning|help|debug)\b|什么|为什么|怎么|区别|推荐|解释|帮我|报错|不收敛|分析/i.test(
      input
    );

  if (!handledLocally) {
    parts.push(
      'Try a chemical formula or mp-id (e.g. "TiO2", "mp-149"), a parameter command (e.g. "bands ecutwfc=60 k-grid 12x12x12"), or ask any Quantum ESPRESSO question.'
    );
  }

  // 3-tier dispatch:
  // Tier 1 (pure command / preset): instant local regex, no LLM needed
  // Tier 2 (MP formula / mp-id): structured /api/mp/search query
  // Tier 3 (question / troubleshooting / open-ended): route to DeepSeek Flash (/api/chat) with local glossary fallback
  const shouldEscalateToLLM = !handledLocally || isNaturalQuestion;

  return {
    reply: parts.join(' '),
    matchedPreset,
    mpSearchQuery: shouldSearchMP ? mpSearchQuery : undefined,
    configPatch: hasPatch ? patch : undefined,
    patchSummary: hasPatch ? patchSummary : undefined,
    triggerGenerate,
    shouldEscalateToLLM,
    tags,
  };
}
