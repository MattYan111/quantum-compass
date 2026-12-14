import { describe, expect, it } from 'vitest';
import { PRESET_LIST, PRESET_STRUCTURES, buildDefaultConfig, applyPrecisionTier } from '../presets';
import { getHighSymmetryKPath, getLatticeMatrixAngstrom } from '../kpath';
import { parseCIF, cleanElementSymbol } from '../cifParser';
import { validateCalculationConfig, computeTotalValenceElectrons } from '../validator';
import { generateQEBundle } from '../qeGenerator';
import {
  classifyQEOutputFile,
  parsePWOutput,
  parseBandsData,
  parseBandsOutTicks,
  parseDOSData,
  analyzeBandGap,
  parseQEOutputs,
} from '../qeParser';
import { DEMO_DATASETS } from '../demos';
import { computeAutoEnergyWindow, computeFullEnergyWindow } from '../plotRange';
import { classifyMPQuery, mpDocToCrystalStructure } from '../materialsProject';
import { parseAssistantPrompt } from '../assistant';
import { handleApiRequest } from '../../../worker/index';

describe('Preset Crystal Structures & Bravais Conventions', () => {
  it('all 13 presets pass default validation with zero errors', () => {
    for (const preset of PRESET_LIST) {
      const config = buildDefaultConfig(preset);
      const issues = validateCalculationConfig(preset, config);
      const errors = issues.filter((i) => i.severity === 'error');
      expect(errors, `Preset ${preset.id} had errors: ${errors.map((e) => e.title).join(', ')}`).toHaveLength(0);
    }
  });

  it('FCC & BCC monatomic metals use true 1-atom primitive cells (no overlapping atoms)', () => {
    for (const id of ['cu', 'al', 'au', 'ni']) {
      const s = PRESET_STRUCTURES[id];
      expect(s.ibrav).toBe(2);
      expect(s.sites).toHaveLength(1);
    }
    const fe = PRESET_STRUCTURES.fe;
    expect(fe.ibrav).toBe(3);
    expect(fe.sites).toHaveLength(1);
  });

  it('2D presets have >= 15 A vacuum and kz = 1 default k-mesh', () => {
    for (const id of ['graphene', 'hbn', 'mos2']) {
      const s = PRESET_STRUCTURES[id];
      expect(s.is2D).toBe(true);
      expect(s.latticeParams.c).toBeGreaterThanOrEqual(15);
      const cfg = buildDefaultConfig(s);
      expect(cfg.kpoints[2]).toBe(1);
    }
  });

  it('BCC k-path crystal_b coordinates map to exact Cartesian H, N, P points under QE ibrav=3', () => {
    const fe = PRESET_STRUCTURES.fe;
    const a = fe.latticeParams.a;
    // QE ibrav=3 reciprocal vectors in units of (2*pi/a):
    // b1 = (1, 0, 1), b2 = (-1, 1, 0), b3 = (0, -1, 1)
    const toCart = (c1: number, c2: number, c3: number): [number, number, number] => [
      c1 - c2,
      c2 - c3,
      c1 + c3,
    ];
    const norm = (v: [number, number, number]) => Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2);

    const { points } = getHighSymmetryKPath(fe, 20);
    const H = points.find((p) => p.label === 'H')!;
    const N = points.find((p) => p.label === 'N')!;
    const P = points.find((p) => p.label === 'P')!;

    expect(norm(toCart(H.x, H.y, H.z))).toBeCloseTo(1.0, 6); // |H| = 2pi/a
    expect(norm(toCart(N.x, N.y, N.z))).toBeCloseTo(Math.SQRT1_2, 6); // |N| = (2pi/a)/sqrt(2)
    expect(norm(toCart(P.x, P.y, P.z))).toBeCloseTo(Math.sqrt(3) / 2, 6); // |P| = (2pi/a)*sqrt(3)/2

    // Also verify real-space lattice volume for BCC primitive cell = a^3 / 2
    const [v1, v2, v3] = getLatticeMatrixAngstrom(fe);
    const vol = Math.abs(
      v1[0] * (v2[1] * v3[2] - v2[2] * v3[1]) -
        v1[1] * (v2[0] * v3[2] - v2[2] * v3[0]) +
        v1[2] * (v2[0] * v3[1] - v2[1] * v3[0])
    );
    expect(vol).toBeCloseTo((a ** 3) / 2, 4);
  });
});

describe('CIF Parser (Symmetry Expansion, Oxidation Cleaning, Cartesian Conversion)', () => {
  it('cleans oxidation states and numeric site labels', () => {
    expect(cleanElementSymbol('Fe3+')).toBe('Fe');
    expect(cleanElementSymbol('O2-')).toBe('O');
    expect(cleanElementSymbol('Si1')).toBe('Si');
    expect(cleanElementSymbol('CL2')).toBe('Cl');
  });

  it('expands Wyckoff positions using _symmetry_equiv_pos_as_xyz and deduplicates sites', () => {
    const fccCif = `
data_Cu_FCC
_cell_length_a 3.615(1)
_cell_length_b 3.615
_cell_length_c 3.615
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
_symmetry_space_group_name_H-M 'F m -3 m'
loop_
_symmetry_equiv_pos_as_xyz
'x, y, z'
'x, y+1/2, z+1/2'
'x+1/2, y, z+1/2'
'x+1/2, y+1/2, z'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
Cu1 Cu1+ 0.0 0.0 0.0
`;
    const res = parseCIF(fccCif);
    expect(res.error).toBeUndefined();
    expect(res.structure).not.toBeNull();
    expect(res.structure!.ibrav).toBe(0);
    expect(res.structure!.sites).toHaveLength(4);
    expect(res.structure!.elements).toEqual(['Cu']);
    expect(res.structure!.formula).toBe('Cu4');
  });

  it('converts Cartesian CIF coordinates (_atom_site_Cartn_*) to fractional', () => {
    const cartCif = `
data_SimpleBox
_cell_length_a 4.0
_cell_length_b 4.0
_cell_length_c 4.0
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
loop_
_atom_site_label
_atom_site_Cartn_x
_atom_site_Cartn_y
_atom_site_Cartn_z
Si1 0.0 0.0 0.0
Si2 2.0 2.0 2.0
`;
    const res = parseCIF(cartCif);
    expect(res.structure).not.toBeNull();
    expect(res.structure!.sites[1].x).toBeCloseTo(0.5, 5);
    expect(res.structure!.sites[1].y).toBeCloseTo(0.5, 5);
    expect(res.structure!.sites[1].z).toBeCloseTo(0.5, 5);
  });
});

describe('QE Input Generator & Validator', () => {
  it('generates only files matching the chosen workflow and includes nspin=2 for Iron', () => {
    const fe = PRESET_STRUCTURES.fe;
    const cfg = { ...buildDefaultConfig(fe), workflow: 'scf' as const };
    const bundle = generateQEBundle(fe, cfg);

    const names = bundle.files.map((f) => f.filename);
    expect(names).toContain('scf.in');
    expect(names).not.toContain('bands_nscf.in');
    expect(names).not.toContain('dos_nscf.in');
    expect(names).toContain('run.sh');
    expect(names).toContain('download_pp.sh');

    const scf = bundle.files.find((f) => f.filename === 'scf.in')!.content;
    expect(scf).toContain('nspin = 2');
    expect(scf).toContain('starting_magnetization(1) = 0.60');
    expect(bundle.estimatedNbnd).toBeGreaterThan(computeTotalValenceElectrons(fe) / 2);
  });

  it('preserves kz = 1 and avoids tetrahedra in 2D DOS NSCF', () => {
    const gr = PRESET_STRUCTURES.graphene;
    const cfg = buildDefaultConfig(gr);
    const bundle = generateQEBundle(gr, cfg);
    const dosNscf = bundle.files.find((f) => f.filename === 'dos_nscf.in')!.content;

    expect(dosNscf).toContain('24 24 1  0 0 0');
    expect(dosNscf).not.toContain("occupations = 'tetrahedra'");
    expect(dosNscf).toContain("occupations = 'smearing'");
  });

  it('validator catches bad ecutrho, missing nspin, and auto-fixes them cleanly', () => {
    const fe = PRESET_STRUCTURES.fe;
    let cfg = {
      ...buildDefaultConfig(fe),
      ecutwfc: 30,
      ecutrho: 120, // too small for PAW
      spinPolarized: false,
      occupations: 'fixed' as const,
    };

    const issues = validateCalculationConfig(fe, cfg);
    expect(issues.some((i) => i.id === 'low-ecutwfc')).toBe(true);
    expect(issues.some((i) => i.id === 'low-ecutrho')).toBe(true);
    expect(issues.some((i) => i.id === 'magnetic-nspin')).toBe(true);
    expect(issues.some((i) => i.id === 'fixed-metal')).toBe(true);

    // Apply all auto-fixes
    for (const issue of issues) {
      if (issue.applyFix) cfg = issue.applyFix(cfg);
    }
    const afterIssues = validateCalculationConfig(fe, cfg);
    expect(afterIssues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(cfg.spinPolarized).toBe(true);
  });

  it('applyPrecisionTier scales cutoffs/k-grid while keeping kz = 1 for 2D materials', () => {
    const gr = PRESET_STRUCTURES.graphene;
    const std = buildDefaultConfig(gr);
    const fast = applyPrecisionTier(gr, std, 'fast');
    const acc = applyPrecisionTier(gr, std, 'accurate');

    expect(fast.kpoints[2]).toBe(1);
    expect(acc.kpoints[2]).toBe(1);
    expect(acc.ecutwfc).toBeGreaterThan(std.ecutwfc);
    expect(acc.ecutrho).toBe(acc.ecutwfc * 8);
    expect(acc.convThr).toBe('1.0d-10');
  });
});

describe('QE Output Parser (pw.out, bands.dat/.gnu, bands.out, 3-col & 4-col DOS)', () => {
  it('parses pw.x output including convergence, energy, Fermi energy, and magnetization', () => {
    const samplePw = `
     Program PWSCF v.7.2 starts on 1Jan2026
     total energy              =    -248.19000000 Ry
!    total energy              =    -248.19452000 Ry
     the Fermi energy is    12.6421 ev
     total magnetization       =     2.22 Bohr mag/cell
     convergence has been achieved in  11 iterations
     PWSCF        :     12.30s CPU     14.80s WALL
   JOB DONE.
`;
    const parsed = parsePWOutput(samplePw);
    expect(parsed.converged).toBe(true);
    expect(parsed.totalEnergyRy).toBeCloseTo(-248.19452, 5);
    expect(parsed.fermiEnergyEv).toBeCloseTo(12.6421, 4);
    expect(parsed.totalMagnetization).toBeCloseTo(2.22, 2);
    expect(parsed.scfIterations).toBe(11);
  });

  it('distinguishes 3-column non-spin DOS (does NOT plot Int dos as dosDown) from 4-column spin DOS', () => {
    const nonSpinDos = `
#  E (eV)   dos(E)     Int dos(E) EFermi =    6.320 eV
 -1.000   1.200E+00   4.000E+00
  0.000   0.000E+00   8.000E+00
  1.000   1.500E+00   9.500E+00
`;
    const d1 = parseDOSData(nonSpinDos);
    expect(d1).not.toBeNull();
    expect(d1!.spinPolarized).toBe(false);
    expect(d1!.dosTotal).toEqual([1.2, 0.0, 1.5]);
    expect(d1!.integratedDos).toEqual([4.0, 8.0, 9.5]);
    expect(d1!.dosDown).toBeUndefined();
    expect(d1!.fermiEnergy).toBeCloseTo(6.32, 3);

    const spinDos = `
#  E (eV)   dosup(E)   dosdw(E)   Int dos(E) EFermi =   12.640 eV
 12.000   1.100E+00   0.800E+00   13.000E+00
 12.640   0.500E+00   1.900E+00   16.000E+00
`;
    const d2 = parseDOSData(spinDos);
    expect(d2).not.toBeNull();
    expect(d2!.spinPolarized).toBe(true);
    expect(d2!.dosUp).toEqual([1.1, 0.5]);
    expect(d2!.dosDown).toEqual([0.8, 1.9]);
    expect(d2!.integratedDos).toEqual([13.0, 16.0]);
  });

  it('parses bands.dat.gnu sequential band blocks and bands.out high-symmetry ticks', () => {
    const gnu = `
0.0000  -1.000
0.5000  -0.500
1.0000  -0.200

0.0000   1.200
0.5000   0.800
1.0000   1.500
`;
    const bandsOut = `
high-symmetry point:  0.0000 0.0000 0.0000   x coordinate   0.0000
high-symmetry point:  0.5000 0.0000 0.5000   x coordinate   1.0000
`;
    const ticks = parseBandsOutTicks(bandsOut);
    const parsed = parseBandsData(gnu, 0.0, ticks);
    expect(parsed).not.toBeNull();
    expect(parsed!.bands).toHaveLength(2);
    expect(parsed!.bands[0]).toEqual([-1.0, -0.5, -0.2]);
    expect(parsed!.bands[1]).toEqual([1.2, 0.8, 1.5]);
    expect(parsed!.ticks[0].label).toBe('Γ');

    const gap = analyzeBandGap(parsed!);
    expect(gap.isMetal).toBe(false);
    expect(gap.value).toBeCloseTo(1.0, 4); // CBM 0.8 - VBM (-0.2) = 1.0
    expect(gap.isDirect).toBe(false); // VBM at k=1.0, CBM at k=0.5
  });

  it('correctly classifies a Fermi-crossing band as Metal (gap = 0)', () => {
    const metalBands = parseBandsData(
      `
0.0  -1.5
0.5  -0.3
1.0   0.8
`,
      0.0
    )!;
    const gap = analyzeBandGap(metalBands);
    expect(gap.isMetal).toBe(true);
    expect(gap.value).toBe(0);
  });

  it('parses bands.dat format with true Euclidean reciprocal-space distances', () => {
    const bandsDat = `
 &plot nbnd=   2, nks=   3 /
   0.000000  0.000000  0.000000
  -2.000  2.000
   0.500000  0.000000  0.000000
  -1.500  1.500
   0.500000  0.500000  0.000000
  -1.000  1.200
`;
    const parsed = parseBandsData(bandsDat, 0.0);
    expect(parsed).not.toBeNull();
    expect(parsed!.kpoints).toEqual([0, 0.5, 1.0]);
    expect(parsed!.bands[0]).toEqual([-2.0, -1.5, -1.0]);
    expect(parsed!.bands[1]).toEqual([2.0, 1.5, 1.2]);
  });

  it('built-in real DFT demos have exact Gamma symmetry, real indirect Si gap, and spin-split Fe bands', () => {
    const siDemo = DEMO_DATASETS.find((d) => d.id === 'demo-si')!;
    const feDemo = DEMO_DATASETS.find((d) => d.id === 'demo-fe')!;
    const grDemo = DEMO_DATASETS.find((d) => d.id === 'demo-graphene')!;

    expect(siDemo.result.bandGap?.isMetal).toBe(false);
    expect(siDemo.result.bandGap?.isDirect).toBe(false);
    expect(siDemo.result.bandGap?.value).toBeGreaterThan(0.5);
    expect(siDemo.result.bandGap?.value).toBeLessThan(0.75);

    expect(feDemo.result.bandGap?.isMetal).toBe(true);
    expect(feDemo.result.dosData?.spinPolarized).toBe(true);
    expect(feDemo.result.bandData?.bandsDown?.length).toBeGreaterThan(4);
    expect(feDemo.result.totalMagnetization).toBeGreaterThan(2.0);
    expect(grDemo.result.bandGap?.isMetal).toBe(true);

    // Verify exact crystal symmetry: E(Gamma_1) === E(Gamma_2) for every band!
    for (const demo of [siDemo, feDemo, grDemo]) {
      const bd = demo.result.bandData!;
      const gTicks = bd.ticks.filter((t) => t.label === 'Γ');
      expect(gTicks.length).toBeGreaterThanOrEqual(2);
      const nearestIdx = (pos: number) =>
        bd.kpoints.reduce((best, k, i) => (Math.abs(k - pos) < Math.abs(bd.kpoints[best] - pos) ? i : best), 0);
      const i1 = nearestIdx(gTicks[0].position);
      const i2 = nearestIdx(gTicks[1].position);
      for (const band of bd.bands) {
        expect(band[i1]).toBeCloseTo(band[i2], 2);
      }
    }
  });

  it('parseQEOutputs combines pwOutput + dosData seamlessly', () => {
    const combined = parseQEOutputs({
      pwOutput: `! total energy = -22.84 Ry\n the Fermi energy is 6.32 ev\n convergence has been achieved in 6 iterations`,
      dosData: `# E (eV) dos(E) Int dos(E)\n 5.0 1.2 4.0\n 6.32 0.0 8.0`,
    });
    expect(combined.converged).toBe(true);
    expect(combined.fermiEnergyEv).toBeCloseTo(6.32, 2);
    expect(combined.dosData?.fermiEnergy).toBeCloseTo(6.32, 2);
  });

  it('computeAutoEnergyWindow adapts cleanly to Si, Fe, and Graphene without clipping valence bands', () => {
    const siDemo = DEMO_DATASETS.find((d) => d.id === 'demo-si')!;
    const feDemo = DEMO_DATASETS.find((d) => d.id === 'demo-fe')!;
    const grDemo = DEMO_DATASETS.find((d) => d.id === 'demo-graphene')!;

    const [siLo, siHi] = computeAutoEnergyWindow(siDemo.result.bandData, siDemo.result.dosData, siDemo.result.bandGap);
    expect(siLo).toBeLessThanOrEqual(-12); // covers full Si valence bottom (~-12 eV)
    expect(siHi).toBeGreaterThanOrEqual(6);

    const [feLo, feHi] = computeAutoEnergyWindow(feDemo.result.bandData, feDemo.result.dosData, feDemo.result.bandGap);
    expect(feLo).toBeLessThanOrEqual(-9); // covers full Fe valence bottom (~-8.5 eV)
    expect(feLo).toBeGreaterThanOrEqual(-11); // ignores deep PAW 3s/3p semicore bands
    expect(feHi).toBeGreaterThanOrEqual(6);

    const [grFullLo, grFullHi] = computeFullEnergyWindow(grDemo.result.bandData, grDemo.result.dosData);
    expect(grFullLo).toBeLessThanOrEqual(-20); // covers full Graphene sigma bottom (~-19.6 eV)
    expect(grFullHi).toBeGreaterThanOrEqual(12);
  });

  it('auto-classifies dropped QE output files accurately across all 5 slots', () => {
    expect(classifyQEOutputFile('scf.out', 'Program PWSCF v.7.6\n! total energy = -22.84 Ry')).toBe('pwOutput');
    expect(classifyQEOutputFile('bands_up.out', 'Program BANDS v.7.6\nhigh-symmetry point: 0 0 0 x coordinate 0.0')).toBe('bandsOut');
    expect(classifyQEOutputFile('fe.bands_up.dat.gnu', '0.0000 -2.100\n0.5000 -1.500')).toBe('bandsData');
    expect(classifyQEOutputFile('fe.bands_dn.dat.gnu', '0.0000 -0.800\n0.5000  0.400')).toBe('bandsDataDown');
    expect(classifyQEOutputFile('fe.dos', '# E (eV) dosup(E) dosdw(E) Int dos(E) EFermi = 17.49 eV\n17.0 1.2 0.8 7.0')).toBe('dosData');
    expect(classifyQEOutputFile('notes.md', 'hello world')).toBeNull();
  });

  it('merges spin-up and spin-down uploaded band files into bandData.bandsDown', () => {
    const up = `0.0 -2.0\n0.5 -1.0\n1.0 -0.5\n\n0.0 1.5\n0.5 1.0\n1.0 1.8`;
    const dn = `0.0 -1.0\n0.5  0.2\n1.0  0.9`;
    const combined = parseQEOutputs({
      pwOutput: `! total energy = -329.26 Ry\n the Fermi energy is 0.0 ev\n total magnetization = 2.12 Bohr mag/cell\n convergence has been achieved in 14 iterations`,
      bandsData: up,
      bandsDataDown: dn,
    });
    expect(combined.bandData?.bands).toHaveLength(2);
    expect(combined.bandData?.bandsDown).toHaveLength(1);
    expect(combined.bandData?.bandsDown?.[0]).toEqual([-1.0, 0.2, 0.9]);
    // Spin-down band crosses Ef = 0 -> must detect metallic behavior
    expect(combined.bandGap?.isMetal).toBe(true);
  });

  it('surfaces actionable diagnostics for common QE pw.x convergence and matrix errors', () => {
    const failedPw = `
      Program PWSCF v.7.6
      c_bands:  3 eigenvalues not converged
      convergence NOT achieved after 100 iterations: stopping
      Error in routine cdiaghg (12):
      S matrix not positive definite
    `;
    const parsed = parsePWOutput(failedPw);
    expect(parsed.converged).toBe(false);
    expect(parsed.warnings.some((w) => /mixing_beta/i.test(w))).toBe(true);
    expect(parsed.warnings.some((w) => /S matrix not positive definite/i.test(w))).toBe(true);
    expect(parsed.warnings.some((w) => /c_bands/i.test(w))).toBe(true);
  });

  it('includes valid Slurm batch script and Google Colab notebook in every generated bundle', () => {
    const si = PRESET_STRUCTURES.si;
    const bundle = generateQEBundle(si, buildDefaultConfig(si));
    const slurm = bundle.files.find((f) => f.filename === 'submit_slurm.sh');
    const colab = bundle.files.find((f) => f.filename === 'run_in_colab.ipynb');

    expect(slurm).toBeDefined();
    expect(slurm!.content).toContain('#SBATCH --job-name=qc_si');
    expect(slurm!.content).toContain('bash ./run.sh');

    expect(colab).toBeDefined();
    const nb = JSON.parse(colab!.content);
    expect(nb.nbformat).toBe(4);
    expect(Array.isArray(nb.cells)).toBe(true);
    expect(nb.cells.length).toBeGreaterThanOrEqual(4);
  });
});

describe('Phase 2: Materials Project Normalizer, Assistant Regex Engine & Worker API', () => {
  it('classifies Materials Project queries into material_id, chemsys, and formula', () => {
    expect(classifyMPQuery('mp-149')).toEqual({ kind: 'material_id', value: 'mp-149' });
    expect(classifyMPQuery('MP-ft')).toEqual({ kind: 'material_id', value: 'mp-ft' });
    expect(classifyMPQuery('Fe-O')).toEqual({ kind: 'chemsys', value: 'Fe-O' });
    expect(classifyMPQuery('TiO2')).toEqual({ kind: 'formula', value: 'TiO2' });
  });

  it('normalizes Materials Project SummaryDoc into native CrystalStructure with ibrav=0 and latticeVectors', () => {
    const normalized = mpDocToCrystalStructure({
      material_id: 'mp-2657',
      formula_pretty: 'TiO2',
      symmetry: { crystal_system: 'Tetragonal', symbol: 'P4_2/mnm', number: 136 },
      band_gap: 1.82,
      is_metal: false,
      is_magnetic: false,
      energy_above_hull: 0.0,
      nsites: 6,
      theoretical: false,
      structure: {
        lattice: {
          matrix: [
            [4.594, 0, 0],
            [0, 4.594, 0],
            [0, 0, 2.959],
          ],
        },
        sites: [
          { species: [{ element: 'Ti', occu: 1 }], abc: [0, 0, 0] },
          { species: [{ element: 'O', occu: 1 }], abc: [0.305, 0.305, 0] },
        ],
      },
    });

    expect(normalized).not.toBeNull();
    expect(normalized!.materialId).toBe('mp-2657');
    expect(normalized!.structure.source).toBe('materials_project');
    expect(normalized!.structure.ibrav).toBe(0);
    expect(normalized!.structure.category).toBe('semiconductor');
    expect(normalized!.structure.latticeParams.a).toBeCloseTo(4.594, 3);
    expect(normalized!.structure.latticeParams.c).toBeCloseTo(2.959, 3);
    expect(normalized!.structure.elements).toEqual(['Ti', 'O']);
    expect(normalized!.structure.sites).toHaveLength(2);
  });

  it('parses bilingual regex parameter commands, MP formulas, and QE physics questions', () => {
    const si = PRESET_STRUCTURES.si;
    const cfg = buildDefaultConfig(si);

    const paramCmd = parseAssistantPrompt('bands ecutwfc=60 k-grid 12x12x12 nspin=2', si, cfg);
    expect(paramCmd.configPatch?.workflow).toBe('bands_dos');
    expect(paramCmd.configPatch?.ecutwfc).toBe(60);
    expect(paramCmd.configPatch?.ecutrho).toBe(480);
    expect(paramCmd.configPatch?.kpoints).toEqual([12, 12, 12]);
    expect(paramCmd.configPatch?.spinPolarized).toBe(true);

    const mpCmd = parseAssistantPrompt('Search BaTiO3 on Materials Project', si, cfg);
    expect(mpCmd.mpSearchQuery).toBe('BaTiO3');

    const cnPreset = parseAssistantPrompt('加载石墨烯 2D 结构', si, cfg);
    expect(cnPreset.matchedPreset?.id).toBe('graphene');

    const qa = parseAssistantPrompt('Why does SCF not converge?', si, cfg);
    expect(qa.reply).toContain('mixing_beta');
    expect(qa.shouldEscalateToLLM).toBe(true);
    expect(paramCmd.shouldEscalateToLLM).toBe(false);
  });

  it('Worker API defaults LLM_API_KEY to deepseek-flash and handles unconfigured keys gracefully', async () => {
    const capRes = await handleApiRequest(new Request('https://quantum-compass.mattyanxx.com/api/capabilities'), {
      MP_API_KEY: 'test-mp-key',
      LLM_API_KEY: 'sk-deepseek-test',
    });
    expect(capRes.status).toBe(200);
    const caps = (await capRes.json()) as { mpEnabled: boolean; llmEnabled: boolean; llmProvider: string };
    expect(caps.mpEnabled).toBe(true);
    expect(caps.llmEnabled).toBe(true);
    expect(caps.llmProvider).toBe('deepseek-flash');

    const unconfMp = await handleApiRequest(
      new Request('https://quantum-compass.mattyanxx.com/api/mp/search?q=TiO2'),
      {}
    );
    expect(unconfMp.status).toBe(200);
    const mpJson = (await unconfMp.json()) as { configured: boolean; results: unknown[] };
    expect(mpJson.configured).toBe(false);
    expect(mpJson.results).toHaveLength(0);

    const unconfChat = await handleApiRequest(
      new Request('https://quantum-compass.mattyanxx.com/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Explain k-points' }),
      }),
      {}
    );
    expect(unconfChat.status).toBe(200);
    const chatJson = (await unconfChat.json()) as { mode: string };
    expect(chatJson.mode).toBe('unconfigured');
  });

  it('Worker /api/chat defaults DeepSeek to high reasoning effort with relaxed max_tokens and honors max/none toggles', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: Record<string, unknown>[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body && typeof init.body === 'string') {
        capturedBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Converge ecutwfc first.' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const env = { LLM_API_KEY: 'sk-deepseek-test' };

      // 1. Default -> high + 16384 max_tokens
      const resDefault = await handleApiRequest(
        new Request('https://quantum-compass.mattyanxx.com/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: 'How to converge Si?' }),
        }),
        env
      );
      expect(resDefault.status).toBe(200);
      const jsonDefault = (await resDefault.json()) as { mode: string; reasoningEffort: string; model: string };
      expect(jsonDefault.mode).toBe('llm');
      expect(jsonDefault.model).toBe('deepseek-flash');
      expect(jsonDefault.reasoningEffort).toBe('high');
      expect(capturedBodies[0].thinking).toEqual({ type: 'enabled' });
      expect(capturedBodies[0].reasoning_effort).toBe('high');
      expect(capturedBodies[0].max_tokens).toBe(16384);

      // 2. max -> 32768 max_tokens
      await handleApiRequest(
        new Request('https://quantum-compass.mattyanxx.com/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: 'Deep derivation', reasoningEffort: 'max' }),
        }),
        env
      );
      expect(capturedBodies[1].thinking).toEqual({ type: 'enabled' });
      expect(capturedBodies[1].reasoning_effort).toBe('max');
      expect(capturedBodies[1].max_tokens).toBe(32768);

      // 3. none -> thinking disabled, no reasoning_effort field, 4096 max_tokens
      await handleApiRequest(
        new Request('https://quantum-compass.mattyanxx.com/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: 'Quick answer', reasoningEffort: 'none' }),
        }),
        env
      );
      expect(capturedBodies[2].thinking).toEqual({ type: 'disabled' });
      expect(capturedBodies[2].reasoning_effort).toBeUndefined();
      expect(capturedBodies[2].max_tokens).toBe(4096);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});



