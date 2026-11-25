import { AtomicSite, CrystalStructure, LatticeParams, MaterialCategory } from './types';
import { MAGNETIC_ELEMENTS } from './sssp';

export interface CifParseResult {
  structure: CrystalStructure | null;
  warnings: string[];
  error?: string;
}

/**
 * Parses a standard CIF file including:
 * - Unit cell parameters (stripping e.s.d. uncertainties like 5.431(1))
 * - Symmetry operations (_symmetry_equiv_pos_as_xyz / _space_group_symop_operation_xyz)
 * - Automatic Wyckoff site expansion with periodic wrapping & deduplication
 * - Oxidation state stripping (e.g., Fe3+ -> Fe, O2- -> O)
 * - Cartesian-to-fractional conversion if only _atom_site_Cartn_* are provided
 */
export function parseCIF(cifContent: string): CifParseResult {
  const warnings: string[] = [];

  try {
    const rawLines = cifContent.replace(/\r\n/g, '\n').split('\n');
    const lines = rawLines.map((l) => l.trim());

    let name = 'Uploaded Structure';
    const dataLine = lines.find((l) => /^data_\S+/i.test(l));
    if (dataLine) {
      name = dataLine.replace(/^data_/i, '').replace(/_/g, ' ').trim() || name;
    }

    const a = extractNumericTag(lines, '_cell_length_a');
    const b = extractNumericTag(lines, '_cell_length_b');
    const c = extractNumericTag(lines, '_cell_length_c');
    const alpha = extractNumericTag(lines, '_cell_angle_alpha') ?? 90;
    const beta = extractNumericTag(lines, '_cell_angle_beta') ?? 90;
    const gamma = extractNumericTag(lines, '_cell_angle_gamma') ?? 90;

    if (!a || !b || !c || a <= 0 || b <= 0 || c <= 0) {
      return {
        structure: null,
        warnings,
        error: 'Missing or invalid unit cell lengths (_cell_length_a/b/c) in CIF file.',
      };
    }

    const latticeParams: LatticeParams = { a, b, c, alpha, beta, gamma };

    const spaceGroup =
      stripQuotes(
        extractStringTag(lines, '_space_group_name_H-M_alt') ||
          extractStringTag(lines, '_symmetry_space_group_name_H-M') ||
          extractStringTag(lines, '_space_group_IT_number') ||
          extractStringTag(lines, '_symmetry_Int_Tables_number') ||
          'P1'
      ) || 'P1';

    const { sites: rawSites, usedCartesian } = parseAtomSiteLoop(lines, latticeParams);
    if (rawSites.length === 0) {
      return {
        structure: null,
        warnings,
        error: 'No valid atomic positions found in _atom_site loop.',
      };
    }

    if (usedCartesian) {
      warnings.push('CIF provided Cartesian coordinates (_atom_site_Cartn_*); converted to fractional coordinates.');
    }

    const symOps = parseSymmetryOps(lines);
    let expandedSites: AtomicSite[];
    if (symOps.length > 1) {
      expandedSites = expandWithSymmetryOps(rawSites, symOps);
      if (expandedSites.length > rawSites.length) {
        warnings.push(
          `Expanded ${rawSites.length} asymmetric site(s) to ${expandedSites.length} atoms using ${symOps.length} CIF symmetry operations.`
        );
      }
    } else {
      expandedSites = deduplicateSites(rawSites.map(wrapSite));
      if (!/^P\s*1$/i.test(spaceGroup) && spaceGroup !== '1') {
        warnings.push(
          `Space group "${spaceGroup}" detected without explicit _symmetry_equiv_pos_as_xyz table. Ensure this CIF already contains all unit-cell atoms (e.g., P1 / symmetrized export).`
        );
      }
    }

    const elements = Array.from(new Set(expandedSites.map((s) => s.element)));
    const formula = buildFormula(expandedSites);

    const is2D = detectIs2D(latticeParams, expandedSites);
    const magneticElements: Record<string, number> = {};
    for (const el of elements) {
      if (MAGNETIC_ELEMENTS.has(el)) {
        magneticElements[el] = 0.5;
      }
    }

    const category = inferCategory(elements, is2D, Object.keys(magneticElements).length > 0);
    const bravaisLattice = is2D && Math.abs(a - b) < 0.05 && Math.abs(gamma - 120) < 1.5 ? 'hexagonal_2d' : 'general';

    const structure: CrystalStructure = {
      id: `cif-${Date.now()}`,
      name,
      formula,
      spaceGroup,
      bravaisLattice,
      ibrav: 0, // Always preserve exact uploaded CIF cell via CELL_PARAMETERS angstrom
      is2D,
      category,
      elements,
      latticeParams,
      sites: expandedSites,
      source: 'cif',
      description: `Imported from CIF (${expandedSites.length} atoms, ${spaceGroup}). Uses ibrav = 0 with explicit CELL_PARAMETERS.`,
      magneticElements: Object.keys(magneticElements).length > 0 ? magneticElements : undefined,
    };

    return { structure, warnings };
  } catch (err) {
    return {
      structure: null,
      warnings,
      error: err instanceof Error ? err.message : 'Unexpected error while parsing CIF file.',
    };
  }
}

function stripQuotes(val: string | null): string {
  if (!val) return '';
  return val.replace(/^['"]|['"]$/g, '').trim();
}

function extractNumericTag(lines: string[], tag: string): number | null {
  const lower = tag.toLowerCase();
  for (const line of lines) {
    if (line.toLowerCase().startsWith(lower) && /\s/.test(line.slice(lower.length, lower.length + 1))) {
      const rest = line.slice(lower.length).trim().split(/\s+/)[0];
      if (!rest) continue;
      const cleaned = rest.replace(/\([^)]*\)/g, '').replace(/['"]/g, '');
      const num = parseFloat(cleaned);
      if (!Number.isNaN(num)) return num;
    }
  }
  return null;
}

function extractStringTag(lines: string[], tag: string): string | null {
  const lower = tag.toLowerCase();
  for (const line of lines) {
    if (line.toLowerCase().startsWith(lower) && /\s/.test(line.slice(lower.length, lower.length + 1))) {
      return line.slice(lower.length).trim();
    }
  }
  return null;
}

function tokenizeCifRow(line: string): string[] {
  const tokens: string[] = [];
  const regex = /'([^']*)'|"([^"]*)"|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

/**
 * Cleans element symbol from type_symbol or atom_site_label:
 * "Fe3+" -> "Fe", "O2-" -> "O", "Si1" -> "Si", "CL1" -> "Cl"
 */
export function cleanElementSymbol(raw: string): string | null {
  const cleaned = raw.replace(/['"]/g, '').trim();
  const match = cleaned.match(/^([A-Za-z]{1,2})/);
  if (!match) return null;
  const sym = match[1];
  return sym.charAt(0).toUpperCase() + sym.slice(1).toLowerCase();
}

function parseNumber(val: string | undefined): number {
  if (!val) return NaN;
  const cleaned = val.replace(/\([^)]*\)/g, '').replace(/['"]/g, '');
  return parseFloat(cleaned);
}

function parseAtomSiteLoop(
  lines: string[],
  latticeParams: LatticeParams
): { sites: AtomicSite[]; usedCartesian: boolean } {
  const sites: AtomicSite[] = [];
  let usedCartesian = false;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toLowerCase() !== 'loop_') continue;

    const headers: string[] = [];
    let j = i + 1;
    while (j < lines.length && lines[j].startsWith('_')) {
      headers.push(lines[j].split(/\s+/)[0].toLowerCase());
      j++;
    }

    if (!headers.some((h) => h.startsWith('_atom_site_'))) continue;

    const typeIdx = headers.indexOf('_atom_site_type_symbol');
    const labelIdx = headers.indexOf('_atom_site_label');
    const fxIdx = headers.indexOf('_atom_site_fract_x');
    const fyIdx = headers.indexOf('_atom_site_fract_y');
    const fzIdx = headers.indexOf('_atom_site_fract_z');
    const cxIdx = headers.indexOf('_atom_site_cartn_x');
    const cyIdx = headers.indexOf('_atom_site_cartn_y');
    const czIdx = headers.indexOf('_atom_site_cartn_z');

    const hasFract = fxIdx >= 0 && fyIdx >= 0 && fzIdx >= 0;
    const hasCart = !hasFract && cxIdx >= 0 && cyIdx >= 0 && czIdx >= 0;
    if (!hasFract && !hasCart) continue;

    if (hasCart) usedCartesian = true;
    const invLattice = hasCart ? invert3x3(buildLatticeMatrix(latticeParams)) : null;

    while (j < lines.length) {
      const row = lines[j];
      if (!row || row.startsWith('#')) {
        j++;
        continue;
      }
      if (row.startsWith('_') || row.toLowerCase() === 'loop_' || /^data_/i.test(row)) {
        break;
      }

      const tokens = tokenizeCifRow(row);
      if (tokens.length >= headers.length) {
        const rawEl = (typeIdx >= 0 ? tokens[typeIdx] : undefined) ?? (labelIdx >= 0 ? tokens[labelIdx] : '');
        const element = cleanElementSymbol(rawEl);
        if (element) {
          if (hasFract) {
            const x = parseNumber(tokens[fxIdx]);
            const y = parseNumber(tokens[fyIdx]);
            const z = parseNumber(tokens[fzIdx]);
            if (!Number.isNaN(x) && !Number.isNaN(y) && !Number.isNaN(z)) {
              sites.push({ element, x, y, z });
            }
          } else if (hasCart && invLattice) {
            const cx = parseNumber(tokens[cxIdx]);
            const cy = parseNumber(tokens[cyIdx]);
            const cz = parseNumber(tokens[czIdx]);
            if (!Number.isNaN(cx) && !Number.isNaN(cy) && !Number.isNaN(cz)) {
              // r_cart = f_x * a1 + f_y * a2 + f_z * a3 = [fx, fy, fz] * M  =>  f = r_cart * M^-1
              const fx = cx * invLattice[0][0] + cy * invLattice[1][0] + cz * invLattice[2][0];
              const fy = cx * invLattice[0][1] + cy * invLattice[1][1] + cz * invLattice[2][1];
              const fz = cx * invLattice[0][2] + cy * invLattice[1][2] + cz * invLattice[2][2];
              sites.push({ element, x: fx, y: fy, z: fz });
            }
          }
        }
      }
      j++;
    }

    if (sites.length > 0) break;
  }

  return { sites, usedCartesian };
}

function parseSymmetryOps(lines: string[]): string[] {
  const ops: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toLowerCase() !== 'loop_') continue;

    const headers: string[] = [];
    let j = i + 1;
    while (j < lines.length && lines[j].startsWith('_')) {
      headers.push(lines[j].split(/\s+/)[0].toLowerCase());
      j++;
    }

    const xyzIdx = headers.findIndex(
      (h) =>
        h === '_symmetry_equiv_pos_as_xyz' ||
        h === '_space_group_symop_operation_xyz'
    );
    if (xyzIdx < 0) continue;

    while (j < lines.length) {
      const row = lines[j];
      if (!row || row.startsWith('#')) {
        j++;
        continue;
      }
      if (row.startsWith('_') || row.toLowerCase() === 'loop_' || /^data_/i.test(row)) {
        break;
      }

      const tokens = tokenizeCifRow(row);
      if (tokens.length >= headers.length && tokens[xyzIdx]) {
        ops.push(tokens[xyzIdx]);
      } else if (headers.length === 1 && row.includes(',')) {
        ops.push(stripQuotes(row));
      }
      j++;
    }

    if (ops.length > 0) break;
  }

  return ops;
}

/**
 * Evaluates a single linear affine CIF symmetry expression like "1/2-x+y" or "-z+0.25".
 */
function evalAffineComponent(expr: string, x: number, y: number, z: number): number {
  const compact = expr.replace(/\s+/g, '').toLowerCase();
  const terms = compact.match(/[+-]?[^+-]+/g) || [];
  let sum = 0;

  for (const term of terms) {
    if (term.includes('x') || term.includes('y') || term.includes('z')) {
      const varChar = term.includes('x') ? 'x' : term.includes('y') ? 'y' : 'z';
      const val = varChar === 'x' ? x : varChar === 'y' ? y : z;
      const coeffStr = term.replace(varChar, '').replace('*', '');
      const coeff =
        coeffStr === '' || coeffStr === '+'
          ? 1
          : coeffStr === '-'
            ? -1
            : parseFraction(coeffStr);
      sum += coeff * val;
    } else {
      sum += parseFraction(term);
    }
  }
  return sum;
}

function parseFraction(str: string): number {
  if (str.includes('/')) {
    const [num, den] = str.split('/').map(Number);
    return den ? num / den : 0;
  }
  const parsed = parseFloat(str);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function wrapCoord(v: number): number {
  let w = v - Math.floor(v);
  if (w >= 1 - 1e-6 || w < 1e-6) w = 0;
  return w;
}

function wrapSite(site: AtomicSite): AtomicSite {
  return {
    element: site.element,
    x: wrapCoord(site.x),
    y: wrapCoord(site.y),
    z: wrapCoord(site.z),
  };
}

function expandWithSymmetryOps(sites: AtomicSite[], ops: string[]): AtomicSite[] {
  const expanded: AtomicSite[] = [];
  for (const site of sites) {
    for (const op of ops) {
      const parts = op.split(',');
      if (parts.length !== 3) continue;
      const nx = evalAffineComponent(parts[0], site.x, site.y, site.z);
      const ny = evalAffineComponent(parts[1], site.x, site.y, site.z);
      const nz = evalAffineComponent(parts[2], site.x, site.y, site.z);
      expanded.push(wrapSite({ element: site.element, x: nx, y: ny, z: nz }));
    }
  }
  return deduplicateSites(expanded);
}

function periodicDelta(a: number, b: number): number {
  let d = Math.abs(a - b);
  if (d > 0.5) d = 1 - d;
  return d;
}

function deduplicateSites(sites: AtomicSite[], tol = 1e-3): AtomicSite[] {
  const unique: AtomicSite[] = [];
  for (const s of sites) {
    const exists = unique.some(
      (u) =>
        periodicDelta(u.x, s.x) < tol &&
        periodicDelta(u.y, s.y) < tol &&
        periodicDelta(u.z, s.z) < tol
    );
    if (!exists) {
      unique.push(s);
    }
  }
  return unique;
}

function buildFormula(sites: AtomicSite[]): string {
  const counts: Record<string, number> = {};
  for (const s of sites) {
    counts[s.element] = (counts[s.element] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([el, count]) => (count > 1 ? `${el}${count}` : el))
    .join('');
}

function detectIs2D(lattice: LatticeParams, sites: AtomicSite[]): boolean {
  if (lattice.c < 10 || lattice.c / Math.max(lattice.a, lattice.b) < 2.2) return false;
  const zs = sites.map((s) => wrapCoord(s.z)).sort((a, b) => a - b);
  if (zs.length === 0) return false;
  let maxGap = 1 - zs[zs.length - 1] + zs[0];
  for (let i = 1; i < zs.length; i++) {
    maxGap = Math.max(maxGap, zs[i] - zs[i - 1]);
  }
  return maxGap * lattice.c >= 7.0;
}

function inferCategory(elements: string[], is2D: boolean, hasMagnetic: boolean): MaterialCategory {
  if (is2D) return '2d_material';
  if (hasMagnetic) return 'magnetic_metal';
  if (elements.length === 1 && ['Si', 'Ge'].includes(elements[0])) return 'semiconductor';
  if (elements.includes('O') || elements.includes('F') || elements.includes('Cl')) return 'insulator';
  return 'other';
}

function buildLatticeMatrix(p: LatticeParams): [[number, number, number], [number, number, number], [number, number, number]] {
  const aRad = (p.alpha * Math.PI) / 180;
  const bRad = (p.beta * Math.PI) / 180;
  const gRad = (p.gamma * Math.PI) / 180;
  const v1: [number, number, number] = [p.a, 0, 0];
  const v2: [number, number, number] = [p.b * Math.cos(gRad), p.b * Math.sin(gRad), 0];
  const cx = p.c * Math.cos(bRad);
  const cy = (p.c * (Math.cos(aRad) - Math.cos(bRad) * Math.cos(gRad))) / Math.sin(gRad);
  const cz = Math.sqrt(Math.max(1e-12, p.c * p.c - cx * cx - cy * cy));
  return [v1, v2, [cx, cy, cz]];
}

function invert3x3(m: number[][]): number[][] | null {
  const [a, b, c] = m[0];
  const [d, e, f] = m[1];
  const [g, h, i] = m[2];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) return null;
  const invDet = 1 / det;
  return [
    [(e * i - f * h) * invDet, (c * h - b * i) * invDet, (b * f - c * e) * invDet],
    [(f * g - d * i) * invDet, (a * i - c * g) * invDet, (c * d - a * f) * invDet],
    [(d * h - e * g) * invDet, (b * g - a * h) * invDet, (a * e - b * d) * invDet],
  ];
}
