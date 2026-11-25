import { BandData, DemoDataset, DosData } from './types';
import { analyzeBandGap } from './qeParser';
import realDftRaw from './data/realDftDemos.json';

interface RawDemoEntry {
  converged: boolean;
  totalEnergyRy: number;
  fermiEnergyEv: number;
  totalMagnetization: number | null;
  bandData: BandData;
  dosData: DosData;
}

const raw = realDftRaw as unknown as Record<'si' | 'fe' | 'graphene', RawDemoEntry>;

/**
 * Genuine first-principles reference datasets computed directly with
 * Quantum ESPRESSO v7.6 (PBE + SSSP Efficiency v1.3 pseudopotentials).
 */
export const DEMO_DATASETS: DemoDataset[] = [
  {
    id: 'demo-si',
    presetId: 'si',
    title: 'Silicon',
    subtitle: 'Indirect-gap semiconductor',
    badge: 'Semiconductor',
    highlight: 'Computed in Quantum ESPRESSO v7.6 (SSSP PBE): indirect band gap with 3-fold Γ25′ VBM and CBM along Γ→X.',
    configOverrides: {
      workflow: 'bands_dos',
      ecutwfc: 40,
      ecutrho: 320,
      kpoints: [8, 8, 8],
    },
    result: {
      id: 'demo-si-qe76',
      label: 'Silicon — Quantum ESPRESSO v7.6 Reference',
      converged: raw.si.converged,
      totalEnergyRy: raw.si.totalEnergyRy,
      fermiEnergyEv: raw.si.fermiEnergyEv,
      totalMagnetization: raw.si.totalMagnetization,
      bandGap: analyzeBandGap(raw.si.bandData),
      bandData: raw.si.bandData,
      dosData: raw.si.dosData,
      warnings: [],
    },
  },
  {
    id: 'demo-fe',
    presetId: 'fe',
    title: 'Iron',
    subtitle: 'Ferromagnetic metal (nspin = 2)',
    badge: 'Magnetic Metal',
    highlight: 'Computed in Quantum ESPRESSO v7.6 (nspin = 2, SSSP PAW): ferromagnetic exchange-split Spin ↑ / ↓ 3d bands & DOS.',
    configOverrides: {
      workflow: 'bands_dos',
      ecutwfc: 70,
      ecutrho: 840,
      kpoints: [10, 10, 10],
      spinPolarized: true,
      startingMagnetization: { Fe: 0.6 },
    },
    result: {
      id: 'demo-fe-qe76',
      label: 'BCC Iron — Quantum ESPRESSO v7.6 Reference',
      converged: raw.fe.converged,
      totalEnergyRy: raw.fe.totalEnergyRy,
      fermiEnergyEv: raw.fe.fermiEnergyEv,
      totalMagnetization: raw.fe.totalMagnetization,
      bandGap: analyzeBandGap(raw.fe.bandData),
      bandData: raw.fe.bandData,
      dosData: raw.fe.dosData,
      warnings: [],
    },
  },
  {
    id: 'demo-graphene',
    presetId: 'graphene',
    title: 'Graphene',
    subtitle: 'Dirac semimetal (2D slab)',
    badge: '2D Material',
    highlight: 'Computed in Quantum ESPRESSO v7.6 (2D slab, SSSP PAW): linear Dirac cone at K and V-shaped DOS vanishing at Ef.',
    configOverrides: {
      workflow: 'bands_dos',
      ecutwfc: 50,
      ecutrho: 400,
      kpoints: [12, 12, 1],
      degauss: 0.01,
    },
    result: {
      id: 'demo-graphene-qe76',
      label: 'Monolayer Graphene — Quantum ESPRESSO v7.6 Reference',
      converged: raw.graphene.converged,
      totalEnergyRy: raw.graphene.totalEnergyRy,
      fermiEnergyEv: raw.graphene.fermiEnergyEv,
      totalMagnetization: raw.graphene.totalMagnetization,
      bandGap: analyzeBandGap(raw.graphene.bandData),
      bandData: raw.graphene.bandData,
      dosData: raw.graphene.dosData,
      warnings: [],
    },
  },
];
