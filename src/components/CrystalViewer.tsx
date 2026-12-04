import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { CrystalStructure } from '@/core/types';
import { getLatticeMatrixAngstrom } from '@/core/kpath';
import { getElementSSSP } from '@/core/sssp';
import { getCrystalThemeTokens } from '@/lib/designTokens';

interface CrystalViewerProps {
  structure: CrystalStructure;
}

interface AtomRender {
  element: string;
  position: [number, number, number];
  radius: number;
  color: string;
  covalentRadius: number;
}

function UnitCellWireframe({
  matrix,
  scale,
  wireColor,
}: {
  matrix: [[number, number, number], [number, number, number], [number, number, number]];
  scale: number;
  wireColor: string;
}) {
  const lineGeometry = useMemo(() => {
    const [a1, a2, a3] = matrix;
    const s = scale;
    const p = (u: number, v: number, w: number): [number, number, number] => [
      (u * a1[0] + v * a2[0] + w * a3[0]) * s,
      (u * a1[1] + v * a2[1] + w * a3[1]) * s,
      (u * a1[2] + v * a2[2] + w * a3[2]) * s,
    ];

    const corners = [
      p(0, 0, 0),
      p(1, 0, 0),
      p(0, 1, 0),
      p(0, 0, 1),
      p(1, 1, 0),
      p(1, 0, 1),
      p(0, 1, 1),
      p(1, 1, 1),
    ];

    const edgeIndices = [
      [0, 1], [0, 2], [0, 3],
      [1, 4], [1, 5],
      [2, 4], [2, 6],
      [3, 5], [3, 6],
      [4, 7], [5, 7], [6, 7],
    ];

    const coords: number[] = [];
    for (const [i, j] of edgeIndices) {
      coords.push(...corners[i], ...corners[j]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    return geo;
  }, [matrix, scale]);

  return (
    <lineSegments geometry={lineGeometry}>
      <lineBasicMaterial color={wireColor} opacity={0.55} transparent />
    </lineSegments>
  );
}

function BondCylinder({
  start,
  end,
  bondColor,
}: {
  start: [number, number, number];
  end: [number, number, number];
  bondColor: string;
}) {
  const { midPoint, quaternion, length } = useMemo(() => {
    const vStart = new THREE.Vector3(...start);
    const vEnd = new THREE.Vector3(...end);
    const dir = new THREE.Vector3().subVectors(vEnd, vStart);
    const len = dir.length();
    const mid: [number, number, number] = [
      (start[0] + end[0]) / 2,
      (start[1] + end[1]) / 2,
      (start[2] + end[2]) / 2,
    ];
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    return { midPoint: mid, quaternion: quat, length: len };
  }, [start, end]);

  return (
    <mesh position={midPoint} quaternion={quaternion}>
      <cylinderGeometry args={[0.045, 0.045, length, 10]} />
      <meshStandardMaterial color={bondColor} metalness={0.25} roughness={0.55} />
    </mesh>
  );
}

function CrystalScene({
  structure,
  supercell,
  autoRotate,
}: {
  structure: CrystalStructure;
  supercell: boolean;
  autoRotate: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const theme = useMemo(() => getCrystalThemeTokens(), []);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.25;
    }
  });

  const { matrix, scale, atoms, bonds, center } = useMemo(() => {
    const mat = getLatticeMatrixAngstrom(structure);
    const [a1, a2, a3] = mat;

    const repsX = supercell ? 2 : 1;
    const repsY = supercell ? 2 : 1;
    const repsZ = supercell && !structure.is2D ? 2 : 1;

    // Bounding span to normalize scene size nicely
    const len1 = Math.hypot(...a1) * repsX;
    const len2 = Math.hypot(...a2) * repsY;
    const len3 = structure.is2D ? Math.min(Math.hypot(...a3), 7.5) : Math.hypot(...a3) * repsZ;
    const maxDim = Math.max(len1, len2, len3, 2.5);
    const sc = 3.0 / maxDim;

    const atomList: AtomRender[] = [];
    const seen = new Set<string>();

    const addAtom = (element: string, fx: number, fy: number, fz: number) => {
      const cx = (fx * a1[0] + fy * a2[0] + fz * a3[0]) * sc;
      const cy = (fx * a1[1] + fy * a2[1] + fz * a3[1]) * sc;
      const cz = (fx * a1[2] + fy * a2[2] + fz * a3[2]) * sc;
      const key = `${Math.round(cx * 200)}_${Math.round(cy * 200)}_${Math.round(cz * 200)}`;
      if (seen.has(key)) return;
      seen.add(key);

      const info = getElementSSSP(element);
      atomList.push({
        element,
        position: [cx, cy, cz],
        radius: Math.max(0.14, Math.min(0.32, info.radius * 0.34 * sc)),
        color: info.color,
        covalentRadius: info.radius,
      });
    };

    for (let ix = 0; ix < repsX; ix++) {
      for (let iy = 0; iy < repsY; iy++) {
        for (let iz = 0; iz < repsZ; iz++) {
          for (const site of structure.sites) {
            addAtom(site.element, site.x + ix, site.y + iy, site.z + iz);
            // Add periodic boundary image atoms on cell faces for single unit cell clarity
            if (!supercell && structure.sites.length <= 6) {
              if (site.x < 1e-3) addAtom(site.element, 1, site.y, site.z);
              if (site.y < 1e-3) addAtom(site.element, site.x, 1, site.z);
              if (!structure.is2D && site.z < 1e-3) addAtom(site.element, site.x, site.y, 1);
              if (site.x < 1e-3 && site.y < 1e-3) addAtom(site.element, 1, 1, site.z);
              if (!structure.is2D && site.x < 1e-3 && site.z < 1e-3) addAtom(site.element, 1, site.y, 1);
              if (!structure.is2D && site.y < 1e-3 && site.z < 1e-3) addAtom(site.element, site.x, 1, 1);
              if (!structure.is2D && site.x < 1e-3 && site.y < 1e-3 && site.z < 1e-3) {
                addAtom(site.element, 1, 1, 1);
              }
            }
          }
        }
      }
    }

    // Distance-based bonds using physical covalent radii (with 1.25x tolerance)
    const bondList: { start: [number, number, number]; end: [number, number, number] }[] = [];
    if (atomList.length <= 80) {
      for (let i = 0; i < atomList.length; i++) {
        for (let j = i + 1; j < atomList.length; j++) {
          const dx = atomList[i].position[0] - atomList[j].position[0];
          const dy = atomList[i].position[1] - atomList[j].position[1];
          const dz = atomList[i].position[2] - atomList[j].position[2];
          const distAngstrom = Math.hypot(dx, dy, dz) / sc;
          const cutoff = (atomList[i].covalentRadius + atomList[j].covalentRadius) * 1.25;
          if (distAngstrom > 0.5 && distAngstrom <= cutoff) {
            bondList.push({ start: atomList[i].position, end: atomList[j].position });
          }
        }
      }
    }

    // Center on mean atom position so 2D slabs at z=0.5 sit right in frame
    const mean = atomList.reduce(
      (acc, a) => [acc[0] + a.position[0], acc[1] + a.position[1], acc[2] + a.position[2]],
      [0, 0, 0]
    );
    const n = Math.max(atomList.length, 1);
    const cen: [number, number, number] = [-mean[0] / n, -mean[1] / n, -mean[2] / n];

    return { matrix: mat, scale: sc, atoms: atomList, bonds: bondList, center: cen };
  }, [structure, supercell]);

  return (
    <group ref={groupRef}>
      <group position={center}>
        <UnitCellWireframe matrix={matrix} scale={scale} wireColor={theme.cellWireframe} />
        {atoms.map((atom, idx) => (
          <mesh key={idx} position={atom.position}>
            <sphereGeometry args={[atom.radius, 28, 28]} />
            <meshStandardMaterial color={atom.color} metalness={0.25} roughness={0.35} />
          </mesh>
        ))}
        {bonds.map((bond, idx) => (
          <BondCylinder key={idx} start={bond.start} end={bond.end} bondColor={theme.bondColor} />
        ))}
      </group>
    </group>
  );
}

export default function CrystalViewer({ structure }: CrystalViewerProps) {
  const [supercell, setSupercell] = useState(structure.sites.length <= 3);
  const [autoRotate, setAutoRotate] = useState(true);

  return (
    <div className="relative w-full h-64 sm:h-72 rounded-[var(--radius-surface)] border border-[var(--color-hairline)] bg-[var(--color-surface-recessed)] overflow-hidden">
      <Canvas>
        <PerspectiveCamera makeDefault position={[4.2, 3.2, 4.2]} fov={40} />
        <OrbitControls enablePan enableZoom enableRotate />
        <ambientLight intensity={0.85} />
        <directionalLight position={[8, 10, 6]} intensity={1.15} />
        <directionalLight position={[-8, -6, -6]} intensity={0.45} />
        <CrystalScene structure={structure} supercell={supercell} autoRotate={autoRotate} />
      </Canvas>

      {/* Top-right controls (solid architectural plates, zero glassmorphism) */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          className="zurich-btn-secondary h-7 px-2.5 text-[11px] font-medium tabular-nums"
          onClick={() => setSupercell((s) => !s)}
        >
          {supercell ? (structure.is2D ? '2×2×1 Slab' : '2×2×2 Cell') : '1×1×1 Cell'}
        </button>
        <button
          type="button"
          className="zurich-btn-secondary h-7 px-2.5 text-[11px] font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)]"
          onClick={() => setAutoRotate((r) => !r)}
        >
          {autoRotate ? 'Pause' : 'Rotate'}
        </button>
      </div>

      {/* Bottom-left element legend (clean spacing, zero decorative border-l or blur) */}
      <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-3 bg-[var(--color-surface)] px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-hairline)]">
        {structure.elements.map((el) => {
          const info = getElementSSSP(el);
          return (
            <span key={el} className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--color-ink-primary)]">
              <span
                className="h-2.5 w-2.5 rounded-[1px]"
                style={{ backgroundColor: info.color }}
              />
              {el}
            </span>
          );
        })}
        <span className="text-[11px] font-mono text-[var(--color-ink-muted)]">
          {structure.spaceGroup}
        </span>
      </div>
    </div>
  );
}
