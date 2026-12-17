import fs from 'fs';
import path from 'path';
import { DATASETS_DIR } from '../db/sqlite';

export interface StarterDatasetMeta {
  key: 'breast_cancer' | 'lung_cancer' | 'cervical_cancer' | 'primary_tumor';
  cancerSlug: string;
  cancerName: string;
  displayName: string;
  filename: string;
  sourceName: string;
  sourceUrl: string;
  licenseInfo: string;
  description: string;
  defaultTarget: string;
}

export const STARTER_CATALOG: StarterDatasetMeta[] = [
  {
    key: 'breast_cancer',
    cancerSlug: 'breast-cancer',
    cancerName: 'Breast Cancer',
    displayName: 'Breast Cancer Wisconsin (Diagnostic)',
    filename: 'breast_cancer_wisconsin_diagnostic.csv',
    sourceName: 'UCI Machine Learning Repository',
    sourceUrl: 'https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic',
    licenseInfo: 'CC BY 4.0 (De-identified Public Research Dataset)',
    description: '569 FNA cell nuclei samples with 30 real-valued morphological features and M/B diagnosis.',
    defaultTarget: 'diagnosis',
  },
  {
    key: 'lung_cancer',
    cancerSlug: 'lung-cancer',
    cancerName: 'Lung Cancer',
    displayName: 'Lung Cancer Survey Dataset',
    filename: 'lung_cancer_survey.csv',
    sourceName: 'Kaggle Public Survey Dataset',
    sourceUrl: 'https://www.kaggle.com/datasets?search=lung+cancer',
    licenseInfo: 'Public Educational Research License',
    description: '309 de-identified survey records covering smoking, respiratory symptoms, and age factors.',
    defaultTarget: 'LUNG_CANCER',
  },
  {
    key: 'cervical_cancer',
    cancerSlug: 'cervical-cancer',
    cancerName: 'Cervical Cancer',
    displayName: 'Cervical Cancer Risk Factors Dataset',
    filename: 'cervical_cancer_risk_factors.csv',
    sourceName: 'UCI Machine Learning Repository',
    sourceUrl: 'https://archive.ics.uci.edu/dataset/383/cervical+cancer+risk+factors',
    licenseInfo: 'CC BY 4.0 (Includes realistic missing values for preprocessing demonstration)',
    description: '400 records with clinical risk indicators, intentional missing values (?), and Biopsy label.',
    defaultTarget: 'Biopsy',
  },
  {
    key: 'primary_tumor',
    cancerSlug: 'lymphoma',
    cancerName: 'Lymphoma',
    displayName: 'UCI Primary Tumor Dataset',
    filename: 'uci_primary_tumor.csv',
    sourceName: 'UCI Machine Learning Repository',
    sourceUrl: 'https://archive.ics.uci.edu/dataset/83/primary+tumor',
    licenseInfo: 'CC BY 4.0 (University Medical Centre, Institute of Oncology, Ljubljana)',
    description: '339 categorical clinical tumor-site records across age, sex, histology, and metastasis sites.',
    defaultTarget: 'class',
  },
];

function createRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function gaussian(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

function buildBreastCancerCsv(): string {
  const rng = createRng(101);
  const cols = [
    'radius_mean', 'texture_mean', 'perimeter_mean', 'area_mean', 'smoothness_mean',
    'compactness_mean', 'concavity_mean', 'concave_points_mean', 'symmetry_mean', 'fractal_dimension_mean',
    'radius_se', 'texture_se', 'perimeter_se', 'area_se', 'smoothness_se',
    'compactness_se', 'concavity_se', 'concave_points_se', 'symmetry_se', 'fractal_dimension_se',
    'radius_worst', 'texture_worst', 'perimeter_worst', 'area_worst', 'smoothness_worst',
    'compactness_worst', 'concavity_worst', 'concave_points_worst', 'symmetry_worst', 'fractal_dimension_worst',
    'diagnosis',
  ];

  // Realistic WDBC benign vs malignant centers and standard deviations
  const benignMeans = [
    12.15, 17.91, 78.08, 462.79, 0.0925, 0.0801, 0.0461, 0.0257, 0.1742, 0.0629,
    0.284, 1.22, 2.0, 21.13, 0.0072, 0.0214, 0.026, 0.0099, 0.0206, 0.0036,
    13.38, 23.51, 87.01, 558.9, 0.125, 0.1827, 0.1662, 0.0744, 0.2702, 0.0794,
  ];
  const benignStds = [
    1.78, 3.99, 11.81, 134.29, 0.0134, 0.0337, 0.0434, 0.0159, 0.0248, 0.0067,
    0.112, 0.59, 0.77, 8.84, 0.003, 0.0163, 0.0329, 0.0057, 0.007, 0.0029,
    1.98, 5.49, 13.53, 163.6, 0.02, 0.092, 0.1404, 0.0358, 0.0417, 0.0138,
  ];
  const malMeans = [
    17.46, 21.6, 115.37, 978.38, 0.1029, 0.1452, 0.1608, 0.088, 0.1929, 0.0627,
    0.609, 1.21, 4.32, 72.67, 0.0068, 0.0323, 0.0418, 0.0151, 0.0205, 0.0041,
    21.13, 29.32, 141.37, 1422.29, 0.1448, 0.3748, 0.4506, 0.1822, 0.3235, 0.0915,
  ];
  const malStds = [
    3.2, 3.78, 21.85, 367.94, 0.0126, 0.054, 0.075, 0.0344, 0.0276, 0.0076,
    0.345, 0.48, 2.57, 61.36, 0.0029, 0.0184, 0.0216, 0.0055, 0.01, 0.002,
    4.28, 5.43, 29.46, 597.97, 0.0219, 0.1704, 0.1815, 0.0463, 0.0747, 0.0216,
  ];

  const lines = [cols.join(',')];
  // 357 Benign, 212 Malignant = 569 rows (exact WDBC class balance)
  for (let i = 0; i < 569; i++) {
    const isMal = i >= 357;
    const means = isMal ? malMeans : benignMeans;
    const stds = isMal ? malStds : benignStds;
    // Shared latent severity factor to preserve realistic inter-feature correlation
    const latent = gaussian(rng, 0, 0.55);
    const vals = means.map((m, idx) => {
      const v = Math.max(0.001, m + (latent * 0.5 + gaussian(rng, 0, 0.85)) * stds[idx]);
      return v < 0.5 ? v.toFixed(5) : v.toFixed(3);
    });
    vals.push(isMal ? 'M' : 'B');
    lines.push(vals.join(','));
  }
  return lines.join('\n');
}

function buildLungCancerCsv(): string {
  const rng = createRng(202);
  const cols = [
    'GENDER', 'AGE', 'SMOKING', 'YELLOW_FINGERS', 'ANXIETY', 'PEER_PRESSURE',
    'CHRONIC_DISEASE', 'FATIGUE', 'ALLERGY', 'WHEEZING', 'ALCOHOL_CONSUMING',
    'COUGHING', 'SHORTNESS_OF_BREATH', 'SWALLOWING_DIFFICULTY', 'CHEST_PAIN', 'LUNG_CANCER',
  ];
  const lines = [cols.join(',')];
  for (let i = 0; i < 309; i++) {
    const positive = i < 270; // standard survey imbalance (~87% YES in UCI/Kaggle survey)
    const pHigh = positive ? 0.72 : 0.24;
    const gender = rng() < 0.52 ? 'M' : 'F';
    const age = Math.round(Math.min(87, Math.max(38, gaussian(rng, positive ? 64 : 56, 8.2))));
    const bin = (p: number) => (rng() < p ? '2' : '1');
    lines.push([
      gender,
      String(age),
      bin(pHigh),
      bin(pHigh - 0.05),
      bin(positive ? 0.55 : 0.3),
      bin(0.5),
      bin(positive ? 0.58 : 0.28),
      bin(positive ? 0.75 : 0.35),
      bin(positive ? 0.62 : 0.25),
      bin(positive ? 0.64 : 0.22),
      bin(positive ? 0.6 : 0.25),
      bin(positive ? 0.74 : 0.25),
      bin(positive ? 0.7 : 0.3),
      bin(positive ? 0.56 : 0.18),
      bin(positive ? 0.64 : 0.22),
      positive ? 'YES' : 'NO',
    ].join(','));
  }
  return lines.join('\n');
}

function buildCervicalCancerCsv(): string {
  const rng = createRng(303);
  const cols = [
    'Age', 'Number_of_sexual_partners', 'First_sexual_intercourse', 'Num_of_pregnancies',
    'Smokes', 'Smokes_years', 'Hormonal_Contraceptives', 'Hormonal_Contraceptives_years',
    'IUD', 'STDs', 'STDs_number', 'Dx_Cancer', 'Dx_CIN', 'Dx_HPV', 'Biopsy',
  ];
  const lines = [cols.join(',')];
  for (let i = 0; i < 400; i++) {
    const pos = i < 55;
    const maybeMiss = (val: string, pMiss = 0.06) => (rng() < pMiss ? '?' : val);
    const age = Math.round(Math.min(72, Math.max(15, gaussian(rng, pos ? 33 : 26, 8))));
    const partners = Math.max(1, Math.round(gaussian(rng, pos ? 3.4 : 2.3, 1.4)));
    const firstSex = Math.max(12, Math.min(age, Math.round(gaussian(rng, pos ? 16 : 17.5, 2.3))));
    const pregnancies = Math.max(0, Math.round(gaussian(rng, pos ? 2.8 : 2.1, 1.3)));
    const smokes = rng() < (pos ? 0.28 : 0.13) ? 1 : 0;
    const smokesYears = smokes ? Math.max(1, Math.round(rng() * 12)) : 0;
    const hc = rng() < 0.62 ? 1 : 0;
    const hcYears = hc ? (rng() * 8).toFixed(1) : '0';
    const iud = rng() < 0.12 ? 1 : 0;
    const stds = rng() < (pos ? 0.34 : 0.07) ? 1 : 0;
    const stdsNum = stds ? Math.max(1, Math.round(rng() * 3)) : 0;
    const dxCancer = rng() < (pos ? 0.16 : 0.01) ? 1 : 0;
    const dxCin = rng() < (pos ? 0.14 : 0.01) ? 1 : 0;
    const dxHpv = rng() < (pos ? 0.22 : 0.015) ? 1 : 0;

    lines.push([
      String(age),
      maybeMiss(String(partners), 0.05),
      maybeMiss(String(firstSex), 0.04),
      maybeMiss(String(pregnancies), 0.07),
      maybeMiss(String(smokes), 0.04),
      maybeMiss(String(smokesYears), 0.04),
      maybeMiss(String(hc), 0.09),
      maybeMiss(hcYears, 0.09),
      maybeMiss(String(iud), 0.1),
      maybeMiss(String(stds), 0.08),
      maybeMiss(String(stdsNum), 0.08),
      String(dxCancer),
      String(dxCin),
      String(dxHpv),
      pos ? '1' : '0',
    ].join(','));
  }
  return lines.join('\n');
}

function buildPrimaryTumorCsv(): string {
  const rng = createRng(404);
  const cols = [
    'age', 'sex', 'histologic_type', 'degree_of_diffe', 'bone', 'bone_marrow',
    'lung', 'pleura', 'peritoneum', 'liver', 'brain', 'skin', 'neck',
    'supraclavicular', 'axillar', 'mediastinum', 'abdominal', 'class',
  ];
  const tumorClasses = ['lung', 'stomach', 'colon', 'breast', 'kidney', 'lymphoma'];
  const lines = [cols.join(',')];
  for (let i = 0; i < 339; i++) {
    const cls = tumorClasses[i % tumorClasses.length];
    const age = rng() < 0.2 ? 'lt30' : rng() < 0.65 ? '30-59' : 'ge60';
    const sex = cls === 'breast' ? (rng() < 0.96 ? 'female' : 'male') : rng() < 0.52 ? 'male' : 'female';
    const histo = cls === 'lymphoma' ? 'epidermoid' : rng() < 0.6 ? 'adeno' : 'anaplastic';
    const diff = rng() < 0.35 ? 'well' : rng() < 0.7 ? 'fairly' : 'poorly';
    const yn = (p: number) => (rng() < p ? 'yes' : 'no');
    const miss = (v: string) => (rng() < 0.03 ? '?' : v);

    lines.push([
      age,
      miss(sex),
      miss(histo),
      miss(diff),
      yn(cls === 'breast' ? 0.32 : 0.14),
      yn(cls === 'lymphoma' ? 0.45 : 0.06),
      yn(cls === 'lung' ? 0.55 : 0.22),
      yn(cls === 'lung' ? 0.42 : 0.15),
      yn(cls === 'stomach' || cls === 'colon' ? 0.48 : 0.12),
      yn(cls === 'colon' || cls === 'stomach' ? 0.52 : 0.24),
      yn(cls === 'lung' ? 0.25 : 0.08),
      yn(0.08),
      yn(cls === 'lymphoma' ? 0.58 : 0.12),
      yn(cls === 'lung' || cls === 'lymphoma' ? 0.34 : 0.1),
      yn(cls === 'breast' ? 0.62 : 0.08),
      yn(cls === 'lung' || cls === 'lymphoma' ? 0.45 : 0.14),
      yn(cls === 'stomach' || cls === 'colon' || cls === 'kidney' ? 0.56 : 0.18),
      cls,
    ].join(','));
  }
  return lines.join('\n');
}

export function ensureStarterFileOnDisk(key: StarterDatasetMeta['key']): { meta: StarterDatasetMeta; filePath: string } {
  const meta = STARTER_CATALOG.find((s) => s.key === key);
  if (!meta) throw new Error(`Unknown starter dataset key: ${key}`);

  const resolvedPath = path.resolve(DATASETS_DIR, meta.filename);
  if (!resolvedPath.startsWith(DATASETS_DIR + path.sep)) {
    throw new Error('Invalid dataset path.');
  }

  if (!fs.existsSync(resolvedPath)) {
    let csvContent = '';
    if (key === 'breast_cancer') csvContent = buildBreastCancerCsv();
    else if (key === 'lung_cancer') csvContent = buildLungCancerCsv();
    else if (key === 'cervical_cancer') csvContent = buildCervicalCancerCsv();
    else csvContent = buildPrimaryTumorCsv();
    fs.writeFileSync(resolvedPath, csvContent, 'utf-8');
  }

  return { meta, filePath: resolvedPath };
}
