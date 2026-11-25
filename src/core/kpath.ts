import { CrystalStructure, HighSymmetryPoint } from './types';

export interface KPathResult {
  points: HighSymmetryPoint[];
  note?: string;
}

/**
 * Returns high-symmetry k-paths in QE `crystal_b` coordinates strictly matching
 * QE's Bravais lattice reciprocal vector definitions (ibrav = 1, 2, 3, 4, 6, 8, or 0).
 */
export function getHighSymmetryKPath(structure: CrystalStructure, density = 25): KPathResult {
  const n = Math.max(5, Math.round(density));

  // Uploaded CIFs use ibrav = 0 with explicit CELL_PARAMETERS
  if (structure.ibrav === 0) {
    if (structure.is2D) {
      const { a, b, gamma } = structure.latticeParams;
      if (Math.abs(a - b) < 0.05 && Math.abs(gamma - 120) < 1.5) {
        return {
          points: [
            { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
            { label: 'M', x: 0.5, y: 0.0, z: 0.0, npoints: n },
            { label: 'K', x: 1 / 3, y: 1 / 3, z: 0.0, npoints: n },
            { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: 1 },
          ],
          note: '2D hexagonal k-path (kz = 0) applied to uploaded CIF cell.',
        };
      }
      return {
        points: [
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'X', x: 0.5, y: 0.0, z: 0.0, npoints: n },
          { label: 'S', x: 0.5, y: 0.5, z: 0.0, npoints: n },
          { label: 'Y', x: 0.0, y: 0.5, z: 0.0, npoints: n },
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: 1 },
        ],
        note: 'General 2D (kz = 0) path for uploaded CIF. For non-orthogonal cells, verify with Seek-path.',
      };
    }

    return {
      points: [
        { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
        { label: 'X', x: 0.5, y: 0.0, z: 0.0, npoints: n },
        { label: 'M', x: 0.5, y: 0.5, z: 0.0, npoints: n },
        { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
        { label: 'R', x: 0.5, y: 0.5, z: 0.5, npoints: 1 },
      ],
      note: 'General conventional-cell k-path (ibrav = 0). For exotic space groups, refine the path with Seek-path (planned in Phase 3 Python engine).',
    };
  }

  switch (structure.bravaisLattice) {
    case 'fcc':
      // Verified against QE ibrav=2: v1=a/2(-1,0,1), v2=a/2(0,1,1), v3=a/2(-1,1,0)
      return {
        points: [
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'X', x: 0.5, y: 0.0, z: 0.5, npoints: n },
          { label: 'W', x: 0.5, y: 0.25, z: 0.75, npoints: n },
          { label: 'K', x: 0.375, y: 0.375, z: 0.75, npoints: n },
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'L', x: 0.5, y: 0.5, z: 0.5, npoints: 1 },
        ],
      };

    case 'bcc':
      // Verified against QE ibrav=3: v1=a/2(1,1,1), v2=a/2(-1,1,1), v3=a/2(-1,-1,1)
      // b1=(2pi/a)(1,0,1), b2=(2pi/a)(-1,1,0), b3=(2pi/a)(0,-1,1)
      // H=(0.5,0.5,0.5) -> (0,0,1); N=(0.5,0,0) -> (0.5,0,0.5); P=(0.25,-0.25,0.25) -> (0.5,-0.5,0.5)
      return {
        points: [
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'H', x: 0.5, y: 0.5, z: 0.5, npoints: n },
          { label: 'N', x: 0.5, y: 0.0, z: 0.0, npoints: n },
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'P', x: 0.25, y: -0.25, z: 0.25, npoints: n },
          { label: 'H', x: 0.5, y: 0.5, z: 0.5, npoints: 1 },
        ],
      };

    case 'hexagonal_2d':
      // QE ibrav=4 in-plane path (kz = 0)
      return {
        points: [
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'M', x: 0.5, y: 0.0, z: 0.0, npoints: n },
          { label: 'K', x: 1 / 3, y: 1 / 3, z: 0.0, npoints: n },
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: 1 },
        ],
      };

    case 'hexagonal':
      return {
        points: [
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'M', x: 0.5, y: 0.0, z: 0.0, npoints: n },
          { label: 'K', x: 1 / 3, y: 1 / 3, z: 0.0, npoints: n },
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'A', x: 0.0, y: 0.0, z: 0.5, npoints: n },
          { label: 'L', x: 0.5, y: 0.0, z: 0.5, npoints: n },
          { label: 'H', x: 1 / 3, y: 1 / 3, z: 0.5, npoints: 1 },
        ],
      };

    case 'sc':
    case 'tetragonal':
    case 'orthorhombic':
    default:
      return {
        points: [
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'X', x: 0.0, y: 0.5, z: 0.0, npoints: n },
          { label: 'M', x: 0.5, y: 0.5, z: 0.0, npoints: n },
          { label: 'Γ', x: 0.0, y: 0.0, z: 0.0, npoints: n },
          { label: 'R', x: 0.5, y: 0.5, z: 0.5, npoints: 1 },
        ],
      };
  }
}

/**
 * Returns the 3x3 real-space lattice matrix (rows = a1, a2, a3 in Angstrom)
 * strictly matching QE's `ibrav` convention or general (a,b,c,alpha,beta,gamma).
 */
export function getLatticeMatrixAngstrom(
  structure: CrystalStructure
): [[number, number, number], [number, number, number], [number, number, number]] {
  if (structure.latticeVectors) {
    return structure.latticeVectors;
  }

  const { a, b, c, alpha, beta, gamma } = structure.latticeParams;

  if (structure.ibrav === 2) {
    const h = a / 2;
    return [
      [-h, 0, h],
      [0, h, h],
      [-h, h, 0],
    ];
  }
  if (structure.ibrav === 3) {
    const h = a / 2;
    return [
      [h, h, h],
      [-h, h, h],
      [-h, -h, h],
    ];
  }
  if (structure.ibrav === 4) {
    return [
      [a, 0, 0],
      [-a / 2, (a * Math.sqrt(3)) / 2, 0],
      [0, 0, c],
    ];
  }

  // General cell from crystallographic parameters
  const aRad = (alpha * Math.PI) / 180;
  const bRad = (beta * Math.PI) / 180;
  const gRad = (gamma * Math.PI) / 180;

  const v1: [number, number, number] = [a, 0, 0];
  const v2: [number, number, number] = [b * Math.cos(gRad), b * Math.sin(gRad), 0];
  const cx = c * Math.cos(bRad);
  const cy = (c * (Math.cos(aRad) - Math.cos(bRad) * Math.cos(gRad))) / Math.sin(gRad);
  const cz = Math.sqrt(Math.max(0, c * c - cx * cx - cy * cy));
  const v3: [number, number, number] = [cx, cy, cz];

  return [v1, v2, v3];
}
