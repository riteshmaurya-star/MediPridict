import ExcelJS from 'exceljs';
import { isMissingValue, parseCsvText } from './preprocessing';

export interface ParsedReportResult {
  fileName: string;
  fileType: string;
  extractedFeatures: Record<string, string | number>;
  detectedSummary: Array<{ field: string; value: string }>;
  rawSnippet: string;
}

const ALIAS_MAP: Record<string, string> = {
  age: 'AGE',
  patient_age: 'AGE',
  gender: 'GENDER',
  sex: 'GENDER',
  smoking: 'SMOKING',
  smoker: 'SMOKING',
  yellow_fingers: 'YELLOW_FINGERS',
  anxiety: 'ANXIETY',
  peer_pressure: 'PEER_PRESSURE',
  chronic_disease: 'CHRONIC_DISEASE',
  fatigue: 'FATIGUE',
  allergy: 'ALLERGY',
  wheezing: 'WHEEZING',
  alcohol: 'ALCOHOL_CONSUMING',
  alcohol_consuming: 'ALCOHOL_CONSUMING',
  cough: 'COUGHING',
  coughing: 'COUGHING',
  shortness_of_breath: 'SHORTNESS_OF_BREATH',
  breathlessness: 'SHORTNESS_OF_BREATH',
  swallowing_difficulty: 'SWALLOWING_DIFFICULTY',
  chest_pain: 'CHEST_PAIN',
  radius_mean: 'radius_mean',
  mean_radius: 'radius_mean',
  texture_mean: 'texture_mean',
  mean_texture: 'texture_mean',
  perimeter_mean: 'perimeter_mean',
  mean_perimeter: 'perimeter_mean',
  area_mean: 'area_mean',
  mean_area: 'area_mean',
  smoothness_mean: 'smoothness_mean',
  compactness_mean: 'compactness_mean',
  concavity_mean: 'concavity_mean',
  concave_points_mean: 'concave_points_mean',
  symmetry_mean: 'symmetry_mean',
  fractal_dimension_mean: 'fractal_dimension_mean',
  radius_worst: 'radius_worst',
  texture_worst: 'texture_worst',
  perimeter_worst: 'perimeter_worst',
  area_worst: 'area_worst',
  concavity_worst: 'concavity_worst',
  concave_points_worst: 'concave_points_worst',
  number_of_sexual_partners: 'Number_of_sexual_partners',
  first_sexual_intercourse: 'First_sexual_intercourse',
  num_of_pregnancies: 'Num_of_pregnancies',
  smokes: 'Smokes',
  smokes_years: 'Smokes_years',
  hormonal_contraceptives: 'Hormonal_Contraceptives',
  iud: 'IUD',
  stds: 'STDs',
  dx_hpv: 'Dx_HPV',
  dx_cin: 'Dx_CIN',
  dx_cancer: 'Dx_Cancer',
};

function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeYesNo(val: string): string {
  const lower = val.trim().toLowerCase();
  if (['yes', 'true', 'positive', 'present', 'high'].includes(lower)) return '2';
  if (['no', 'false', 'negative', 'absent', 'none', 'low'].includes(lower)) return '1';
  return val.trim();
}

export function extractKeyValuesFromText(text: string): Record<string, string | number> {
  const extracted: Record<string, string | number> = {};
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const match = line.match(/^\s*([A-Za-z0-9_ \-/().]{2,50})\s*[:=]\s*([^\r\n;#]+)/);
    if (!match) continue;
    const rawKey = normalizeKey(match[1]);
    const rawVal = match[2].trim();
    if (!rawKey || isMissingValue(rawVal)) continue;

    const mappedKey = ALIAS_MAP[rawKey] || match[1].trim();
    const numeric = Number(rawVal);
    if (Number.isFinite(numeric)) {
      extracted[mappedKey] = numeric;
      extracted[rawKey] = numeric;
    } else {
      extracted[mappedKey] = rawVal;
      extracted[rawKey] = rawVal;
      if (
        [
          'LUNG_CANCER',
          'SMOKING',
          'YELLOW_FINGERS',
          'ANXIETY',
          'PEER_PRESSURE',
          'CHRONIC_DISEASE',
          'FATIGUE',
          'ALLERGY',
          'WHEEZING',
          'ALCOHOL_CONSUMING',
          'COUGHING',
          'SHORTNESS_OF_BREATH',
          'SWALLOWING_DIFFICULTY',
          'CHEST_PAIN',
        ].includes(mappedKey)
      ) {
        extracted[mappedKey] = normalizeYesNo(rawVal);
      }
    }
  }
  return extracted;
}

function extractReadablePdfText(buffer: Buffer): string {
  // Lightweight pure-JS PDF text extractor (no heavy binary dependency)
  const raw = buffer.toString('latin1');
  const chunks: string[] = [];
  const tjMatches = raw.match(/\(([^()\\]{2,200})\)\s*Tj/g) || [];
  for (const m of tjMatches) {
    const inner = m.replace(/\)\s*Tj$/, '').replace(/^\(/, '');
    chunks.push(inner);
  }
  // Also scan plain ASCII lines in case PDF text is uncompressed
  const asciiLines = raw.replace(/[^\x20-\x7E\r\n]/g, ' ').split(/\r?\n/);
  for (const l of asciiLines) {
    if (/[A-Za-z_]{3,}\s*[:=]\s*[A-Za-z0-9.-]+/.test(l)) {
      chunks.push(l);
    }
  }
  return chunks.join('\n');
}

export async function parseMedicalReportBuffer(
  fileName: string,
  buffer: Buffer
): Promise<ParsedReportResult> {
  const lower = fileName.toLowerCase();
  const ext = lower.slice(lower.lastIndexOf('.'));

  if (ext === '.csv') {
    const text = buffer.toString('utf-8');
    const parsed = parseCsvText(text);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      throw new Error('The uploaded CSV medical report is empty.');
    }
    const firstRow = parsed.rows[0];
    const extracted: Record<string, string | number> = {};
    const summary: Array<{ field: string; value: string }> = [];
    for (const h of parsed.headers) {
      if (['diagnosis', 'LUNG_CANCER', 'Biopsy', 'class', 'target', 'id'].includes(h)) continue;
      const val = firstRow[h];
      if (!isMissingValue(val)) {
        const num = Number(val);
        extracted[h] = Number.isFinite(num) ? num : val;
        summary.push({ field: h, value: String(val) });
      }
    }
    return {
      fileName,
      fileType: 'CSV Lab Report',
      extractedFeatures: extracted,
      detectedSummary: summary.slice(0, 12),
      rawSnippet: text.split(/\r?\n/).slice(0, 4).join('\n'),
    };
  }

  if (ext === '.xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error('Excel medical report contains no worksheets.');
    const rawRows: string[][] = [];
    sheet.eachRow((row) => {
      rawRows.push((row.values as unknown[]).slice(1).map((v) => (v == null ? '' : String(v).trim())));
    });
    if (rawRows.length < 2) throw new Error('Excel report needs a header row and at least one patient record row.');
    const headers = rawRows[0];
    const vals = rawRows[1];
    const extracted: Record<string, string | number> = {};
    const summary: Array<{ field: string; value: string }> = [];
    headers.forEach((h, i) => {
      if (!h || ['diagnosis', 'LUNG_CANCER', 'Biopsy', 'class', 'target', 'id'].includes(h)) return;
      const val = vals[i];
      if (!isMissingValue(val)) {
        const num = Number(val);
        extracted[h] = Number.isFinite(num) ? num : val;
        summary.push({ field: h, value: String(val) });
      }
    });
    return {
      fileName,
      fileType: 'Excel Medical Report',
      extractedFeatures: extracted,
      detectedSummary: summary.slice(0, 12),
      rawSnippet: `${headers.slice(0, 6).join(', ')}\n${vals.slice(0, 6).join(', ')}`,
    };
  }

  if (ext === '.json') {
    const parsed = JSON.parse(buffer.toString('utf-8')) as Record<string, unknown>;
    const extracted: Record<string, string | number> = {};
    const summary: Array<{ field: string; value: string }> = [];
    for (const [k, v] of Object.entries(parsed)) {
      if (isMissingValue(v)) continue;
      const mapped = ALIAS_MAP[normalizeKey(k)] || k;
      extracted[mapped] = typeof v === 'number' ? v : String(v);
      summary.push({ field: mapped, value: String(v) });
    }
    return {
      fileName,
      fileType: 'JSON Report',
      extractedFeatures: extracted,
      detectedSummary: summary.slice(0, 12),
      rawSnippet: JSON.stringify(parsed, null, 2).slice(0, 300),
    };
  }

  // .txt, .pdf, or plain report text
  const text = ext === '.pdf' ? extractReadablePdfText(buffer) : buffer.toString('utf-8');
  const extracted = extractKeyValuesFromText(text);
  const seenKeys = new Set<string>();
  const summary: Array<{ field: string; value: string }> = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_ \-/().]{2,50})\s*[:=]\s*([^\r\n;#]+)/);
    if (!match) continue;
    const rawKey = normalizeKey(match[1]);
    const rawVal = match[2].trim();
    if (!rawKey || isMissingValue(rawVal)) continue;
    const mappedKey = ALIAS_MAP[rawKey] || match[1].trim();
    if (seenKeys.has(mappedKey)) continue;
    seenKeys.add(mappedKey);
    summary.push({ field: mappedKey, value: rawVal });
    if (summary.length >= 14) break;
  }

  return {
    fileName,
    fileType: ext === '.pdf' ? 'PDF Medical Report' : 'Text Lab Report',
    extractedFeatures: extracted,
    detectedSummary: summary,
    rawSnippet: text.slice(0, 350),
  };
}
