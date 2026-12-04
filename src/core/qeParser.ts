import { BandData, BandGapAnalysis, DosData, KPointTick, ParsedQEResult } from './types';

export type QEUploadSlotKey = 'pwOutput' | 'bandsData' | 'bandsDataDown' | 'bandsOut' | 'dosData';

export interface QEOutputUploadPayload {
  pwOutput?: string;
  bandsData?: string;
  bandsDataDown?: string;
  bandsOut?: string;
  dosData?: string;
  label?: string;
}

/**
 * Classifies a dropped or selected QE output file into its corresponding parser slot
 * using both filename patterns and file content signatures.
 */
export function classifyQEOutputFile(filename: string, content: string): QEUploadSlotKey | null {
  const lower = filename.toLowerCase();
  const head = content.slice(0, 4000);

  // 1. DOS output (.dos or `# E (eV) ... dos(E)`)
  if (
    lower.endsWith('.dos') ||
    /^\s*#\s*E\s*\(eV\)\s+dos/im.test(head) ||
    /dosup\(E\)/i.test(head)
  ) {
    return 'dosData';
  }

  // 2. bands.x stdout (high-symmetry k-point coordinates)
  if (
    /Program\s+BANDS/i.test(head) ||
    /high-symmetry point:/i.test(content) ||
    (/^bands(?:_up|_dn)?\.out$/i.test(lower) && !/Program\s+PWSCF/i.test(head))
  ) {
    return 'bandsOut';
  }

  // 3. pw.x SCF / NSCF stdout
  if (
    /Program\s+PWSCF/i.test(head) ||
    /!\s*total energy\s*=/i.test(content) ||
    /convergence (?:has been|NOT) achieved/i.test(content) ||
    /scf\.out$/i.test(lower)
  ) {
    return 'pwOutput';
  }

  // 4. Band dispersion files (.gnu or .dat with &plot or numeric columns)
  const looksLikeBandsData =
    lower.endsWith('.gnu') ||
    /bands.*\.dat$/i.test(lower) ||
    /&plot\s+nbnd\s*=/i.test(head) ||
    /^\s*[-+]?\d+(?:\.\d+)?\s+[-+]?\d+(?:\.\d+)?\s*$/m.test(head);

  if (looksLikeBandsData) {
    if (/(?:_dn|dn\.|_down|down\.|spin[_-]?2|spin[_-]?dn)/i.test(lower)) {
      return 'bandsDataDown';
    }
    return 'bandsData';
  }

  return null;
}

/**
 * Parses QE `pw.x` SCF/NSCF output (.out).
 */
export function parsePWOutput(content: string): {
  converged: boolean | null;
  totalEnergyRy: number | null;
  fermiEnergyEv: number | null;
  totalMagnetization: number | null;
  vbmCbmGap: BandGapAnalysis | null;
  scfIterations?: number;
  wallTime?: string;
  warnings: string[];
} {
  const warnings: string[] = [];

  let converged: boolean | null = null;
  if (/convergence has been achieved/i.test(content)) {
    converged = true;
  } else if (/convergence NOT achieved/i.test(content)) {
    converged = false;
    warnings.push(
      'SCF did not converge: lower mixing_beta (e.g. 0.2–0.4), verify smearing/degauss for metals, or increase electron_maxstep.'
    );
  } else if (/JOB DONE/i.test(content)) {
    converged = true;
  }

  // Final total energy (prefer `! total energy` marker)
  const finalEnergyMatches = Array.from(content.matchAll(/!\s*total energy\s*=\s*([-+]?\d+(?:\.\d+)?)\s*Ry/gi));
  let totalEnergyRy: number | null = null;
  if (finalEnergyMatches.length > 0) {
    totalEnergyRy = parseFloat(finalEnergyMatches[finalEnergyMatches.length - 1][1]);
  } else {
    const anyEnergyMatches = Array.from(content.matchAll(/total energy\s*=\s*([-+]?\d+(?:\.\d+)?)\s*Ry/gi));
    if (anyEnergyMatches.length > 0) {
      totalEnergyRy = parseFloat(anyEnergyMatches[anyEnergyMatches.length - 1][1]);
    }
  }

  // Fermi energy (or spin-up/down Fermi energies, or highest occupied level)
  let fermiEnergyEv: number | null = null;
  const fermiMatch =
    content.match(/the Fermi energy is\s+([-+]?\d+(?:\.\d+)?)\s*ev/i) ||
    content.match(/the spin up\/dw Fermi energies are\s+([-+]?\d+(?:\.\d+)?)/i) ||
    content.match(/Fermi energy\s*[=:]\s*([-+]?\d+(?:\.\d+)?)\s*eV/i);
  if (fermiMatch) {
    fermiEnergyEv = parseFloat(fermiMatch[1]);
  }

  // Highest occupied / lowest unoccupied levels (fixed-occupation insulators/semiconductors)
  let vbmCbmGap: BandGapAnalysis | null = null;
  const hoLuMatch = content.match(
    /highest occupied,\s*lowest unoccupied level\s*\(ev\)\s*:\s*([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)/i
  );
  if (hoLuMatch) {
    const vbm = parseFloat(hoLuMatch[1]);
    const cbm = parseFloat(hoLuMatch[2]);
    if (!Number.isNaN(vbm) && !Number.isNaN(cbm)) {
      const gap = Math.max(0, cbm - vbm);
      vbmCbmGap = {
        value: gap,
        isMetal: gap < 0.01,
        vbm,
        cbm,
      };
      if (fermiEnergyEv === null) {
        fermiEnergyEv = vbm;
      }
    }
  }

  // Total magnetization (nspin = 2)
  let totalMagnetization: number | null = null;
  const magMatches = Array.from(
    content.matchAll(/total magnetization\s*=\s*([-+]?\d+(?:\.\d+)?)\s*Bohr mag\/cell/gi)
  );
  if (magMatches.length > 0) {
    totalMagnetization = parseFloat(magMatches[magMatches.length - 1][1]);
  }

  // SCF iteration count
  const iterMatch = content.match(/convergence has been achieved in\s+(\d+)\s+iterations/i);
  const scfIterations = iterMatch ? parseInt(iterMatch[1], 10) : undefined;

  // Wall time
  const wallMatch = content.match(/PWSCF\s*:\s*[\d.hms\s]+CPU\s+([\d.hms\s]+)\s+WALL/i);
  const wallTime = wallMatch ? wallMatch[1].trim() : undefined;

  // Actionable diagnostics for common QE failures
  if (/S matrix not positive definite/i.test(content)) {
    warnings.push(
      'S matrix not positive definite: check for overlapping atomic coordinates or too-small unit cell, or increase ecutrho / switch diagonalization to cg.'
    );
  }
  if (/c_bands:\s+\d+\s+eigenvalues not converged/i.test(content)) {
    warnings.push(
      'Some Kohn-Sham eigenvalues did not converge (c_bands): consider raising ecutwfc, lowering mixing_beta, or tightening diago_thr_init.'
    );
  }
  if (/read_upf|cannot open file.*\.upf/i.test(content)) {
    warnings.push(
      'Pseudopotential file could not be read: run ./download_pp.sh and verify pseudo_dir and UPF filenames.'
    );
  }

  // Surface explicit QE error lines if present
  if (/Error in routine/i.test(content)) {
    const errMatch = content.match(/Error in routine\s+([^\n]+)\n\s*([^\n]+)/i);
    warnings.push(
      errMatch
        ? `QE error in ${errMatch[1].trim()}: ${errMatch[2].trim()}`
        : 'QE reported a runtime error in pw.x output.'
    );
  }

  return {
    converged,
    totalEnergyRy,
    fermiEnergyEv,
    totalMagnetization,
    vbmCbmGap,
    scfIterations,
    wallTime,
    warnings,
  };
}

/**
 * Parses `bands.x` stdout (`bands.out`) to extract exact high-symmetry point x-coordinates.
 * Example QE line:
 * `high-symmetry point:  0.0000 0.0000 0.0000   x coordinate   0.0000`
 */
export function parseBandsOutTicks(content: string): KPointTick[] {
  const ticks: KPointTick[] = [];
  const regex =
    /high-symmetry point:\s*([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)\s+x coordinate\s+([-+]?\d+(?:\.\d+)?)/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(content)) !== null) {
    const kx = parseFloat(match[1]);
    const ky = parseFloat(match[2]);
    const kz = parseFloat(match[3]);
    const xCoord = parseFloat(match[4]);
    const label = inferHighSymLabel(kx, ky, kz, idx);
    ticks.push({ position: xCoord, label });
    idx++;
  }

  return ticks;
}

function inferHighSymLabel(kx: number, ky: number, kz: number, index: number): string {
  const eps = 0.02;
  if (Math.abs(kx) < eps && Math.abs(ky) < eps && Math.abs(kz) < eps) return 'Γ';
  return `k${index + 1}`;
}

/**
 * Parses QE `bands.dat` (`&plot nbnd=..., nks=...`) OR `bands.dat.gnu` (sequential band blocks).
 */
export function parseBandsData(content: string, fermiEnergy = 0, ticksFromBandsOut?: KPointTick[]): BandData | null {
  const trimmed = content.trim();
  if (!trimmed) return null;

  if (/&plot/i.test(trimmed) || /nbnd\s*=\s*\d+/i.test(trimmed.split('\n')[0] || '')) {
    return parseBandsDatFormat(trimmed, fermiEnergy, ticksFromBandsOut);
  }
  return parseBandsGnuFormat(trimmed, fermiEnergy, ticksFromBandsOut);
}

function parseBandsDatFormat(
  content: string,
  fermiEnergy: number,
  ticksFromBandsOut?: KPointTick[]
): BandData | null {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const headerLine = lines[0];
  const headerMatch = headerLine.match(/nbnd\s*=\s*(\d+)\s*,\s*nks\s*=\s*(\d+)/i);
  if (!headerMatch) return null;

  const nbnd = parseInt(headerMatch[1], 10);
  const nks = parseInt(headerMatch[2], 10);
  if (nbnd <= 0 || nks <= 0) return null;

  const kCoords: [number, number, number][] = [];
  const bands: number[][] = Array.from({ length: nbnd }, () => []);

  let lineIdx = 1;
  for (let k = 0; k < nks && lineIdx < lines.length; k++) {
    const kNums = lines[lineIdx]
      .split(/\s+/)
      .map(Number)
      .filter((v) => !Number.isNaN(v));
    if (kNums.length >= 3) {
      kCoords.push([kNums[0], kNums[1], kNums[2]]);
    } else {
      kCoords.push([k, 0, 0]);
    }
    lineIdx++;

    let b = 0;
    while (b < nbnd && lineIdx < lines.length) {
      const vals = lines[lineIdx]
        .split(/\s+/)
        .map(Number)
        .filter((v) => !Number.isNaN(v));
      for (const e of vals) {
        if (b < nbnd) {
          bands[b].push(e);
          b++;
        }
      }
      lineIdx++;
    }
  }

  // Compute true cumulative Euclidean k-space distance
  const kpoints: number[] = [0];
  for (let i = 1; i < kCoords.length; i++) {
    const dx = kCoords[i][0] - kCoords[i - 1][0];
    const dy = kCoords[i][1] - kCoords[i - 1][1];
    const dz = kCoords[i][2] - kCoords[i - 1][2];
    const step = Math.sqrt(dx * dx + dy * dy + dz * dz);
    kpoints.push(kpoints[i - 1] + step);
  }

  const validBands = bands.filter((b) => b.length === kpoints.length);
  if (validBands.length === 0) return null;

  const hasRealTicks = Boolean(ticksFromBandsOut && ticksFromBandsOut.length > 0);
  const ticks: KPointTick[] = hasRealTicks
    ? ticksFromBandsOut!
    : [
        { position: kpoints[0], label: 'Start' },
        { position: kpoints[kpoints.length - 1], label: 'End' },
      ];

  return {
    kpoints,
    ticks,
    bands: validBands,
    fermiEnergy,
    hasRealTicks,
  };
}

/**
 * Parses QE `bands.dat.gnu` format where each band is written as a contiguous block
 * of `(k_distance, energy_eV)` rows separated by blank lines or a reset in `k`.
 */
function parseBandsGnuFormat(
  content: string,
  fermiEnergy: number,
  ticksFromBandsOut?: KPointTick[]
): BandData | null {
  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: { k: number; e: number }[][] = [];
  let current: { k: number; e: number }[] = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const k = parseFloat(parts[0]);
    const e = parseFloat(parts[1]);
    if (Number.isNaN(k) || Number.isNaN(e)) continue;

    // Also handle files without blank lines where k resets back to start
    if (current.length > 0 && k < current[current.length - 1].k - 1e-6) {
      blocks.push(current);
      current = [];
    }
    current.push({ k, e });
  }
  if (current.length > 0) blocks.push(current);

  if (blocks.length === 0) return null;

  const nks = blocks[0].length;
  const consistentBlocks = blocks.filter((b) => b.length === nks);
  if (consistentBlocks.length === 0) return null;

  const kpoints = consistentBlocks[0].map((pt) => pt.k);
  const bands = consistentBlocks.map((block) => block.map((pt) => pt.e));

  const hasRealTicks = Boolean(ticksFromBandsOut && ticksFromBandsOut.length > 0);
  const ticks: KPointTick[] = hasRealTicks
    ? ticksFromBandsOut!
    : [
        { position: kpoints[0], label: 'Start' },
        { position: kpoints[kpoints.length - 1], label: 'End' },
      ];

  return {
    kpoints,
    ticks,
    bands,
    fermiEnergy,
    hasRealTicks,
  };
}

/**
 * Parses QE `dos.x` output (.dos), cleanly distinguishing:
 * - Non-spin-polarized (3 columns): E (eV), dos(E), Int dos(E)
 * - Spin-polarized     (4 columns): E (eV), dosup(E), dosdw(E), Int dos(E)
 */
export function parseDOSData(content: string, fallbackFermiEnergy = 0): DosData | null {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let fermiEnergy = fallbackFermiEnergy;
  let headerHintsSpin: boolean | null = null;

  for (const line of lines.slice(0, 5)) {
    const efMatch = line.match(/EFermi\s*=\s*([-+]?\d+(?:\.\d+)?)/i);
    if (efMatch) {
      fermiEnergy = parseFloat(efMatch[1]);
    }
    if (/dosup/i.test(line) && /dosdw/i.test(line)) {
      headerHintsSpin = true;
    } else if (/dos\(E\)/i.test(line) && /Int dos/i.test(line)) {
      headerHintsSpin = false;
    }
  }

  const dataRows: number[][] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const nums = line.split(/\s+/).map(Number);
    if (nums.length >= 2 && nums.every((n) => !Number.isNaN(n))) {
      dataRows.push(nums);
    }
  }

  if (dataRows.length === 0) return null;

  const colCount = dataRows[0].length;
  const spinPolarized = headerHintsSpin !== null ? headerHintsSpin : colCount >= 4;

  const energy: number[] = [];
  const integratedDos: number[] = [];

  if (spinPolarized && colCount >= 3) {
    const dosUp: number[] = [];
    const dosDown: number[] = [];
    for (const row of dataRows) {
      energy.push(row[0]);
      dosUp.push(row[1]);
      dosDown.push(row[2]);
      if (row.length >= 4) integratedDos.push(row[3]);
    }
    return {
      energy,
      dosUp,
      dosDown,
      integratedDos: integratedDos.length === energy.length ? integratedDos : undefined,
      spinPolarized: true,
      fermiEnergy,
    };
  } else {
    const dosTotal: number[] = [];
    for (const row of dataRows) {
      energy.push(row[0]);
      dosTotal.push(row[1]);
      if (row.length >= 3) integratedDos.push(row[2]);
    }
    return {
      energy,
      dosTotal,
      integratedDos: integratedDos.length === energy.length ? integratedDos : undefined,
      spinPolarized: false,
      fermiEnergy,
    };
  }
}

/**
 * Physically accurate band-gap calculation from band eigenvalues.
 * If ANY band crosses the Fermi level (min < Ef < max), returns isMetal = true, value = 0.
 * Otherwise finds VBM, CBM, and checks whether VBM and CBM occur at the same k-point (direct vs indirect).
 */
export function analyzeBandGap(bandData: BandData): BandGapAnalysis {
  const ef = bandData.fermiEnergy;
  let vbm = -Infinity;
  let cbm = Infinity;
  let vbmKIdx = -1;
  let cbmKIdx = -1;

  const allBands = bandData.bandsDown ? [...bandData.bands, ...bandData.bandsDown] : bandData.bands;

  for (const band of allBands) {
    if (band.length === 0) continue;
    const bMin = Math.min(...band);
    const bMax = Math.max(...band);

    // Band strictly crosses the Fermi level -> metallic!
    if (bMin < ef - 1e-4 && bMax > ef + 1e-4) {
      return { value: 0, isMetal: true };
    }

    if (bMax <= ef + 1e-4) {
      for (let k = 0; k < band.length; k++) {
        if (band[k] > vbm) {
          vbm = band[k];
          vbmKIdx = k;
        }
      }
    } else if (bMin >= ef - 1e-4) {
      for (let k = 0; k < band.length; k++) {
        if (band[k] < cbm) {
          cbm = band[k];
          cbmKIdx = k;
        }
      }
    }
  }

  if (vbm === -Infinity || cbm === Infinity) {
    return { value: 0, isMetal: true };
  }

  const gap = cbm - vbm;
  if (gap < 0.02) {
    return { value: 0, isMetal: true };
  }

  const vbmK = bandData.kpoints[vbmKIdx];
  const cbmK = bandData.kpoints[cbmKIdx];
  const isDirect = Math.abs(vbmK - cbmK) < 1e-3;

  return {
    value: gap,
    isMetal: false,
    isDirect,
    vbm,
    cbm,
    vbmK,
    cbmK,
  };
}

/**
 * Combines uploaded QE output files into a unified ParsedQEResult.
 */
export function parseQEOutputs(payload: QEOutputUploadPayload): ParsedQEResult {
  const warnings: string[] = [];
  let converged: boolean | null = null;
  let totalEnergyRy: number | null = null;
  let fermiEnergyEv: number | null = null;
  let totalMagnetization: number | null = null;
  let bandGap: BandGapAnalysis | null = null;
  let rawSummary: ParsedQEResult['rawSummary'];

  if (payload.pwOutput) {
    const pw = parsePWOutput(payload.pwOutput);
    converged = pw.converged;
    totalEnergyRy = pw.totalEnergyRy;
    fermiEnergyEv = pw.fermiEnergyEv;
    totalMagnetization = pw.totalMagnetization;
    bandGap = pw.vbmCbmGap;
    rawSummary = { scfIterations: pw.scfIterations, wallTime: pw.wallTime };
    warnings.push(...pw.warnings);
  }

  const ticksFromOut = payload.bandsOut ? parseBandsOutTicks(payload.bandsOut) : undefined;

  let dosData: DosData | undefined;
  if (payload.dosData) {
    const parsedDos = parseDOSData(payload.dosData, fermiEnergyEv ?? 0);
    if (parsedDos) {
      if (fermiEnergyEv === null && parsedDos.fermiEnergy !== 0) {
        fermiEnergyEv = parsedDos.fermiEnergy;
      } else if (fermiEnergyEv !== null) {
        parsedDos.fermiEnergy = fermiEnergyEv;
      }
      dosData = parsedDos;
    } else {
      warnings.push('Could not parse the uploaded DOS file. Ensure it is a valid dos.x output.');
    }
  }

  let bandData: BandData | undefined;
  const primaryBandsRaw = payload.bandsData ?? payload.bandsDataDown;
  if (primaryBandsRaw) {
    const parsedBands = parseBandsData(primaryBandsRaw, fermiEnergyEv ?? 0, ticksFromOut);
    if (parsedBands) {
      if (payload.bandsData && payload.bandsDataDown) {
        const parsedDown = parseBandsData(payload.bandsDataDown, fermiEnergyEv ?? 0, ticksFromOut);
        if (parsedDown) {
          if (parsedDown.kpoints.length !== parsedBands.kpoints.length) {
            warnings.push(
              `Spin-down band file has ${parsedDown.kpoints.length} k-points vs ${parsedBands.kpoints.length} for spin-up; verify both came from the same bands_nscf.in run.`
            );
          }
          parsedBands.bandsDown = parsedDown.bands;
        } else {
          warnings.push('Could not parse the uploaded spin-down bands file.');
        }
      }
      bandData = parsedBands;
      bandGap = analyzeBandGap(parsedBands);
      if (fermiEnergyEv === null) {
        warnings.push('No Fermi energy found (upload scf.out or .dos so E − Ef is aligned to 0 eV).');
      }
    } else {
      warnings.push('Could not parse the uploaded bands file. Supported: bands.dat and bands.dat.gnu.');
    }
  }

  return {
    id: `run-${Date.now()}`,
    label: payload.label || 'Uploaded QE Calculation',
    converged,
    totalEnergyRy,
    fermiEnergyEv,
    totalMagnetization,
    bandGap,
    bandData,
    dosData,
    warnings,
    rawSummary,
  };
}
