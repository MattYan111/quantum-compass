import { CalculationConfig, CrystalStructure, ValidationIssue } from './types';
import { getElementSSSP, getRecommendedCutoffs, MAGNETIC_ELEMENTS } from './sssp';

/**
 * Computes total valence electrons from SSSP metadata for the structure.
 */
export function computeTotalValenceElectrons(structure: CrystalStructure): number {
  return structure.sites.reduce((sum, site) => sum + getElementSSSP(site.element).zValence, 0);
}

/**
 * Computes a physically safe default nbnd (occupied bands + ~35% unoccupied margin).
 */
export function computeSafeNbnd(structure: CrystalStructure, spinPolarized: boolean): number {
  const nElec = computeTotalValenceElectrons(structure);
  const occupied = spinPolarized ? Math.ceil(nElec * 0.65) : Math.ceil(nElec / 2);
  return Math.max(Math.ceil(occupied * 1.4) + 4, 12);
}

/**
 * Runs pre-flight physics & QE syntax health checks on the chosen structure and parameters.
 * Each actionable warning/error includes a one-click `applyFix` helper for beginners.
 */
export function validateCalculationConfig(
  structure: CrystalStructure,
  config: CalculationConfig
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const rec = getRecommendedCutoffs(structure.elements);
  const nElec = computeTotalValenceElectrons(structure);
  const minRequiredBands = Math.ceil(nElec / 2);
  const safeNbnd = computeSafeNbnd(structure, config.spinPolarized);

  // 1. Wavefunction cutoff vs SSSP minimum
  if (config.ecutwfc < rec.ecutwfc) {
    issues.push({
      id: 'low-ecutwfc',
      severity: 'warning',
      field: 'ecutwfc',
      title: `ecutwfc (${config.ecutwfc} Ry) is below SSSP recommendation`,
      message: `Elements [${structure.elements.join(', ')}] require at least ${rec.ecutwfc} Ry under SSSP Efficiency v1.3 to converge energies and forces reliably.`,
      fixLabel: `Set ${rec.ecutwfc} Ry`,
      applyFix: (c) => ({
        ...c,
        ecutwfc: rec.ecutwfc,
        ecutrho: Math.max(c.ecutrho, rec.ecutwfc * 8),
      }),
    });
  }

  // 2. ecutrho / ecutwfc ratio (USPP / PAW require >= 8x)
  const hasSoftPP = structure.elements.some((el) => getElementSSSP(el).family !== 'NC');
  const minRatio = hasSoftPP ? 8 : 4;
  if (config.ecutrho < config.ecutwfc * minRatio) {
    const targetRho = config.ecutwfc * minRatio;
    issues.push({
      id: 'low-ecutrho',
      severity: 'error',
      field: 'ecutrho',
      title: `ecutrho (${config.ecutrho} Ry) is too small for PAW/USPP`,
      message: `Ultrasoft and PAW pseudopotentials need ecutrho ≥ ${minRatio} × ecutwfc (${targetRho} Ry) to represent augmentation charges accurately.`,
      fixLabel: `Set ${targetRho} Ry`,
      applyFix: (c) => ({ ...c, ecutrho: Math.max(c.ecutrho, c.ecutwfc * minRatio) }),
    });
  }

  // 3. Explicit nbnd check
  if (config.nbnd > 0 && config.nbnd <= minRequiredBands) {
    issues.push({
      id: 'nbnd-too-small',
      severity: 'error',
      field: 'nbnd',
      title: `nbnd (${config.nbnd}) is insufficient for ${nElec} valence electrons`,
      message: `Your system has ${nElec} valence electrons (minimum ${minRequiredBands} occupied bands). pw.x will crash or miss conduction bands unless nbnd ≥ ${safeNbnd}.`,
      fixLabel: `Auto (${safeNbnd} bands)`,
      applyFix: (c) => ({ ...c, nbnd: 0 }),
    });
  }

  // 4. 2D material k_z and vacuum checks
  if (structure.is2D) {
    if (config.kpoints[2] > 1) {
      issues.push({
        id: '2d-kz',
        severity: 'warning',
        field: 'kpoints',
        title: `2D material has kz = ${config.kpoints[2]} (should be 1)`,
        message: 'For layered/2D structures with vacuum along c, sampling kz > 1 wastes CPU time and introduces artificial interlayer dispersion.',
        fixLabel: 'Set kz = 1',
        applyFix: (c) => ({ ...c, kpoints: [c.kpoints[0], c.kpoints[1], 1] }),
      });
    }
    if (structure.latticeParams.c < 14) {
      issues.push({
        id: '2d-vacuum',
        severity: 'warning',
        field: 'structure',
        title: `Small vacuum spacing (c = ${structure.latticeParams.c.toFixed(1)} Å)`,
        message: '2D slab calculations typically need c ≥ 15 Å to prevent spurious interactions between periodic images.',
      });
    }
    if (config.occupations === 'tetrahedra') {
      issues.push({
        id: '2d-tetrahedra',
        severity: 'error',
        field: 'occupations',
        title: 'Tetrahedra occupation fails on 2D k-meshes (kz = 1)',
        message: 'QE tetrahedron integration requires a 3D k-grid. Switch to smearing for 2D materials.',
        fixLabel: 'Use smearing',
        applyFix: (c) => ({ ...c, occupations: 'smearing' }),
      });
    }
  }

  // 5. Magnetic elements check
  const hasMagneticEl = structure.elements.some((el) => MAGNETIC_ELEMENTS.has(el));
  if (hasMagneticEl && !config.spinPolarized) {
    issues.push({
      id: 'magnetic-nspin',
      severity: 'warning',
      field: 'spinPolarized',
      title: 'Magnetic 3d element detected with spin polarization OFF',
      message: `Structure contains ${structure.elements.filter((e) => MAGNETIC_ELEMENTS.has(e)).join(', ')}. Enabling nspin = 2 with initial magnetization is strongly recommended.`,
      fixLabel: 'Enable nspin = 2',
      applyFix: (c) => {
        const mag: Record<string, number> = { ...c.startingMagnetization };
        for (const el of structure.elements) {
          if (MAGNETIC_ELEMENTS.has(el)) mag[el] = mag[el] ?? 0.5;
        }
        return { ...c, spinPolarized: true, startingMagnetization: mag, mixingBeta: 0.4 };
      },
    });
  }

  // 6. Fixed occupations on metals / magnetic systems
  if (
    config.occupations === 'fixed' &&
    (structure.category === 'metal' || structure.category === 'magnetic_metal' || config.spinPolarized)
  ) {
    issues.push({
      id: 'fixed-metal',
      severity: 'error',
      field: 'occupations',
      title: 'Fixed occupations will fail for metallic or magnetic systems',
      message: 'Metals and spin-polarized calculations require smearing (e.g., cold or gaussian) to converge the Fermi surface.',
      fixLabel: 'Switch to cold smearing',
      applyFix: (c) => ({ ...c, occupations: 'smearing', smearing: 'cold', degauss: 0.02 }),
    });
  }

  // 7. Dense k-grid check for metals
  const kTotal = config.kpoints[0] * config.kpoints[1] * config.kpoints[2];
  if ((structure.category === 'metal' || structure.category === 'magnetic_metal') && kTotal < 216) {
    issues.push({
      id: 'metal-sparse-k',
      severity: 'info',
      field: 'kpoints',
      title: `Coarse k-grid (${config.kpoints.join('×')}) for a metal`,
      message: 'Metals have sharp Fermi surfaces and typically need at least 8×8×8 to 12×12×12 k-points for accurate total energies and DOS.',
      fixLabel: 'Use 12×12×12',
      applyFix: (c) => ({ ...c, kpoints: [12, 12, 12] }),
    });
  }

  // 8. Heavy element SOC note
  const heavy = structure.elements.filter((el) => ['Au', 'Pt', 'Pb', 'Bi', 'W'].includes(el));
  if (heavy.length > 0) {
    issues.push({
      id: 'heavy-soc',
      severity: 'info',
      field: 'structure',
      title: `Heavy element (${heavy.join(', ')}) — scalar-relativistic mode`,
      message: 'This bundle uses scalar-relativistic SSSP pseudopotentials. For publication band structures of 5d/6p elements, consider fully-relativistic SOC (lspinorb = .true.).',
    });
  }

  return issues;
}
