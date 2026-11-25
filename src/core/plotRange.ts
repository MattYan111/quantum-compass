import { BandData, BandGapAnalysis, DosData } from './types';

function collectRelativeEnergies(bandData?: BandData, dosData?: DosData): {
  bandMin: number | null;
  bandMax: number | null;
  dosMin: number | null;
  dosMax: number | null;
} {
  let bandMin = Infinity;
  let bandMax = -Infinity;
  if (bandData) {
    const ef = bandData.fermiEnergy;
    for (const band of bandData.bands) {
      for (const e of band) {
        const rel = e - ef;
        if (rel < bandMin) bandMin = rel;
        if (rel > bandMax) bandMax = rel;
      }
    }
    if (bandData.bandsDown) {
      for (const band of bandData.bandsDown) {
        for (const e of band) {
          const rel = e - ef;
          if (rel < bandMin) bandMin = rel;
          if (rel > bandMax) bandMax = rel;
        }
      }
    }
  }

  let dosMin = Infinity;
  let dosMax = -Infinity;
  if (dosData && dosData.energy.length > 0) {
    const ef = dosData.fermiEnergy;
    for (const e of dosData.energy) {
      const rel = e - ef;
      if (rel < dosMin) dosMin = rel;
      if (rel > dosMax) dosMax = rel;
    }
  }

  return {
    bandMin: Number.isFinite(bandMin) ? bandMin : null,
    bandMax: Number.isFinite(bandMax) ? bandMax : null,
    dosMin: Number.isFinite(dosMin) ? dosMin : null,
    dosMax: Number.isFinite(dosMax) ? dosMax : null,
  };
}

/**
 * Computes an adaptive energy window (E - Ef in eV) tailored to the dataset:
 * covers full valence manifolds (e.g. Si down to -13 eV, Fe down to -10 eV)
 * without clipping, while avoiding stretching the Fermi region when high
 * unoccupied bands reach +20 eV.
 */
export function computeAutoEnergyWindow(
  bandData?: BandData,
  dosData?: DosData,
  bandGap?: BandGapAnalysis | null
): [number, number] {
  const { bandMax, dosMin, dosMax } = collectRelativeEnergies(bandData, dosData);

  // Ignore deep PAW semicore bands (e.g. Fe 3s/3p at -90 / -55 eV) when sizing the valence viewport
  let valenceMin = Infinity;
  if (bandData) {
    const ef = bandData.fermiEnergy;
    const allBands = [...bandData.bands, ...(bandData.bandsDown ?? [])];
    for (const band of allBands) {
      for (const e of band) {
        const rel = e - ef;
        if (rel >= -25 && rel < valenceMin) valenceMin = rel;
      }
    }
  }

  const rawMin = Number.isFinite(valenceMin) ? valenceMin : (dosMin ?? -8);
  const rawMax = bandMax ?? dosMax ?? 6;

  const paddedMin = Math.floor(rawMin - 0.75);
  const lo = Math.max(-14, Math.min(-4, paddedMin));

  const ef = bandData?.fermiEnergy ?? dosData?.fermiEnergy ?? 0;
  const cbmRel =
    bandGap && !bandGap.isMetal && bandGap.cbm !== undefined ? bandGap.cbm - ef : 0;
  const targetTop = Math.max(6, Math.ceil(cbmRel + 5));
  const hi = Math.max(4, Math.min(Math.ceil(rawMax + 0.75), Math.min(targetTop, 10)));

  return [lo, hi];
}

/**
 * Returns the complete data energy span (E - Ef in eV) with 1 eV padding.
 */
export function computeFullEnergyWindow(bandData?: BandData, dosData?: DosData): [number, number] {
  const { bandMin, bandMax, dosMin, dosMax } = collectRelativeEnergies(bandData, dosData);
  const mins = [bandMin, dosMin].filter((v): v is number => v !== null);
  const maxs = [bandMax, dosMax].filter((v): v is number => v !== null);
  if (mins.length === 0 || maxs.length === 0) return [-12, 10];
  return [Math.floor(Math.min(...mins) - 1), Math.ceil(Math.max(...maxs) + 1)];
}
