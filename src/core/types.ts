export type BravaisLattice =
  | 'fcc'
  | 'bcc'
  | 'sc'
  | 'hexagonal'
  | 'hexagonal_2d'
  | 'tetragonal'
  | 'orthorhombic'
  | 'general';

export type MaterialCategory =
  | 'semiconductor'
  | 'metal'
  | 'magnetic_metal'
  | 'insulator'
  | '2d_material'
  | 'other';

export interface LatticeParams {
  a: number;
  b: number;
  c: number;
  alpha: number;
  beta: number;
  gamma: number;
}

export interface AtomicSite {
  element: string;
  /** Fractional coordinates in the structure's cell basis */
  x: number;
  y: number;
  z: number;
}

export interface CrystalStructure {
  id: string;
  name: string;
  formula: string;
  spaceGroup: string;
  bravaisLattice: BravaisLattice;
  /** Explicit QE ibrav (0 = CELL_PARAMETERS angstrom) */
  ibrav: number;
  is2D: boolean;
  category: MaterialCategory;
  elements: string[];
  latticeParams: LatticeParams;
  /** Optional explicit 3x3 lattice vectors in Angstrom (rows = a1, a2, a3) */
  latticeVectors?: [[number, number, number], [number, number, number], [number, number, number]];
  sites: AtomicSite[];
  source: 'preset' | 'cif' | 'materials_project';
  description?: string;
  /** Recommended starting magnetization per element if magnetic */
  magneticElements?: Record<string, number>;
}

export type WorkflowType = 'scf' | 'bands' | 'dos' | 'bands_dos' | 'vc_relax_bands_dos';

export type OccupationScheme = 'smearing' | 'fixed' | 'tetrahedra';
export type SmearingType = 'cold' | 'gaussian' | 'methfessel-paxton';

export interface CalculationConfig {
  workflow: WorkflowType;
  includeVcRelax: boolean;
  ecutwfc: number;
  ecutrho: number;
  kpoints: [number, number, number];
  dosKpointsMultiplier: number;
  occupations: OccupationScheme;
  smearing: SmearingType;
  degauss: number;
  spinPolarized: boolean;
  startingMagnetization: Record<string, number>;
  /** 0 = auto-compute safely from SSSP valence electrons */
  nbnd: number;
  convThr: string;
  mixingBeta: number;
  pseudopotentialFiles: Record<string, string>;
  kpathDensity: number;
}

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  field: string;
  title: string;
  message: string;
  fixLabel?: string;
  applyFix?: (config: CalculationConfig) => CalculationConfig;
}

export interface GeneratedFile {
  filename: string;
  content: string;
  program: 'pw.x' | 'bands.x' | 'dos.x' | 'shell' | 'doc';
  description: string;
}

export interface GeneratedBundle {
  prefix: string;
  files: GeneratedFile[];
  pseudopotentials: {
    element: string;
    filename: string;
    url: string;
    recommendedEcutwfc: number;
    recommendedEcutrho: number;
    zValence: number;
  }[];
  estimatedNbnd: number;
  totalValenceElectrons: number;
  kpathNote?: string;
}

export interface HighSymmetryPoint {
  label: string;
  x: number;
  y: number;
  z: number;
  npoints: number;
}

export interface KPointTick {
  position: number;
  label: string;
}

export interface BandData {
  /** Cumulative reciprocal-space distance along the path */
  kpoints: number[];
  ticks: KPointTick[];
  /** bands[bandIndex][kIndex] in eV (raw energies, spin-up or total) */
  bands: number[][];
  /** Optional spin-down bands[bandIndex][kIndex] in eV (nspin = 2) */
  bandsDown?: number[][];
  fermiEnergy: number;
  hasRealTicks: boolean;
}

export interface DosData {
  energy: number[];
  /** Non-spin-polarized total DOS (states/eV) */
  dosTotal?: number[];
  /** Spin-polarized up & down DOS (states/eV) */
  dosUp?: number[];
  dosDown?: number[];
  /** Integrated DOS (electrons) */
  integratedDos?: number[];
  spinPolarized: boolean;
  fermiEnergy: number;
}

export interface BandGapAnalysis {
  value: number;
  isMetal: boolean;
  isDirect?: boolean;
  vbm?: number;
  cbm?: number;
  vbmK?: number;
  cbmK?: number;
}

export interface ParsedQEResult {
  id: string;
  label: string;
  converged: boolean | null;
  totalEnergyRy: number | null;
  fermiEnergyEv: number | null;
  totalMagnetization: number | null;
  bandGap: BandGapAnalysis | null;
  bandData?: BandData;
  dosData?: DosData;
  warnings: string[];
  rawSummary?: {
    scfIterations?: number;
    wallTime?: string;
  };
}

export interface DemoDataset {
  id: string;
  presetId: string;
  title: string;
  subtitle: string;
  badge: string;
  highlight: string;
  configOverrides: Partial<CalculationConfig>;
  result: ParsedQEResult;
}
