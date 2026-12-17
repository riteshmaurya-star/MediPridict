export interface ColumnProfile {
  name: string;
  dtype: 'numeric' | 'categorical';
  missingCount: number;
  uniqueCount: number;
  mean?: number;
  std?: number;
  min?: number;
  max?: number;
  median?: number;
  topCategories?: Array<{ value: string; count: number }>;
  histogram?: Array<{ bin: string; count: number }>;
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  duplicateCount: number;
  totalMissing: number;
  columns: ColumnProfile[];
}

export interface EncodedDataset {
  X: number[][];
  y: number[];
  featureNames: string[];
  classLabels: string[];
  categoricalEncoders: Record<string, Record<string, number>>;
  numericMeans: Record<string, number>;
  numericMedians: Record<string, number>;
  categoricalModes: Record<string, string>;
  featureStats: Record<string, { min: number; max: number; mean: number; std: number; dtype: 'numeric' | 'categorical'; options?: string[] }>;
}

export interface ScalerState {
  means: number[];
  stds: number[];
}

export interface PreprocessingPipeline {
  cancerTypeId: number;
  datasetId: number;
  targetColumn: string;
  featureNames: string[];
  classLabels: string[];
  categoricalEncoders: Record<string, Record<string, number>>;
  imputationValues: Record<string, number | string>;
  missingStrategy: 'mean' | 'median' | 'mode' | 'drop';
  scaleFeatures: boolean;
  scaler: ScalerState | null;
  featureStats: Record<string, { min: number; max: number; mean: number; std: number; dtype: 'numeric' | 'categorical'; options?: string[] }>;
}

export function isMissingValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  return s === '' || s === '?' || s.toLowerCase() === 'na' || s.toLowerCase() === 'nan' || s.toLowerCase() === 'null';
}

export function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (ch === '"') {
      if (inQuotes && csvText[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && csvText[i + 1] === '\n') i++;
      if (current.trim().length > 0) lines.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) lines.push(current);

  if (lines.length === 0) return { headers: [], rows: [] };

  const splitRow = (line: string): string[] => {
    const cols: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === ',' && !quoted) {
        cols.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cols.push(cell.trim());
    return cols;
  };

  const headers = splitRow(lines[0]).map((h, idx) => h || `col_${idx}`);
  const rows: Record<string, string>[] = [];

  for (let r = 1; r < lines.length; r++) {
    const values = splitRow(lines[r]);
    if (values.length === 1 && values[0] === '') continue;
    const row: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      row[headers[c]] = values[c] ?? '';
    }
    rows.push(row);
  }
  return { headers, rows };
}

export function profileDataset(headers: string[], rows: Record<string, string>[]): DatasetProfile {
  const seen = new Set<string>();
  let duplicateCount = 0;
  for (const row of rows) {
    const sig = headers.map((h) => String(row[h] ?? '')).join('\u0001');
    if (seen.has(sig)) duplicateCount++;
    else seen.add(sig);
  }

  let totalMissing = 0;
  const columns: ColumnProfile[] = headers.map((name) => {
    let missingCount = 0;
    const nonMissing: string[] = [];
    for (const row of rows) {
      const raw = row[name];
      if (isMissingValue(raw)) {
        missingCount++;
      } else {
        nonMissing.push(String(raw).trim());
      }
    }
    totalMissing += missingCount;

    const numericVals: number[] = [];
    let allNumeric = nonMissing.length > 0;
    for (const v of nonMissing) {
      const n = Number(v);
      if (!Number.isFinite(n)) {
        allNumeric = false;
        break;
      }
      numericVals.push(n);
    }

    const uniqueCount = new Set(nonMissing).size;

    if (allNumeric && uniqueCount > 1) {
      const sorted = [...numericVals].sort((a, b) => a - b);
      const n = sorted.length;
      const mean = numericVals.reduce((a, b) => a + b, 0) / n;
      const variance = numericVals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n);
      const std = Math.sqrt(variance);
      const min = sorted[0];
      const max = sorted[n - 1];
      const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

      const binCount = Math.min(8, Math.max(3, uniqueCount));
      const histogram: Array<{ bin: string; count: number }> = [];
      if (max > min) {
        const step = (max - min) / binCount;
        const counts = new Array(binCount).fill(0);
        for (const v of numericVals) {
          const idx = Math.min(binCount - 1, Math.floor((v - min) / step));
          counts[idx]++;
        }
        for (let i = 0; i < binCount; i++) {
          const start = min + i * step;
          const end = start + step;
          histogram.push({
            bin: `${start.toFixed(1)}–${end.toFixed(1)}`,
            count: counts[i],
          });
        }
      } else {
        histogram.push({ bin: min.toFixed(2), count: n });
      }

      return {
        name,
        dtype: 'numeric',
        missingCount,
        uniqueCount,
        mean: Number(mean.toFixed(4)),
        std: Number(std.toFixed(4)),
        min: Number(min.toFixed(4)),
        max: Number(max.toFixed(4)),
        median: Number(median.toFixed(4)),
        histogram,
      };
    }

    const freq = new Map<string, number>();
    for (const v of nonMissing) {
      freq.set(v, (freq.get(v) || 0) + 1);
    }
    const topCategories = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([value, count]) => ({ value, count }));

    return {
      name,
      dtype: allNumeric ? 'numeric' : 'categorical',
      missingCount,
      uniqueCount,
      topCategories,
    };
  });

  return {
    rowCount: rows.length,
    columnCount: headers.length,
    duplicateCount,
    totalMissing,
    columns,
  };
}

export function cleanDatasetRows(
  headers: string[],
  rows: Record<string, string>[],
  options: { dropDuplicates?: boolean; missingStrategy?: 'mean' | 'median' | 'mode' | 'drop' }
): { rows: Record<string, string>[]; removedDuplicates: number; imputedCells: number; droppedRows: number } {
  let working = [...rows];
  let removedDuplicates = 0;

  if (options.dropDuplicates !== false) {
    const seen = new Set<string>();
    const deduped: Record<string, string>[] = [];
    for (const r of working) {
      const sig = headers.map((h) => String(r[h] ?? '')).join('\u0001');
      if (seen.has(sig)) {
        removedDuplicates++;
      } else {
        seen.add(sig);
        deduped.push(r);
      }
    }
    working = deduped;
  }

  const strategy = options.missingStrategy || 'median';
  let droppedRows = 0;
  let imputedCells = 0;

  if (strategy === 'drop') {
    const filtered = working.filter((r) => headers.every((h) => !isMissingValue(r[h])));
    droppedRows = working.length - filtered.length;
    return { rows: filtered, removedDuplicates, imputedCells, droppedRows };
  }

  const profile = profileDataset(headers, working);
  const fillValues: Record<string, string> = {};
  for (const col of profile.columns) {
    if (col.dtype === 'numeric' && col.mean !== undefined && col.median !== undefined) {
      fillValues[col.name] = strategy === 'mean' ? String(col.mean) : String(col.median);
    } else if (col.topCategories && col.topCategories.length > 0) {
      fillValues[col.name] = col.topCategories[0].value;
    } else {
      fillValues[col.name] = '0';
    }
  }

  const cleaned = working.map((r) => {
    const copy = { ...r };
    for (const h of headers) {
      if (isMissingValue(copy[h])) {
        copy[h] = fillValues[h];
        imputedCells++;
      }
    }
    return copy;
  });

  return { rows: cleaned, removedDuplicates, imputedCells, droppedRows };
}

export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Splits raw rows using stratified sampling on targetColumn BEFORE fitting
 * imputation/encoding/scaling, preventing any data leakage from test into train.
 */
export function stratifiedSplitRaw(
  rows: Record<string, string>[],
  targetColumn: string,
  testSize: number,
  seed: number
): { trainRows: Record<string, string>[]; testRows: Record<string, string>[] } {
  const validRows = rows.filter((r) => !isMissingValue(r[targetColumn]));
  const byClass = new Map<string, Record<string, string>[]>();
  for (const r of validRows) {
    const cls = String(r[targetColumn]).trim();
    const list = byClass.get(cls) || [];
    list.push(r);
    byClass.set(cls, list);
  }

  const trainRows: Record<string, string>[] = [];
  const testRows: Record<string, string>[] = [];

  for (const [, classRows] of byClass.entries()) {
    const shuffled = seededShuffle(classRows, seed);
    const nTest = Math.max(1, Math.round(shuffled.length * testSize));
    const safeTest = Math.min(shuffled.length - 1, nTest);
    for (let i = 0; i < shuffled.length; i++) {
      if (i < safeTest) testRows.push(shuffled[i]);
      else trainRows.push(shuffled[i]);
    }
  }

  return {
    trainRows: seededShuffle(trainRows, seed + 1),
    testRows: seededShuffle(testRows, seed + 2),
  };
}

export function fitAndTransformTrainTest(
  trainRows: Record<string, string>[],
  testRows: Record<string, string>[],
  featureNames: string[],
  targetColumn: string,
  missingStrategy: 'mean' | 'median' | 'mode' | 'drop',
  scaleFeatures: boolean
): {
  XTrain: number[][];
  yTrain: number[];
  XTest: number[][];
  yTest: number[];
  pipeline: Omit<PreprocessingPipeline, 'cancerTypeId' | 'datasetId'>;
} {
  // Filter missing rows if drop strategy
  const filterDrop = (rows: Record<string, string>[]) =>
    missingStrategy === 'drop'
      ? rows.filter((r) => featureNames.every((f) => !isMissingValue(r[f])) && !isMissingValue(r[targetColumn]))
      : rows.filter((r) => !isMissingValue(r[targetColumn]));

  const cleanTrain = filterDrop(trainRows);
  const cleanTest = filterDrop(testRows);

  if (cleanTrain.length < 4 || cleanTest.length < 2) {
    throw new Error('Insufficient non-missing samples after preprocessing to split train and test sets.');
  }

  // Determine class labels strictly from training data (sorted deterministically)
  const classSet = new Set<string>();
  for (const r of cleanTrain) classSet.add(String(r[targetColumn]).trim());
  const classLabels = Array.from(classSet).sort();
  if (classLabels.length < 2) {
    throw new Error(`Target column "${targetColumn}" must contain at least 2 distinct classes.`);
  }
  const classMap = new Map<string, number>(classLabels.map((c, idx) => [c, idx]));

  // Fit imputation and categorical encoders ONLY on cleanTrain
  const imputationValues: Record<string, number | string> = {};
  const categoricalEncoders: Record<string, Record<string, number>> = {};
  const featureStats: PreprocessingPipeline['featureStats'] = {};

  for (const feat of featureNames) {
    const vals = cleanTrain.map((r) => r[feat]).filter((v) => !isMissingValue(v)).map((v) => String(v).trim());
    const allNumeric = vals.length > 0 && vals.every((v) => Number.isFinite(Number(v)));

    if (allNumeric) {
      const nums = vals.map(Number).sort((a, b) => a - b);
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, nums.length);
      const std = Math.sqrt(variance);
      const median = nums.length % 2 === 1 ? nums[(nums.length - 1) / 2] : (nums[nums.length / 2 - 1] + nums[nums.length / 2]) / 2;

      imputationValues[feat] = missingStrategy === 'mean' ? Number(mean.toFixed(6)) : Number(median.toFixed(6));
      featureStats[feat] = {
        min: Number(nums[0].toFixed(4)),
        max: Number(nums[nums.length - 1].toFixed(4)),
        mean: Number(mean.toFixed(4)),
        std: Number(std.toFixed(4)),
        dtype: 'numeric',
      };
    } else {
      const counts = new Map<string, number>();
      for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
      const sortedCats = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      const modeVal = sortedCats[0]?.[0] ?? 'unknown';
      imputationValues[feat] = modeVal;

      const options = Array.from(counts.keys()).sort();
      const encoder: Record<string, number> = {};
      options.forEach((opt, idx) => {
        encoder[opt] = idx;
      });
      categoricalEncoders[feat] = encoder;
      featureStats[feat] = {
        min: 0,
        max: Math.max(0, options.length - 1),
        mean: 0,
        std: 1,
        dtype: 'categorical',
        options,
      };
    }
  }

  const encodeRows = (rows: Record<string, string>[]): { X: number[][]; y: number[] } => {
    const X: number[][] = [];
    const y: number[] = [];
    for (const r of rows) {
      const targetVal = String(r[targetColumn]).trim();
      const yIdx = classMap.get(targetVal);
      if (yIdx === undefined) continue;
      const vec: number[] = [];
      for (const feat of featureNames) {
        const raw = isMissingValue(r[feat]) ? imputationValues[feat] : String(r[feat]).trim();
        const enc = categoricalEncoders[feat];
        if (enc) {
          const key = String(raw);
          vec.push(enc[key] !== undefined ? enc[key] : 0);
        } else {
          const num = Number(raw);
          vec.push(Number.isFinite(num) ? num : Number(imputationValues[feat] ?? 0));
        }
      }
      X.push(vec);
      y.push(yIdx);
    }
    return { X, y };
  };

  const trainEncoded = encodeRows(cleanTrain);
  const testEncoded = encodeRows(cleanTest);

  let scaler: ScalerState | null = null;
  let XTrain = trainEncoded.X;
  let XTest = testEncoded.X;

  if (scaleFeatures) {
    scaler = fitScaler(XTrain);
    XTrain = applyScaler(XTrain, scaler);
    XTest = applyScaler(XTest, scaler);
  }

  return {
    XTrain,
    yTrain: trainEncoded.y,
    XTest,
    yTest: testEncoded.y,
    pipeline: {
      targetColumn,
      featureNames,
      classLabels,
      categoricalEncoders,
      imputationValues,
      missingStrategy,
      scaleFeatures,
      scaler,
      featureStats,
    },
  };
}

export function fitScaler(X: number[][]): ScalerState {
  if (X.length === 0) return { means: [], stds: [] };
  const dims = X[0].length;
  const means = new Array(dims).fill(0);
  const stds = new Array(dims).fill(1);

  for (const row of X) {
    for (let j = 0; j < dims; j++) means[j] += row[j];
  }
  for (let j = 0; j < dims; j++) means[j] /= X.length;

  for (const row of X) {
    for (let j = 0; j < dims; j++) stds[j] += (row[j] - means[j]) ** 2;
  }
  for (let j = 0; j < dims; j++) {
    const variance = (stds[j] - 1) / Math.max(1, X.length);
    const s = Math.sqrt(Math.max(0, variance));
    stds[j] = s > 1e-8 ? s : 1;
  }
  return { means, stds };
}

export function applyScaler(X: number[][], scaler: ScalerState): number[][] {
  return X.map((row) => row.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]));
}

export function transformSingleSample(
  input: Record<string, string | number>,
  pipeline: PreprocessingPipeline
): number[] {
  const vec = pipeline.featureNames.map((feat) => {
    const rawVal = input[feat];
    const cleanVal = isMissingValue(rawVal) ? pipeline.imputationValues[feat] : String(rawVal).trim();
    const enc = pipeline.categoricalEncoders[feat];
    if (enc) {
      const k = String(cleanVal);
      if (enc[k] === undefined) {
        const numericAttempt = Number(cleanVal);
        if (Number.isFinite(numericAttempt) && numericAttempt >= 0 && numericAttempt < Object.keys(enc).length) {
          return numericAttempt;
        }
        return 0;
      }
      return enc[k];
    }
    const num = Number(cleanVal);
    if (!Number.isFinite(num)) {
      throw new Error(`Invalid numeric value for feature "${feat}".`);
    }
    return num;
  });

  if (pipeline.scaleFeatures && pipeline.scaler) {
    return applyScaler([vec], pipeline.scaler)[0];
  }
  return vec;
}
