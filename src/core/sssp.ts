export interface ElementSSSP {
  symbol: string;
  mass: number;
  /** SSSP Efficiency v1.3.0 recommended UPF filename */
  upf: string;
  /** Minimum recommended wavefunction cutoff (Ry) */
  ecutwfc: number;
  /** Minimum recommended charge density cutoff (Ry) */
  ecutrho: number;
  /** Number of valence electrons in the pseudopotential */
  zValence: number;
  /** Pseudopotential family */
  family: 'USPP' | 'PAW' | 'NC';
  /** Direct download URL (Materials Cloud / QE library) */
  url: string;
  /** CPK color for 3D visualization */
  color: string;
  /** Covalent radius (Angstrom) for 3D visualization */
  radius: number;
}

const QE_UPF_BASE = 'https://pseudopotentials.quantum-espresso.org/upf_files/';

/**
 * Curated SSSP Efficiency v1.3.0 & QE PSLibrary/GBRV metadata.
 * Cutoffs and zValence values ensure physically safe ecutwfc, ecutrho, and nbnd.
 */
export const SSSP_ELEMENTS: Record<string, ElementSSSP> = {
  H:  { symbol: 'H',  mass: 1.008,  upf: 'H.pbe-rrkjus_psl.1.0.0.UPF',     ecutwfc: 60, ecutrho: 480, zValence: 1,  family: 'USPP', url: `${QE_UPF_BASE}H.pbe-rrkjus_psl.1.0.0.UPF`,     color: '#F1F5F9', radius: 0.31 },
  He: { symbol: 'He', mass: 4.003,  upf: 'He.pbe-kjpaw_psl.1.0.0.UPF',     ecutwfc: 55, ecutrho: 440, zValence: 2,  family: 'PAW',  url: `${QE_UPF_BASE}He.pbe-kjpaw_psl.1.0.0.UPF`,     color: '#D9FFFF', radius: 0.28 },
  Li: { symbol: 'Li', mass: 6.941,  upf: 'Li.pbe-sl-kjpaw_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 3,  family: 'PAW',  url: `${QE_UPF_BASE}Li.pbe-sl-kjpaw_psl.1.0.0.UPF`,  color: '#CC80FF', radius: 1.28 },
  Be: { symbol: 'Be', mass: 9.012,  upf: 'Be.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 2,  family: 'USPP', url: `${QE_UPF_BASE}Be.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#C2FF00', radius: 0.96 },
  B:  { symbol: 'B',  mass: 10.811, upf: 'B.pbe-n-kjpaw_psl.1.0.0.UPF',    ecutwfc: 45, ecutrho: 360, zValence: 3,  family: 'PAW',  url: `${QE_UPF_BASE}B.pbe-n-kjpaw_psl.1.0.0.UPF`,    color: '#F4A29E', radius: 0.84 },
  C:  { symbol: 'C',  mass: 12.011, upf: 'C.pbe-n-kjpaw_psl.1.0.0.UPF',    ecutwfc: 50, ecutrho: 400, zValence: 4,  family: 'PAW',  url: `${QE_UPF_BASE}C.pbe-n-kjpaw_psl.1.0.0.UPF`,    color: '#64748B', radius: 0.76 },
  N:  { symbol: 'N',  mass: 14.007, upf: 'N.pbe-n-rrkjus_psl.1.0.0.UPF',   ecutwfc: 60, ecutrho: 480, zValence: 5,  family: 'USPP', url: `${QE_UPF_BASE}N.pbe-n-rrkjus_psl.1.0.0.UPF`,   color: '#3B82F6', radius: 0.71 },
  O:  { symbol: 'O',  mass: 15.999, upf: 'O.pbe-n-kjpaw_psl.1.0.0.UPF',    ecutwfc: 60, ecutrho: 480, zValence: 6,  family: 'PAW',  url: `${QE_UPF_BASE}O.pbe-n-kjpaw_psl.1.0.0.UPF`,    color: '#EF4444', radius: 0.66 },
  F:  { symbol: 'F',  mass: 18.998, upf: 'F.pbe-n-rrkjus_psl.1.0.0.UPF',   ecutwfc: 60, ecutrho: 480, zValence: 7,  family: 'USPP', url: `${QE_UPF_BASE}F.pbe-n-rrkjus_psl.1.0.0.UPF`,   color: '#84CC16', radius: 0.57 },
  Na: { symbol: 'Na', mass: 22.990, upf: 'Na.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 9,  family: 'PAW',  url: `${QE_UPF_BASE}Na.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#A855F7', radius: 1.66 },
  Mg: { symbol: 'Mg', mass: 24.305, upf: 'Mg.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 10, family: 'PAW',  url: `${QE_UPF_BASE}Mg.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#22C55E', radius: 1.41 },
  Al: { symbol: 'Al', mass: 26.982, upf: 'Al.pbe-n-kjpaw_psl.1.0.0.UPF',   ecutwfc: 40, ecutrho: 320, zValence: 3,  family: 'PAW',  url: `${QE_UPF_BASE}Al.pbe-n-kjpaw_psl.1.0.0.UPF`,   color: '#CBD5E1', radius: 1.21 },
  Si: { symbol: 'Si', mass: 28.086, upf: 'Si.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 40, ecutrho: 320, zValence: 4,  family: 'USPP', url: `${QE_UPF_BASE}Si.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#F59E0B', radius: 1.11 },
  P:  { symbol: 'P',  mass: 30.974, upf: 'P.pbe-n-rrkjus_psl.1.0.0.UPF',   ecutwfc: 40, ecutrho: 320, zValence: 5,  family: 'USPP', url: `${QE_UPF_BASE}P.pbe-n-rrkjus_psl.1.0.0.UPF`,   color: '#FB923C', radius: 1.07 },
  S:  { symbol: 'S',  mass: 32.065, upf: 'S.pbe-n-rrkjus_psl.1.0.0.UPF',   ecutwfc: 45, ecutrho: 360, zValence: 6,  family: 'USPP', url: `${QE_UPF_BASE}S.pbe-n-rrkjus_psl.1.0.0.UPF`,   color: '#FACC15', radius: 1.05 },
  Cl: { symbol: 'Cl', mass: 35.453, upf: 'Cl.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 7,  family: 'USPP', url: `${QE_UPF_BASE}Cl.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#4ADE80', radius: 1.02 },
  K:  { symbol: 'K',  mass: 39.098, upf: 'K.pbe-spn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 50, ecutrho: 400, zValence: 9,  family: 'PAW',  url: `${QE_UPF_BASE}K.pbe-spn-kjpaw_psl.1.0.0.UPF`,  color: '#9333EA', radius: 2.03 },
  Ca: { symbol: 'Ca', mass: 40.078, upf: 'Ca.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 10, family: 'PAW',  url: `${QE_UPF_BASE}Ca.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#4ADE80', radius: 1.76 },
  Ti: { symbol: 'Ti', mass: 47.867, upf: 'Ti.pbe-spn-rrkjus_psl.1.0.0.UPF',ecutwfc: 50, ecutrho: 400, zValence: 12, family: 'USPP', url: `${QE_UPF_BASE}Ti.pbe-spn-rrkjus_psl.1.0.0.UPF`,color: '#94A3B8', radius: 1.60 },
  V:  { symbol: 'V',  mass: 50.942, upf: 'V.pbe-spnl-rrkjus_psl.1.0.0.UPF',ecutwfc: 55, ecutrho: 440, zValence: 13, family: 'USPP', url: `${QE_UPF_BASE}V.pbe-spnl-rrkjus_psl.1.0.0.UPF`,color: '#9CA3AF', radius: 1.53 },
  Cr: { symbol: 'Cr', mass: 51.996, upf: 'Cr.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 60, ecutrho: 480, zValence: 14, family: 'PAW',  url: `${QE_UPF_BASE}Cr.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#818CF8', radius: 1.39 },
  Mn: { symbol: 'Mn', mass: 54.938, upf: 'Mn.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 65, ecutrho: 520, zValence: 15, family: 'PAW',  url: `${QE_UPF_BASE}Mn.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#A78BFA', radius: 1.39 },
  Fe: { symbol: 'Fe', mass: 55.845, upf: 'Fe.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 70, ecutrho: 840, zValence: 16, family: 'PAW',  url: `${QE_UPF_BASE}Fe.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#EA580C', radius: 1.32 },
  Co: { symbol: 'Co', mass: 58.933, upf: 'Co.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 70, ecutrho: 560, zValence: 17, family: 'PAW',  url: `${QE_UPF_BASE}Co.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#F472B6', radius: 1.26 },
  Ni: { symbol: 'Ni', mass: 58.693, upf: 'Ni.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 70, ecutrho: 560, zValence: 18, family: 'PAW',  url: `${QE_UPF_BASE}Ni.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#34D399', radius: 1.24 },
  Cu: { symbol: 'Cu', mass: 63.546, upf: 'Cu.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 55, ecutrho: 440, zValence: 11, family: 'PAW',  url: `${QE_UPF_BASE}Cu.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#D97706', radius: 1.32 },
  Zn: { symbol: 'Zn', mass: 65.380, upf: 'Zn.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 55, ecutrho: 440, zValence: 12, family: 'PAW',  url: `${QE_UPF_BASE}Zn.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#7C85B2', radius: 1.22 },
  Ga: { symbol: 'Ga', mass: 69.723, upf: 'Ga.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 55, ecutrho: 440, zValence: 13, family: 'PAW',  url: `${QE_UPF_BASE}Ga.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#C08497', radius: 1.22 },
  Ge: { symbol: 'Ge', mass: 72.640, upf: 'Ge.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 50, ecutrho: 400, zValence: 14, family: 'PAW',  url: `${QE_UPF_BASE}Ge.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#5EA3A3', radius: 1.20 },
  As: { symbol: 'As', mass: 74.922, upf: 'As.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 5,  family: 'USPP', url: `${QE_UPF_BASE}As.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#C084FC', radius: 1.19 },
  Se: { symbol: 'Se', mass: 78.960, upf: 'Se.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 6,  family: 'USPP', url: `${QE_UPF_BASE}Se.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#F97316', radius: 1.20 },
  Br: { symbol: 'Br', mass: 79.904, upf: 'Br.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 7,  family: 'USPP', url: `${QE_UPF_BASE}Br.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#B91C1C', radius: 1.20 },
  Sr: { symbol: 'Sr', mass: 87.620, upf: 'Sr.pbe-spn-rrkjus_psl.1.0.0.UPF',ecutwfc: 45, ecutrho: 360, zValence: 10, family: 'USPP', url: `${QE_UPF_BASE}Sr.pbe-spn-rrkjus_psl.1.0.0.UPF`,color: '#10B981', radius: 1.95 },
  Zr: { symbol: 'Zr', mass: 91.224, upf: 'Zr.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 12, family: 'PAW',  url: `${QE_UPF_BASE}Zr.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#67E8F9', radius: 1.75 },
  Nb: { symbol: 'Nb', mass: 92.906, upf: 'Nb.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 13, family: 'PAW',  url: `${QE_UPF_BASE}Nb.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#38BDF8', radius: 1.64 },
  Mo: { symbol: 'Mo', mass: 95.960, upf: 'Mo.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 14, family: 'PAW',  url: `${QE_UPF_BASE}Mo.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#2DD4BF', radius: 1.54 },
  Pd: { symbol: 'Pd', mass: 106.42, upf: 'Pd.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 55, ecutrho: 440, zValence: 18, family: 'PAW',  url: `${QE_UPF_BASE}Pd.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#0284C7', radius: 1.39 },
  Ag: { symbol: 'Ag', mass: 107.87, upf: 'Ag.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 55, ecutrho: 440, zValence: 11, family: 'PAW',  url: `${QE_UPF_BASE}Ag.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#E2E8F0', radius: 1.45 },
  In: { symbol: 'In', mass: 114.82, upf: 'In.pbe-dn-rrkjus_psl.1.0.0.UPF', ecutwfc: 50, ecutrho: 400, zValence: 13, family: 'USPP', url: `${QE_UPF_BASE}In.pbe-dn-rrkjus_psl.1.0.0.UPF`, color: '#A17C7A', radius: 1.42 },
  Sn: { symbol: 'Sn', mass: 118.71, upf: 'Sn.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 50, ecutrho: 400, zValence: 14, family: 'PAW',  url: `${QE_UPF_BASE}Sn.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#64748B', radius: 1.39 },
  Sb: { symbol: 'Sb', mass: 121.76, upf: 'Sb.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 5,  family: 'USPP', url: `${QE_UPF_BASE}Sb.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#A855F7', radius: 1.39 },
  Te: { symbol: 'Te', mass: 127.60, upf: 'Te.pbe-n-rrkjus_psl.1.0.0.UPF',  ecutwfc: 45, ecutrho: 360, zValence: 6,  family: 'USPP', url: `${QE_UPF_BASE}Te.pbe-n-rrkjus_psl.1.0.0.UPF`,  color: '#D97706', radius: 1.38 },
  I:  { symbol: 'I',  mass: 126.90, upf: 'I.pbe-n-kjpaw_psl.1.0.0.UPF',    ecutwfc: 45, ecutrho: 360, zValence: 7,  family: 'PAW',  url: `${QE_UPF_BASE}I.pbe-n-kjpaw_psl.1.0.0.UPF`,    color: '#9333EA', radius: 1.39 },
  Ba: { symbol: 'Ba', mass: 137.33, upf: 'Ba.pbe-spn-kjpaw_psl.1.0.0.UPF', ecutwfc: 45, ecutrho: 360, zValence: 10, family: 'PAW',  url: `${QE_UPF_BASE}Ba.pbe-spn-kjpaw_psl.1.0.0.UPF`, color: '#16A34A', radius: 2.15 },
  W:  { symbol: 'W',  mass: 183.84, upf: 'W.pbe-spn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 55, ecutrho: 440, zValence: 14, family: 'PAW',  url: `${QE_UPF_BASE}W.pbe-spn-kjpaw_psl.1.0.0.UPF`,  color: '#0EA5E9', radius: 1.62 },
  Pt: { symbol: 'Pt', mass: 195.08, upf: 'Pt.pbe-n-kjpaw_psl.1.0.0.UPF',   ecutwfc: 55, ecutrho: 440, zValence: 10, family: 'PAW',  url: `${QE_UPF_BASE}Pt.pbe-n-kjpaw_psl.1.0.0.UPF`,   color: '#CBD5E1', radius: 1.36 },
  Au: { symbol: 'Au', mass: 196.97, upf: 'Au.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 55, ecutrho: 440, zValence: 11, family: 'PAW',  url: `${QE_UPF_BASE}Au.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#FACC15', radius: 1.36 },
  Pb: { symbol: 'Pb', mass: 207.20, upf: 'Pb.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 50, ecutrho: 400, zValence: 14, family: 'PAW',  url: `${QE_UPF_BASE}Pb.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#64748B', radius: 1.46 },
  Bi: { symbol: 'Bi', mass: 208.98, upf: 'Bi.pbe-dn-kjpaw_psl.1.0.0.UPF',  ecutwfc: 50, ecutrho: 400, zValence: 15, family: 'PAW',  url: `${QE_UPF_BASE}Bi.pbe-dn-kjpaw_psl.1.0.0.UPF`,  color: '#9333EA', radius: 1.48 },
};

export const MAGNETIC_ELEMENTS = new Set(['Fe', 'Co', 'Ni', 'Mn', 'Cr']);

export function getElementSSSP(symbol: string): ElementSSSP {
  const normalized = symbol.charAt(0).toUpperCase() + symbol.slice(1).toLowerCase();
  if (SSSP_ELEMENTS[normalized]) {
    return SSSP_ELEMENTS[normalized];
  }
  return {
    symbol: normalized,
    mass: 1.0,
    upf: `${normalized}.pbe-n-kjpaw_psl.1.0.0.UPF`,
    ecutwfc: 60,
    ecutrho: 480,
    zValence: 10,
    family: 'PAW',
    url: `${QE_UPF_BASE}${normalized}.pbe-n-kjpaw_psl.1.0.0.UPF`,
    color: '#EC4899',
    radius: 1.1,
  };
}

/**
 * Returns the maximum recommended SSSP cutoffs across all elements in a structure.
 */
export function getRecommendedCutoffs(elements: string[]): { ecutwfc: number; ecutrho: number } {
  if (elements.length === 0) return { ecutwfc: 50, ecutrho: 400 };
  let ecutwfc = 40;
  let ecutrho = 320;
  for (const el of elements) {
    const info = getElementSSSP(el);
    ecutwfc = Math.max(ecutwfc, info.ecutwfc);
    ecutrho = Math.max(ecutrho, info.ecutrho);
  }
  return { ecutwfc, ecutrho };
}
