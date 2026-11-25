export interface GlossaryEntry {
  term: string;
  short: string;
  whyItMatters: string;
}

export const GLOSSARY: Record<string, GlossaryEntry> = {
  ecutwfc: {
    term: 'ecutwfc (Wavefunction Cutoff)',
    short: 'Kinetic energy cutoff (in Rydberg) for the plane-wave basis set expanding electronic wavefunctions.',
    whyItMatters: 'Too low gives inaccurate energies and forces; SSSP Efficiency provides vetted minimum cutoffs per element.',
  },
  ecutrho: {
    term: 'ecutrho (Charge Density Cutoff)',
    short: 'Kinetic energy cutoff (in Rydberg) for the electron charge density and potential grid.',
    whyItMatters: 'PAW and Ultrasoft pseudopotentials need ecutrho ≥ 8 × ecutwfc to accurately capture core augmentation charges.',
  },
  kpoints: {
    term: 'k-point Mesh (Monkhorst-Pack)',
    short: 'Uniform sampling grid in reciprocal space (Brillouin zone) used to integrate electronic states.',
    whyItMatters: 'Metals need dense grids (12×12×12) for the Fermi surface; 2D slabs must use kz = 1 along the vacuum axis.',
  },
  occupations: {
    term: 'Occupations Scheme',
    short: 'Controls how electrons fill Kohn-Sham states near the Fermi level.',
    whyItMatters: 'Use smearing for metals and general workflows, fixed only for known gapped insulators, and tetrahedra for 3D DOS.',
  },
  smearing: {
    term: 'Smearing & degauss',
    short: 'Broadening function and width (in Ry) that smooths the step function at the Fermi energy.',
    whyItMatters: 'Cold (Marzari-Vanderbilt) smearing minimizes artificial entropy in metals; keep degauss around 0.01–0.02 Ry.',
  },
  nspin: {
    term: 'Spin Polarization (nspin = 2)',
    short: 'Treats spin-up and spin-down electrons independently to capture magnetism.',
    whyItMatters: 'Essential for 3d transition metals like Fe, Co, Ni, Mn, and Cr; requires nonzero starting_magnetization.',
  },
  nbnd: {
    term: 'nbnd (Number of Bands)',
    short: 'Total electronic bands computed in non-SCF (bands / DOS) steps.',
    whyItMatters: 'Must exceed occupied valence bands to show conduction states. Auto mode computes a safe margin from SSSP valence counts.',
  },
  ibrav: {
    term: 'ibrav (Bravais Lattice Index)',
    short: 'Quantum ESPRESSO code defining primitive cell symmetry (2 = FCC, 3 = BCC, 4 = Hexagonal, 0 = explicit CELL_PARAMETERS).',
    whyItMatters: 'Mismatching primitive ibrav with conventional atomic coordinates causes overlapping atoms. Uploaded CIFs always use ibrav = 0 safely.',
  },
  sssp: {
    term: 'SSSP Efficiency v1.3',
    short: 'Standard Solid-State Pseudopotentials library benchmarked across the periodic table by Materials Cloud.',
    whyItMatters: 'Eliminates guesswork when picking UPF files and minimum cutoffs for Quantum ESPRESSO.',
  },
  scf: {
    term: 'SCF (Self-Consistent Field)',
    short: 'Iterative solver that converges the ground-state electron density and total energy.',
    whyItMatters: 'Every band structure or DOS calculation starts from a converged SCF charge density.',
  },
  vc_relax: {
    term: 'vc-relax (Variable-Cell Relaxation)',
    short: 'Simultaneously optimizes atomic coordinates and unit-cell lattice vectors to minimize forces and stress.',
    whyItMatters: 'Recommended before production properties when starting from experimental or approximate structures.',
  },
  band_gap: {
    term: 'Electronic Band Gap (Eg)',
    short: 'Energy separation between the Valence Band Maximum (VBM) and Conduction Band Minimum (CBM).',
    whyItMatters: 'Eg = 0 indicates a metal; note that standard PBE DFT typically underestimates experimental semiconductor gaps by 30–50%.',
  },
  fermi_energy: {
    term: 'Fermi Energy (Ef)',
    short: 'Chemical potential of electrons at 0 K. Plots shift energies to E − Ef so the Fermi level sits at 0 eV.',
    whyItMatters: 'States crossing 0 eV determine electrical conductivity and magnetism.',
  },
  dos: {
    term: 'Density of States (DOS)',
    short: 'Number of electronic states available per unit energy interval (states/eV).',
    whyItMatters: 'Zero DOS at 0 eV confirms a band gap; spin-up vs spin-down asymmetry reveals ferromagnetism.',
  },
};
