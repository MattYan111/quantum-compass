import { AtomicSite, BravaisLattice, CrystalStructure, MaterialCategory } from './types';

export interface MPSymmetryDoc {
  crystal_system?: string;
  symbol?: string;
  number?: number;
}

export interface MPStructureSiteDoc {
  species?: { element: string; occu?: number }[];
  abc?: [number, number, number];
  label?: string;
}

export interface MPStructureDoc {
  lattice?: {
    matrix?: [[number, number, number], [number, number, number], [number, number, number]];
    a?: number;
    b?: number;
    c?: number;
    alpha?: number;
    beta?: number;
    gamma?: number;
  };
  sites?: MPStructureSiteDoc[];
}

export interface MPRawSummaryDoc {
  material_id: string;
  formula_pretty?: string;
  symmetry?: MPSymmetryDoc;
  band_gap?: number | null;
  is_metal?: boolean | null;
  is_magnetic?: boolean | null;
  total_magnetization?: number | null;
  energy_above_hull?: number | null;
  nsites?: number | null;
  volume?: number | null;
  theoretical?: boolean | null;
  structure?: MPStructureDoc;
}

export interface MPMaterialSummary {
  materialId: string;
  formula: string;
  spaceGroup: string;
  crystalSystem: string;
  bandGapEv: number | null;
  isMetal: boolean;
  isMagnetic: boolean;
  totalMagnetization: number | null;
  energyAboveHullEv: number | null;
  nsites: number;
  theoretical: boolean;
  structure: CrystalStructure;
}

export interface MPSearchResponse {
  results: MPMaterialSummary[];
  total: number;
  source: 'materials_project';
  configured: boolean;
  error?: string;
}

export interface BackendCapabilities {
  mpEnabled: boolean;
  llmEnabled: boolean;
  llmProvider: string | null;
}

const MAGNETIC_ELEMENTS = new Set(['Fe', 'Co', 'Ni', 'Mn', 'Cr', 'V', 'Gd', 'Eu', 'Dy', 'Tb', 'Ho', 'Er']);

export type MPQueryClassification =
  | { kind: 'material_id'; value: string }
  | { kind: 'chemsys'; value: string }
  | { kind: 'formula'; value: string };

/**
 * Classifies a user Materials Project search string into material_id, chemsys, or formula.
 */
export function classifyMPQuery(raw: string): MPQueryClassification {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (/^mp-[a-z0-9]+$/i.test(cleaned)) {
    return { kind: 'material_id', value: cleaned.toLowerCase() };
  }
  if (/^[A-Z][a-z]?(?:-[A-Z][a-z]?)+$/.test(cleaned)) {
    return { kind: 'chemsys', value: cleaned };
  }
  return { kind: 'formula', value: cleaned };
}

function vecLen(v: [number, number, number]): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function vecAngleDeg(u: [number, number, number], v: [number, number, number]): number {
  const denom = vecLen(u) * vecLen(v);
  if (denom < 1e-12) return 90;
  const cos = Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / denom));
  return (Math.acos(cos) * 180) / Math.PI;
}

function wrapFrac(val: number): number {
  const w = ((val % 1) + 1) % 1;
  return Math.abs(w - 1) < 1e-6 || Math.abs(w) < 1e-6 ? 0 : w;
}

function inferBravais(crystalSystem?: string, is2D?: boolean): BravaisLattice {
  if (is2D) return 'hexagonal_2d';
  const sys = (crystalSystem || '').toLowerCase();
  if (sys.includes('hexagonal') || sys.includes('trigonal')) return 'hexagonal';
  if (sys.includes('tetragonal')) return 'tetragonal';
  if (sys.includes('orthorhombic')) return 'orthorhombic';
  return 'general';
}

/**
 * Converts a Materials Project v2 SummaryDoc (pymatgen Structure.as_dict())
 * into Quantum Compass's native CrystalStructure (ibrav = 0 with explicit latticeVectors).
 */
export function mpDocToCrystalStructure(doc: MPRawSummaryDoc): MPMaterialSummary | null {
  const rawLat = doc.structure?.lattice;
  const rawSites = doc.structure?.sites;
  if (!rawLat?.matrix || rawLat.matrix.length !== 3 || !rawSites || rawSites.length === 0) {
    return null;
  }

  const matrix = rawLat.matrix as [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];

  const a = rawLat.a ?? vecLen(matrix[0]);
  const b = rawLat.b ?? vecLen(matrix[1]);
  const c = rawLat.c ?? vecLen(matrix[2]);
  const alpha = rawLat.alpha ?? vecAngleDeg(matrix[1], matrix[2]);
  const beta = rawLat.beta ?? vecAngleDeg(matrix[0], matrix[2]);
  const gamma = rawLat.gamma ?? vecAngleDeg(matrix[0], matrix[1]);

  const sites: AtomicSite[] = [];
  const elementSet = new Set<string>();

  for (const s of rawSites) {
    const el = s.species?.[0]?.element || (s.label ? s.label.replace(/[^A-Za-z]/g, '') : '');
    if (!el || !s.abc || s.abc.length !== 3) continue;
    elementSet.add(el);
    sites.push({
      element: el,
      x: wrapFrac(s.abc[0]),
      y: wrapFrac(s.abc[1]),
      z: wrapFrac(s.abc[2]),
    });
  }

  if (sites.length === 0) return null;

  const elements = Array.from(elementSet);
  const formula = doc.formula_pretty || elements.join('');
  const sgSymbol = doc.symmetry?.symbol || 'P1';
  const sgNumber = doc.symmetry?.number;
  const spaceGroup = sgNumber ? `${sgSymbol} (${sgNumber})` : sgSymbol;
  const crystalSystem = doc.symmetry?.crystal_system || 'Triclinic';

  // Detect 2D slab geometry (large vacuum along c with atoms localized in z)
  const zCoords = sites.map((s) => s.z);
  const zSpan = (Math.max(...zCoords) - Math.min(...zCoords)) * c;
  const is2D = c >= 14 && c - zSpan >= 8;

  const isMetal = Boolean(doc.is_metal ?? (doc.band_gap !== null && doc.band_gap !== undefined && doc.band_gap < 0.02));
  const isMagnetic = Boolean(
    doc.is_magnetic || (doc.total_magnetization !== null && doc.total_magnetization !== undefined && Math.abs(doc.total_magnetization) > 0.1)
  );

  let category: MaterialCategory = 'other';
  if (is2D) {
    category = '2d_material';
  } else if (isMagnetic && isMetal) {
    category = 'magnetic_metal';
  } else if (isMetal) {
    category = 'metal';
  } else if (doc.band_gap !== null && doc.band_gap !== undefined) {
    category = doc.band_gap >= 3.5 ? 'insulator' : 'semiconductor';
  }

  let magneticElements: Record<string, number> | undefined;
  if (isMagnetic) {
    const mags: Record<string, number> = {};
    for (const el of elements) {
      if (MAGNETIC_ELEMENTS.has(el)) mags[el] = 0.6;
    }
    if (Object.keys(mags).length === 0 && elements.length > 0) {
      mags[elements[0]] = 0.5;
    }
    magneticElements = mags;
  }

  const gapText =
    doc.band_gap === null || doc.band_gap === undefined
      ? ''
      : isMetal
        ? 'Metallic'
        : `MP PBE gap ${doc.band_gap.toFixed(2)} eV`;
  const hullText =
    doc.energy_above_hull !== null && doc.energy_above_hull !== undefined
      ? `Ehull ${doc.energy_above_hull.toFixed(3)} eV/atom`
      : '';
  const summaryParts = [
    `Imported from Materials Project (${doc.material_id})`,
    `${crystalSystem}, ${spaceGroup}`,
    gapText,
    hullText,
  ].filter(Boolean);

  const structure: CrystalStructure = {
    id: doc.material_id,
    name: `${formula} (${doc.material_id})`,
    formula,
    spaceGroup,
    bravaisLattice: inferBravais(crystalSystem, is2D),
    ibrav: 0,
    is2D,
    category,
    elements,
    latticeParams: { a, b, c, alpha, beta, gamma },
    latticeVectors: matrix,
    sites,
    source: 'materials_project',
    description: `${summaryParts.join(', ')}.`,
    magneticElements,
  };

  return {
    materialId: doc.material_id,
    formula,
    spaceGroup,
    crystalSystem,
    bandGapEv: doc.band_gap ?? null,
    isMetal,
    isMagnetic,
    totalMagnetization: doc.total_magnetization ?? null,
    energyAboveHullEv: doc.energy_above_hull ?? null,
    nsites: doc.nsites ?? sites.length,
    theoretical: Boolean(doc.theoretical),
    structure,
  };
}
