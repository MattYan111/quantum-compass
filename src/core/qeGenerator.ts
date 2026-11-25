import JSZip from 'jszip';
import { CalculationConfig, CrystalStructure, GeneratedBundle, GeneratedFile } from './types';
import { getElementSSSP } from './sssp';
import { getHighSymmetryKPath, getLatticeMatrixAngstrom } from './kpath';
import { computeSafeNbnd, computeTotalValenceElectrons } from './validator';

const ANGSTROM_TO_BOHR = 1.8897259886;

export function sanitizePrefix(formula: string): string {
  const clean = formula.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return clean || 'qe_calc';
}

function buildCellBlock(structure: CrystalStructure): { celldmLines: string; cellParametersCard: string } {
  const { a, b, c } = structure.latticeParams;

  if (structure.ibrav === 0) {
    const matrix = getLatticeMatrixAngstrom(structure);
    const rows = matrix
      .map((row) => `  ${row[0].toFixed(10)}  ${row[1].toFixed(10)}  ${row[2].toFixed(10)}`)
      .join('\n');
    return {
      celldmLines: '',
      cellParametersCard: `\nCELL_PARAMETERS {angstrom}\n${rows}\n`,
    };
  }

  if (structure.ibrav === 1 || structure.ibrav === 2 || structure.ibrav === 3) {
    return {
      celldmLines: `  celldm(1) = ${(a * ANGSTROM_TO_BOHR).toFixed(8)}`,
      cellParametersCard: '',
    };
  }

  if (structure.ibrav === 4 || structure.ibrav === 6) {
    return {
      celldmLines: `  celldm(1) = ${(a * ANGSTROM_TO_BOHR).toFixed(8)}\n  celldm(3) = ${(c / a).toFixed(8)}`,
      cellParametersCard: '',
    };
  }

  if (structure.ibrav === 8) {
    return {
      celldmLines: `  celldm(1) = ${(a * ANGSTROM_TO_BOHR).toFixed(8)}\n  celldm(2) = ${(b / a).toFixed(8)}\n  celldm(3) = ${(c / a).toFixed(8)}`,
      cellParametersCard: '',
    };
  }

  // Fallback to explicit CELL_PARAMETERS
  const matrix = getLatticeMatrixAngstrom(structure);
  const rows = matrix
    .map((row) => `  ${row[0].toFixed(10)}  ${row[1].toFixed(10)}  ${row[2].toFixed(10)}`)
    .join('\n');
  return {
    celldmLines: '',
    cellParametersCard: `\nCELL_PARAMETERS {angstrom}\n${rows}\n`,
  };
}

function buildSystemNamelist(
  structure: CrystalStructure,
  config: CalculationConfig,
  options: { includeNbnd?: boolean; forceSmearing?: boolean; forceTetrahedra?: boolean } = {}
): string {
  const { celldmLines } = buildCellBlock(structure);
  const effectiveNbnd = config.nbnd > 0 ? config.nbnd : computeSafeNbnd(structure, config.spinPolarized);

  const lines: string[] = [
    `  ibrav = ${structure.ibrav}`,
    ...(celldmLines ? [celldmLines] : []),
    `  nat = ${structure.sites.length}`,
    `  ntyp = ${structure.elements.length}`,
    `  ecutwfc = ${config.ecutwfc}`,
    `  ecutrho = ${config.ecutrho}`,
  ];

  if (options.forceTetrahedra) {
    lines.push(`  occupations = 'tetrahedra'`);
  } else if (options.forceSmearing || config.occupations === 'smearing') {
    lines.push(`  occupations = 'smearing'`);
    lines.push(`  smearing = '${config.smearing}'`);
    lines.push(`  degauss = ${config.degauss}`);
  } else {
    lines.push(`  occupations = '${config.occupations}'`);
  }

  if (config.spinPolarized) {
    lines.push(`  nspin = 2`);
    structure.elements.forEach((el, idx) => {
      const mag = config.startingMagnetization[el];
      if (mag !== undefined && mag !== 0) {
        lines.push(`  starting_magnetization(${idx + 1}) = ${mag.toFixed(2)}`);
      }
    });
  }

  if (options.includeNbnd) {
    lines.push(`  nbnd = ${effectiveNbnd}`);
  }

  return `&SYSTEM\n${lines.join('\n')}\n/`;
}

function buildAtomicCards(structure: CrystalStructure, config: CalculationConfig): string {
  const speciesLines = structure.elements
    .map((el) => {
      const info = getElementSSSP(el);
      const upf = config.pseudopotentialFiles[el] || info.upf;
      return `  ${el.padEnd(3)} ${info.mass.toFixed(4).padStart(8)}  ${upf}`;
    })
    .join('\n');

  const posLines = structure.sites
    .map(
      (s) =>
        `  ${s.element.padEnd(3)} ${s.x.toFixed(10).padStart(14)}  ${s.y.toFixed(10).padStart(14)}  ${s.z.toFixed(10).padStart(14)}`
    )
    .join('\n');

  const { cellParametersCard } = buildCellBlock(structure);

  return `ATOMIC_SPECIES\n${speciesLines}\n\nATOMIC_POSITIONS {crystal}\n${posLines}\n${cellParametersCard}`;
}

function generateVcRelaxInput(structure: CrystalStructure, config: CalculationConfig, prefix: string): string {
  const cellDofree = structure.is2D ? `  cell_dofree = '2Dxy'\n` : '';
  return `&CONTROL
  calculation = 'vc-relax'
  prefix = '${prefix}'
  outdir = './tmp'
  pseudo_dir = './pseudo'
  verbosity = 'high'
  tprnfor = .true.
  tstress = .true.
/
${buildSystemNamelist(structure, config)}
&ELECTRONS
  conv_thr = ${config.convThr}
  mixing_beta = ${config.mixingBeta}
/
&IONS
  ion_dynamics = 'bfgs'
/
&CELL
  cell_dynamics = 'bfgs'
${cellDofree}/
${buildAtomicCards(structure, config)}
K_POINTS {automatic}
  ${config.kpoints[0]} ${config.kpoints[1]} ${config.kpoints[2]}  0 0 0
`;
}

function generateScfInput(structure: CrystalStructure, config: CalculationConfig, prefix: string): string {
  return `&CONTROL
  calculation = 'scf'
  prefix = '${prefix}'
  outdir = './tmp'
  pseudo_dir = './pseudo'
  verbosity = 'high'
/
${buildSystemNamelist(structure, config)}
&ELECTRONS
  conv_thr = ${config.convThr}
  mixing_beta = ${config.mixingBeta}
/
${buildAtomicCards(structure, config)}
K_POINTS {automatic}
  ${config.kpoints[0]} ${config.kpoints[1]} ${config.kpoints[2]}  0 0 0
`;
}

function generateBandsNscfInput(
  structure: CrystalStructure,
  config: CalculationConfig,
  prefix: string
): { content: string; kpathNote?: string } {
  const { points, note } = getHighSymmetryKPath(structure, config.kpathDensity);
  const kpathLines = points
    .map(
      (pt) =>
        `  ${pt.x.toFixed(8).padStart(11)}  ${pt.y.toFixed(8).padStart(11)}  ${pt.z.toFixed(8).padStart(11)}  ${String(pt.npoints).padStart(3)}  ! ${pt.label}`
    )
    .join('\n');

  const content = `&CONTROL
  calculation = 'bands'
  prefix = '${prefix}'
  outdir = './tmp'
  pseudo_dir = './pseudo'
  verbosity = 'high'
/
${buildSystemNamelist(structure, config, { includeNbnd: true })}
&ELECTRONS
  conv_thr = ${config.convThr}
/
${buildAtomicCards(structure, config)}
K_POINTS {crystal_b}
${points.length}
${kpathLines}
`;
  return { content, kpathNote: note };
}

function generateBandsPostInput(prefix: string, spinComponent?: 1 | 2): string {
  const suffix = spinComponent === 1 ? '_up' : spinComponent === 2 ? '_dn' : '';
  const spinLine = spinComponent ? `\n  spin_component = ${spinComponent}` : '';
  return `&BANDS
  prefix = '${prefix}'
  outdir = './tmp'
  filband = '${prefix}.bands${suffix}.dat'${spinLine}
  lsym = .true.
/
`;
}

function generateDosNscfInput(structure: CrystalStructure, config: CalculationConfig, prefix: string): string {
  const mult = Math.max(1, Math.round(config.dosKpointsMultiplier));
  const denseK: [number, number, number] = [
    config.kpoints[0] * mult,
    config.kpoints[1] * mult,
    // Never double kz for 2D structures!
    structure.is2D ? 1 : config.kpoints[2] * mult,
  ];

  // Use tetrahedra for 3D systems; keep smearing for 2D slabs where kz = 1
  const useTetrahedra = !structure.is2D;

  return `&CONTROL
  calculation = 'nscf'
  prefix = '${prefix}'
  outdir = './tmp'
  pseudo_dir = './pseudo'
  verbosity = 'high'
/
${buildSystemNamelist(structure, config, {
  includeNbnd: true,
  forceTetrahedra: useTetrahedra,
  forceSmearing: !useTetrahedra,
})}
&ELECTRONS
  conv_thr = ${config.convThr}
/
${buildAtomicCards(structure, config)}
K_POINTS {automatic}
  ${denseK[0]} ${denseK[1]} ${denseK[2]}  0 0 0
`;
}

function generateDosPostInput(prefix: string): string {
  return `&DOS
  prefix = '${prefix}'
  outdir = './tmp'
  fildos = '${prefix}.dos'
  DeltaE = 0.05
/
`;
}

function generateDownloadPPScript(
  pseudopotentials: GeneratedBundle['pseudopotentials']
): string {
  const downloads = pseudopotentials
    .map(
      (pp) =>
        `echo "Downloading ${pp.filename}..."\ncurl -fSL "${pp.url}" -o "pseudo/${pp.filename}"`
    )
    .join('\n\n');

  return `#!/usr/bin/env bash
set -euo pipefail

mkdir -p pseudo

${downloads}

echo "All pseudopotentials downloaded to ./pseudo/"
`;
}

function generateRunScript(
  files: GeneratedFile[],
  prefix: string
): string {
  const hasFile = (name: string) => files.some((f) => f.filename === name);
  const commands: string[] = [
    `#!/usr/bin/env bash`,
    `set -euo pipefail`,
    ``,
    `# Customize MPI ranks if running on a multi-core machine or cluster`,
    `NP="\${NP:-4}"`,
    `MPIRUN="\${MPIRUN:-mpirun -np $NP}"`,
    ``,
    `mkdir -p tmp pseudo`,
    ``,
    `if [ -z "$(ls -A pseudo 2>/dev/null)" ]; then`,
    `  echo "Pseudopotentials missing in ./pseudo/. Running ./download_pp.sh first..."`,
    `  bash ./download_pp.sh`,
    `fi`,
    ``,
  ];

  if (hasFile('vc_relax.in')) {
    commands.push(
      `echo "[Step] Running variable-cell relaxation (vc-relax)..."`,
      `$MPIRUN pw.x -in vc_relax.in > vc_relax.out`,
      `echo "Note: Review vc_relax.out and update relaxed cell/positions in scf.in before production runs."`,
      ``
    );
  }

  commands.push(
    `echo "[Step] Running SCF ground-state calculation..."`,
    `$MPIRUN pw.x -in scf.in > scf.out`,
    ``
  );

  if (hasFile('bands_nscf.in')) {
    commands.push(
      `echo "[Step] Running non-SCF bands calculation..."`,
      `$MPIRUN pw.x -in bands_nscf.in > bands_nscf.out`
    );
    if (hasFile('bands_up.in')) {
      commands.push(
        `echo "[Step] Post-processing spin-up and spin-down bands (bands.x)..."`,
        `$MPIRUN bands.x -in bands_up.in > bands_up.out`,
        `$MPIRUN bands.x -in bands_dn.in > bands_dn.out`,
        ``
      );
    } else {
      commands.push(
        `echo "[Step] Post-processing band structure (bands.x)..."`,
        `$MPIRUN bands.x -in bands.in > bands.out`,
        ``
      );
    }
  }

  if (hasFile('dos_nscf.in')) {
    commands.push(
      `echo "[Step] Running dense k-mesh NSCF for DOS..."`,
      `$MPIRUN pw.x -in dos_nscf.in > dos_nscf.out`,
      `echo "[Step] Post-processing DOS (dos.x)..."`,
      `$MPIRUN dos.x -in dos.in > dos.out`,
      ``
    );
  }

  commands.push(
    `echo "All Quantum ESPRESSO calculations finished!"`,
    `echo "Upload scf.out, ${prefix}.bands*.dat.gnu, bands*.out, and ${prefix}.dos back into Quantum Compass to visualize results."`
  );

  return `${commands.join('\n')}\n`;
}

function generateReadme(
  structure: CrystalStructure,
  config: CalculationConfig,
  prefix: string,
  files: GeneratedFile[]
): string {
  const fileList = files.map((f) => `  - ${f.filename.padEnd(18)} : ${f.description}`).join('\n');
  return `Quantum Compass — Quantum ESPRESSO Calculation Bundle
=====================================================

Material : ${structure.name} (${structure.formula})
Space Grp: ${structure.spaceGroup}
Workflow : ${config.workflow}
Cutoffs  : ecutwfc = ${config.ecutwfc} Ry, ecutrho = ${config.ecutrho} Ry
K-mesh   : ${config.kpoints.join(' x ')} ${structure.is2D ? '(2D slab)' : '(3D bulk)'}
Spin     : ${config.spinPolarized ? 'Spin-polarized (nspin = 2)' : 'Non-spin-polarized'}

Files Included
--------------
${fileList}

Quick Start (Linux / macOS / HPC Cluster)
-----------------------------------------
1. Make scripts executable:
   chmod +x download_pp.sh run.sh

2. Download SSSP pseudopotentials into ./pseudo/:
   ./download_pp.sh

3. Run the Quantum ESPRESSO workflow (adjust NP for your CPU cores):
   NP=4 ./run.sh

4. Visualize your results:
   Return to Quantum Compass -> Step 4 (Outputs & Plots) and upload:
   - scf.out
   - ${prefix}.bands.dat.gnu (and optionally bands.out for exact k-point labels)
   - ${prefix}.dos
`;
}

/**
 * Generates the complete, workflow-aware Quantum ESPRESSO calculation bundle.
 */
export function generateQEBundle(
  structure: CrystalStructure,
  config: CalculationConfig
): GeneratedBundle {
  const prefix = sanitizePrefix(structure.formula);
  const files: GeneratedFile[] = [];
  let kpathNote: string | undefined;

  const includeVcRelax = config.includeVcRelax || config.workflow === 'vc_relax_bands_dos';
  const includeBands =
    config.workflow === 'bands' ||
    config.workflow === 'bands_dos' ||
    config.workflow === 'vc_relax_bands_dos';
  const includeDos =
    config.workflow === 'dos' ||
    config.workflow === 'bands_dos' ||
    config.workflow === 'vc_relax_bands_dos';

  if (includeVcRelax) {
    files.push({
      filename: 'vc_relax.in',
      content: generateVcRelaxInput(structure, config, prefix),
      program: 'pw.x',
      description: 'Variable-cell structural relaxation (BFGS)',
    });
  }

  files.push({
    filename: 'scf.in',
    content: generateScfInput(structure, config, prefix),
    program: 'pw.x',
    description: 'Self-consistent field (SCF) ground-state calculation',
  });

  if (includeBands) {
    const bandsNscf = generateBandsNscfInput(structure, config, prefix);
    kpathNote = bandsNscf.kpathNote;
    files.push({
      filename: 'bands_nscf.in',
      content: bandsNscf.content,
      program: 'pw.x',
      description: 'Non-SCF eigenvalue calculation along high-symmetry k-path',
    });
    if (config.spinPolarized) {
      files.push({
        filename: 'bands_up.in',
        content: generateBandsPostInput(prefix, 1),
        program: 'bands.x',
        description: 'Spin-up band structure post-processing (spin_component = 1)',
      });
      files.push({
        filename: 'bands_dn.in',
        content: generateBandsPostInput(prefix, 2),
        program: 'bands.x',
        description: 'Spin-down band structure post-processing (spin_component = 2)',
      });
    } else {
      files.push({
        filename: 'bands.in',
        content: generateBandsPostInput(prefix),
        program: 'bands.x',
        description: 'Extract plottable band structure (.bands.dat & .bands.dat.gnu)',
      });
    }
  }

  if (includeDos) {
    files.push({
      filename: 'dos_nscf.in',
      content: generateDosNscfInput(structure, config, prefix),
      program: 'pw.x',
      description: `Dense k-mesh non-SCF calculation for DOS (${structure.is2D ? '2D smearing' : 'tetrahedra'})`,
    });
    files.push({
      filename: 'dos.in',
      content: generateDosPostInput(prefix),
      program: 'dos.x',
      description: 'Compute electronic density of states (.dos)',
    });
  }

  const pseudopotentials = structure.elements.map((el) => {
    const info = getElementSSSP(el);
    return {
      element: el,
      filename: config.pseudopotentialFiles[el] || info.upf,
      url: info.url,
      recommendedEcutwfc: info.ecutwfc,
      recommendedEcutrho: info.ecutrho,
      zValence: info.zValence,
    };
  });

  files.push({
    filename: 'download_pp.sh',
    content: generateDownloadPPScript(pseudopotentials),
    program: 'shell',
    description: 'Download recommended SSSP pseudopotentials into ./pseudo/',
  });

  files.push({
    filename: 'run.sh',
    content: generateRunScript(files, prefix),
    program: 'shell',
    description: 'One-command sequential QE execution script',
  });

  files.push({
    filename: 'README.txt',
    content: generateReadme(structure, config, prefix, files),
    program: 'doc',
    description: 'Quick-start instructions for running on Linux/macOS/HPC',
  });

  return {
    prefix,
    files,
    pseudopotentials,
    estimatedNbnd: config.nbnd > 0 ? config.nbnd : computeSafeNbnd(structure, config.spinPolarized),
    totalValenceElectrons: computeTotalValenceElectrons(structure),
    kpathNote,
  };
}

/**
 * Packages the generated bundle into a real .zip Blob ready for one-click download.
 */
export async function createZipBlob(bundle: GeneratedBundle): Promise<Blob> {
  const zip = new JSZip();
  const folder = zip.folder(`${bundle.prefix}_qe_bundle`) ?? zip;

  for (const file of bundle.files) {
    folder.file(file.filename, file.content, {
      unixPermissions: file.filename.endsWith('.sh') ? '755' : '644',
    });
  }

  return zip.generateAsync({ type: 'blob' });
}
