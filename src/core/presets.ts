import { CrystalStructure, CalculationConfig } from './types';
import { getElementSSSP, getRecommendedCutoffs } from './sssp';

/**
 * Physically verified primitive-cell crystal structures.
 * Every preset's ibrav, latticeParams, and fractional coordinates strictly follow
 * Quantum ESPRESSO's pw.x Bravais lattice conventions.
 */
export const PRESET_STRUCTURES: Record<string, CrystalStructure> = {
  si: {
    id: 'si',
    name: 'Silicon',
    formula: 'Si',
    spaceGroup: 'Fd-3m (227)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'semiconductor',
    elements: ['Si'],
    latticeParams: { a: 5.431, b: 5.431, c: 5.431, alpha: 90, beta: 90, gamma: 90 },
    sites: [
      { element: 'Si', x: 0.0, y: 0.0, z: 0.0 },
      { element: 'Si', x: 0.25, y: 0.25, z: 0.25 },
    ],
    source: 'preset',
    description: 'Diamond cubic FCC primitive cell (2 atoms). Classic indirect-gap semiconductor (~0.6 eV PBE, 1.12 eV exp.).',
  },
  gaas: {
    id: 'gaas',
    name: 'Gallium Arsenide',
    formula: 'GaAs',
    spaceGroup: 'F-43m (216)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'semiconductor',
    elements: ['Ga', 'As'],
    latticeParams: { a: 5.653, b: 5.653, c: 5.653, alpha: 90, beta: 90, gamma: 90 },
    sites: [
      { element: 'Ga', x: 0.0, y: 0.0, z: 0.0 },
      { element: 'As', x: 0.25, y: 0.25, z: 0.25 },
    ],
    source: 'preset',
    description: 'Zinc-blende FCC primitive cell (2 atoms). Direct band-gap III-V semiconductor for optoelectronics.',
  },
  diamond: {
    id: 'diamond',
    name: 'Diamond',
    formula: 'C',
    spaceGroup: 'Fd-3m (227)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'insulator',
    elements: ['C'],
    latticeParams: { a: 3.567, b: 3.567, c: 3.567, alpha: 90, beta: 90, gamma: 90 },
    sites: [
      { element: 'C', x: 0.0, y: 0.0, z: 0.0 },
      { element: 'C', x: 0.25, y: 0.25, z: 0.25 },
    ],
    source: 'preset',
    description: 'Diamond cubic FCC primitive cell (2 atoms). Wide band-gap covalent insulator (~5.5 eV exp.).',
  },
  fe: {
    id: 'fe',
    name: 'Iron (BCC)',
    formula: 'Fe',
    spaceGroup: 'Im-3m (229)',
    bravaisLattice: 'bcc',
    ibrav: 3,
    is2D: false,
    category: 'magnetic_metal',
    elements: ['Fe'],
    latticeParams: { a: 2.866, b: 2.866, c: 2.866, alpha: 90, beta: 90, gamma: 90 },
    sites: [{ element: 'Fe', x: 0.0, y: 0.0, z: 0.0 }],
    source: 'preset',
    description: 'True 1-atom BCC primitive cell. Ferromagnetic 3d transition metal (~2.2 μB/atom); requires nspin = 2.',
    magneticElements: { Fe: 0.6 },
  },
  ni: {
    id: 'ni',
    name: 'Nickel (FCC)',
    formula: 'Ni',
    spaceGroup: 'Fm-3m (225)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'magnetic_metal',
    elements: ['Ni'],
    latticeParams: { a: 3.524, b: 3.524, c: 3.524, alpha: 90, beta: 90, gamma: 90 },
    sites: [{ element: 'Ni', x: 0.0, y: 0.0, z: 0.0 }],
    source: 'preset',
    description: 'True 1-atom FCC primitive cell. Ferromagnetic 3d metal (~0.6 μB/atom); requires nspin = 2.',
    magneticElements: { Ni: 0.4 },
  },
  cu: {
    id: 'cu',
    name: 'Copper (FCC)',
    formula: 'Cu',
    spaceGroup: 'Fm-3m (225)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'metal',
    elements: ['Cu'],
    latticeParams: { a: 3.615, b: 3.615, c: 3.615, alpha: 90, beta: 90, gamma: 90 },
    sites: [{ element: 'Cu', x: 0.0, y: 0.0, z: 0.0 }],
    source: 'preset',
    description: 'True 1-atom FCC primitive cell. Noble metal with filled 3d bands below the Fermi level.',
  },
  al: {
    id: 'al',
    name: 'Aluminum (FCC)',
    formula: 'Al',
    spaceGroup: 'Fm-3m (225)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'metal',
    elements: ['Al'],
    latticeParams: { a: 4.05, b: 4.05, c: 4.05, alpha: 90, beta: 90, gamma: 90 },
    sites: [{ element: 'Al', x: 0.0, y: 0.0, z: 0.0 }],
    source: 'preset',
    description: 'True 1-atom FCC primitive cell. Nearly free-electron simple metal — ideal fast benchmark.',
  },
  au: {
    id: 'au',
    name: 'Gold (FCC)',
    formula: 'Au',
    spaceGroup: 'Fm-3m (225)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'metal',
    elements: ['Au'],
    latticeParams: { a: 4.078, b: 4.078, c: 4.078, alpha: 90, beta: 90, gamma: 90 },
    sites: [{ element: 'Au', x: 0.0, y: 0.0, z: 0.0 }],
    source: 'preset',
    description: 'True 1-atom FCC primitive cell. Heavy 5d noble metal (spin-orbit coupling recommended for production).',
  },
  nacl: {
    id: 'nacl',
    name: 'Sodium Chloride',
    formula: 'NaCl',
    spaceGroup: 'Fm-3m (225)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'insulator',
    elements: ['Na', 'Cl'],
    latticeParams: { a: 5.64, b: 5.64, c: 5.64, alpha: 90, beta: 90, gamma: 90 },
    sites: [
      { element: 'Na', x: 0.0, y: 0.0, z: 0.0 },
      { element: 'Cl', x: 0.5, y: 0.5, z: 0.5 },
    ],
    source: 'preset',
    description: 'Rocksalt FCC primitive cell (2 atoms). Archetypal wide-gap ionic insulator.',
  },
  mgo: {
    id: 'mgo',
    name: 'Magnesium Oxide',
    formula: 'MgO',
    spaceGroup: 'Fm-3m (225)',
    bravaisLattice: 'fcc',
    ibrav: 2,
    is2D: false,
    category: 'insulator',
    elements: ['Mg', 'O'],
    latticeParams: { a: 4.212, b: 4.212, c: 4.212, alpha: 90, beta: 90, gamma: 90 },
    sites: [
      { element: 'Mg', x: 0.0, y: 0.0, z: 0.0 },
      { element: 'O', x: 0.5, y: 0.5, z: 0.5 },
    ],
    source: 'preset',
    description: 'Rocksalt FCC primitive cell (2 atoms). High-cutoff oxide insulator (~7.8 eV exp.).',
  },
  graphene: {
    id: 'graphene',
    name: 'Graphene (2D)',
    formula: 'C2',
    spaceGroup: 'P6/mmm (191)',
    bravaisLattice: 'hexagonal_2d',
    ibrav: 4,
    is2D: true,
    category: '2d_material',
    elements: ['C'],
    latticeParams: { a: 2.461, b: 2.461, c: 18.0, alpha: 90, beta: 90, gamma: 120 },
    sites: [
      { element: 'C', x: 0.0, y: 0.0, z: 0.5 },
      { element: 'C', x: 1 / 3, y: 2 / 3, z: 0.5 },
    ],
    source: 'preset',
    description: 'Monolayer honeycomb lattice with 18 Å vacuum spacing. Zero-gap Dirac semimetal at the K point.',
  },
  hbn: {
    id: 'hbn',
    name: 'Hexagonal BN (2D)',
    formula: 'BN',
    spaceGroup: 'P-6m2 (187)',
    bravaisLattice: 'hexagonal_2d',
    ibrav: 4,
    is2D: true,
    category: '2d_material',
    elements: ['B', 'N'],
    latticeParams: { a: 2.504, b: 2.504, c: 18.0, alpha: 90, beta: 90, gamma: 120 },
    sites: [
      { element: 'B', x: 0.0, y: 0.0, z: 0.5 },
      { element: 'N', x: 1 / 3, y: 2 / 3, z: 0.5 },
    ],
    source: 'preset',
    description: 'Monolayer 2D insulator with 18 Å vacuum spacing. Wide-gap dielectric substrate for 2D heterostructures.',
  },
  mos2: {
    id: 'mos2',
    name: 'Monolayer 2H-MoS₂ (2D)',
    formula: 'MoS2',
    spaceGroup: 'P-6m2 (187)',
    bravaisLattice: 'hexagonal_2d',
    ibrav: 4,
    is2D: true,
    category: '2d_material',
    elements: ['Mo', 'S'],
    latticeParams: { a: 3.184, b: 3.184, c: 18.0, alpha: 90, beta: 90, gamma: 120 },
    sites: [
      { element: 'Mo', x: 1 / 3, y: 2 / 3, z: 0.5 },
      { element: 'S', x: 2 / 3, y: 1 / 3, z: 0.5 + 1.564 / 18.0 },
      { element: 'S', x: 2 / 3, y: 1 / 3, z: 0.5 - 1.564 / 18.0 },
    ],
    source: 'preset',
    description: 'Monolayer transition-metal dichalcogenide with 18 Å vacuum. Direct-gap 2D semiconductor at K (~1.7 eV PBE).',
  },
};

export const PRESET_LIST: CrystalStructure[] = Object.values(PRESET_STRUCTURES);

/**
 * Computes sensible, SSSP-backed default CalculationConfig for any structure.
 */
export function buildDefaultConfig(structure: CrystalStructure): CalculationConfig {
  const { ecutwfc, ecutrho } = getRecommendedCutoffs(structure.elements);

  const pseudopotentialFiles: Record<string, string> = {};
  for (const el of structure.elements) {
    pseudopotentialFiles[el] = getElementSSSP(el).upf;
  }

  const isMagnetic =
    structure.category === 'magnetic_metal' ||
    Boolean(structure.magneticElements && Object.keys(structure.magneticElements).length > 0);

  const startingMagnetization: Record<string, number> = {};
  if (isMagnetic) {
    for (const el of structure.elements) {
      startingMagnetization[el] = structure.magneticElements?.[el] ?? 0.5;
    }
  }

  let kpoints: [number, number, number] = [8, 8, 8];
  if (structure.is2D) {
    kpoints = [12, 12, 1];
  } else if (structure.category === 'metal' || structure.category === 'magnetic_metal') {
    kpoints = [12, 12, 12];
  } else if (structure.category === 'insulator') {
    kpoints = [6, 6, 6];
  } else if (structure.sites.length > 12) {
    kpoints = [4, 4, 4];
  }

  return {
    workflow: 'bands_dos',
    includeVcRelax: false,
    ecutwfc,
    ecutrho,
    kpoints,
    dosKpointsMultiplier: 2,
    occupations: 'smearing',
    smearing: structure.category === 'metal' || structure.category === 'magnetic_metal' ? 'cold' : 'gaussian',
    degauss: structure.is2D ? 0.01 : 0.02,
    spinPolarized: isMagnetic,
    startingMagnetization,
    nbnd: 0, // Auto-computed from SSSP valence electrons
    convThr: '1.0d-8',
    mixingBeta: isMagnetic ? 0.4 : 0.7,
    pseudopotentialFiles,
    kpathDensity: 25,
  };
}

export type PrecisionTier = 'fast' | 'standard' | 'accurate';

/**
 * Applies a real, physically meaningful precision tier (Fast / SSSP Standard / High Accuracy)
 * while respecting 2D kz = 1 constraints and user workflow selection.
 */
export function applyPrecisionTier(
  structure: CrystalStructure,
  current: CalculationConfig,
  tier: PrecisionTier
): CalculationConfig {
  const base = buildDefaultConfig(structure);

  if (tier === 'standard') {
    return {
      ...current,
      ecutwfc: base.ecutwfc,
      ecutrho: base.ecutrho,
      kpoints: base.kpoints,
      convThr: '1.0d-8',
      kpathDensity: 25,
    };
  }

  if (tier === 'fast') {
    const fastK: [number, number, number] = structure.is2D
      ? [Math.max(6, base.kpoints[0] - 4), Math.max(6, base.kpoints[1] - 4), 1]
      : [Math.max(4, base.kpoints[0] - 4), Math.max(4, base.kpoints[1] - 4), Math.max(4, base.kpoints[2] - 4)];
    return {
      ...current,
      ecutwfc: base.ecutwfc,
      ecutrho: base.ecutrho,
      kpoints: fastK,
      convThr: '1.0d-6',
      kpathDensity: 15,
    };
  }

  // High Accuracy / Publication tier
  const accWfc = base.ecutwfc + 15;
  const accK: [number, number, number] = structure.is2D
    ? [base.kpoints[0] + 6, base.kpoints[1] + 6, 1]
    : [base.kpoints[0] + 4, base.kpoints[1] + 4, base.kpoints[2] + 4];
  return {
    ...current,
    ecutwfc: accWfc,
    ecutrho: Math.max(base.ecutrho, accWfc * 8),
    kpoints: accK,
    convThr: '1.0d-10',
    kpathDensity: 40,
  };
}
