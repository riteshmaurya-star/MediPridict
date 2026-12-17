import { StarterDatasetMeta } from '../data/starterDatasets';
import { isMissingValue } from './preprocessing';

export type ScreeningCancerSlug = 'lung-cancer' | 'breast-cancer' | 'cervical-cancer';

export interface ScreeningQuestionnaireAnswers {
  age?: number;
  gender?: 'M' | 'F';
  smoking?: boolean;
  yellowFingers?: boolean;
  coughing?: boolean;
  shortnessOfBreath?: boolean;
  fatigue?: boolean;
  chestPain?: boolean;
  wheezing?: boolean;
  swallowingDifficulty?: boolean;
  chronicDisease?: boolean;
  alcohol?: boolean;
  allergy?: boolean;
  anxiety?: boolean;
  // Breast screening questions
  breastLump?: boolean;
  skinDimpling?: boolean;
  priorAbnormalImaging?: boolean;
  familyHistory?: boolean;
  // Cervical screening questions
  pregnancies?: number;
  hormonalContraceptives?: boolean;
  stdsHistory?: boolean;
  hpvPositive?: boolean;
  abnormalPapOrCin?: boolean;
}

export const SCREENING_STARTER_KEY_MAP: Record<ScreeningCancerSlug, StarterDatasetMeta['key']> = {
  'lung-cancer': 'lung_cancer',
  'breast-cancer': 'breast_cancer',
  'cervical-cancer': 'cervical_cancer',
};

export function isSupportedScreeningSlug(slug: string): slug is ScreeningCancerSlug {
  return slug === 'lung-cancer' || slug === 'breast-cancer' || slug === 'cervical-cancer';
}

const HUMAN_FEATURE_LABELS: Record<string, string> = {
  AGE: 'Patient Age',
  GENDER: 'Biological Sex',
  SMOKING: 'Smoking History',
  YELLOW_FINGERS: 'Nicotine Finger Staining',
  ANXIETY: 'Anxiety / Stress Indicator',
  PEER_PRESSURE: 'Social / Environmental Exposure',
  CHRONIC_DISEASE: 'Chronic Respiratory / Medical Condition',
  FATIGUE: 'Persistent Fatigue',
  ALLERGY: 'Respiratory Allergies',
  WHEEZING: 'Wheezing',
  ALCOHOL_CONSUMING: 'Alcohol Consumption',
  COUGHING: 'Persistent Cough',
  SHORTNESS_OF_BREATH: 'Shortness of Breath',
  SWALLOWING_DIFFICULTY: 'Difficulty Swallowing',
  CHEST_PAIN: 'Chest Pain',
  radius_mean: 'Mean Cell Nucleus Radius',
  texture_mean: 'Mean Cell Texture',
  perimeter_mean: 'Mean Nucleus Perimeter',
  area_mean: 'Mean Nucleus Area',
  smoothness_mean: 'Mean Cell Smoothness',
  compactness_mean: 'Mean Cell Compactness',
  concavity_mean: 'Mean Cell Concavity',
  concave_points_mean: 'Mean Concave Points',
  radius_worst: 'Worst Cell Nucleus Radius',
  texture_worst: 'Worst Cell Texture',
  perimeter_worst: 'Worst Nucleus Perimeter',
  area_worst: 'Worst Nucleus Area',
  concavity_worst: 'Worst Cell Concavity',
  concave_points_worst: 'Worst Concave Points',
  Age: 'Patient Age',
  Number_of_sexual_partners: 'Sexual Partners Count',
  First_sexual_intercourse: 'Age at First Intercourse',
  Num_of_pregnancies: 'Number of Pregnancies',
  Smokes: 'Smoking History',
  Smokes_years: 'Years of Smoking',
  Hormonal_Contraceptives: 'Hormonal Contraceptives',
  Hormonal_Contraceptives_years: 'Years on Contraceptives',
  IUD: 'Intrauterine Device (IUD)',
  STDs: 'History of STDs',
  STDs_number: 'Number of Prior STDs',
  Dx_Cancer: 'Prior Cancer Finding',
  Dx_CIN: 'Abnormal Cervical Biopsy / CIN',
  Dx_HPV: 'HPV Positive History',
};

export function humanizeFeatureName(feature: string): string {
  if (HUMAN_FEATURE_LABELS[feature]) return HUMAN_FEATURE_LABELS[feature];
  return feature
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeLookupKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function mapScreeningInputToFeatures(params: {
  cancerSlug: ScreeningCancerSlug;
  featureNames: string[];
  imputationValues: Record<string, number | string>;
  answers: ScreeningQuestionnaireAnswers;
  reportFeatures?: Record<string, string | number>;
}): {
  features: Record<string, string | number>;
  fromReportCount: number;
  fromAnswersCount: number;
  fromBaselineCount: number;
} {
  const { cancerSlug, featureNames, imputationValues, answers, reportFeatures = {} } = params;

  const normalizedReport = new Map<string, string | number>();
  for (const [k, v] of Object.entries(reportFeatures)) {
    if (!isMissingValue(v)) {
      normalizedReport.set(normalizeLookupKey(k), v);
    }
  }

  const answerMap: Record<string, string | number> = {};

  if (cancerSlug === 'lung-cancer') {
    const yn = (val?: boolean) => (val ? '2' : '1');
    answerMap.AGE = answers.age ?? 54;
    answerMap.GENDER = answers.gender === 'F' ? 'F' : 'M';
    answerMap.SMOKING = yn(answers.smoking);
    answerMap.YELLOW_FINGERS = yn(answers.yellowFingers ?? answers.smoking);
    answerMap.ANXIETY = yn(answers.anxiety);
    answerMap.PEER_PRESSURE = yn(answers.smoking);
    answerMap.CHRONIC_DISEASE = yn(answers.chronicDisease);
    answerMap.FATIGUE = yn(answers.fatigue);
    answerMap.ALLERGY = yn(answers.allergy);
    answerMap.WHEEZING = yn(answers.wheezing);
    answerMap.ALCOHOL_CONSUMING = yn(answers.alcohol);
    answerMap.COUGHING = yn(answers.coughing);
    answerMap.SHORTNESS_OF_BREATH = yn(answers.shortnessOfBreath);
    answerMap.SWALLOWING_DIFFICULTY = yn(answers.swallowingDifficulty);
    answerMap.CHEST_PAIN = yn(answers.chestPain);
  } else if (cancerSlug === 'cervical-cancer') {
    const yn01 = (val?: boolean) => (val ? 1 : 0);
    answerMap.Age = answers.age ?? 30;
    answerMap.Num_of_pregnancies = answers.pregnancies ?? 1;
    answerMap.Smokes = yn01(answers.smoking);
    answerMap.Smokes_years = answers.smoking ? 6 : 0;
    answerMap.Hormonal_Contraceptives = yn01(answers.hormonalContraceptives);
    answerMap.Hormonal_Contraceptives_years = answers.hormonalContraceptives ? 4 : 0;
    answerMap.STDs = yn01(answers.stdsHistory);
    answerMap.STDs_number = answers.stdsHistory ? 1 : 0;
    answerMap.Dx_HPV = yn01(answers.hpvPositive);
    answerMap.Dx_CIN = yn01(answers.abnormalPapOrCin);
    answerMap.Dx_Cancer = yn01(answers.priorAbnormalImaging);
  } else if (cancerSlug === 'breast-cancer') {
    // Only synthesize coarse screening proxy profiles when the user didn't supply biopsy metrics in a report.
    // Any biopsy lab values present in the medical report will strictly override these defaults.
    const riskScore =
      (answers.breastLump ? 1 : 0) +
      (answers.skinDimpling ? 1 : 0) +
      (answers.priorAbnormalImaging ? 1 : 0) +
      (answers.familyHistory ? 0.5 : 0);

    if (riskScore >= 2) {
      Object.assign(answerMap, {
        radius_mean: 17.6,
        texture_mean: 21.8,
        perimeter_mean: 116.0,
        area_mean: 985.0,
        smoothness_mean: 0.104,
        compactness_mean: 0.148,
        concavity_mean: 0.162,
        concave_points_mean: 0.089,
        symmetry_mean: 0.194,
        fractal_dimension_mean: 0.063,
        radius_se: 0.61,
        perimeter_se: 4.35,
        area_se: 73.0,
        radius_worst: 21.2,
        texture_worst: 29.4,
        perimeter_worst: 142.0,
        area_worst: 1430.0,
        smoothness_worst: 0.145,
        compactness_worst: 0.375,
        concavity_worst: 0.452,
        concave_points_worst: 0.183,
        symmetry_worst: 0.324,
        fractal_dimension_worst: 0.092,
      });
    } else if (riskScore === 0 && (answers.breastLump === false || answers.priorAbnormalImaging === false)) {
      Object.assign(answerMap, {
        radius_mean: 11.9,
        texture_mean: 17.5,
        perimeter_mean: 76.5,
        area_mean: 445.0,
        smoothness_mean: 0.091,
        compactness_mean: 0.076,
        concavity_mean: 0.042,
        concave_points_mean: 0.023,
        symmetry_mean: 0.172,
        fractal_dimension_mean: 0.062,
        radius_se: 0.27,
        perimeter_se: 1.95,
        area_se: 20.5,
        radius_worst: 13.1,
        texture_worst: 23.0,
        perimeter_worst: 85.2,
        area_worst: 540.0,
        smoothness_worst: 0.123,
        compactness_worst: 0.178,
        concavity_worst: 0.158,
        concave_points_worst: 0.071,
        symmetry_worst: 0.268,
        fractal_dimension_worst: 0.078,
      });
    }
  }

  const features: Record<string, string | number> = {};
  let fromReportCount = 0;
  let fromAnswersCount = 0;
  let fromBaselineCount = 0;

  const coerceForFeature = (feat: string, raw: string | number): string | number => {
    if (typeof raw === 'number') return raw;
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (feat === 'GENDER') {
      if (['male', 'm', 'man'].includes(lower)) return 'M';
      if (['female', 'f', 'woman'].includes(lower)) return 'F';
      return trimmed;
    }
    if (['yes', 'true', 'positive', 'present', 'high', 'detected'].includes(lower)) {
      return cancerSlug === 'lung-cancer' ? '2' : 1;
    }
    if (['no', 'false', 'negative', 'absent', 'none', 'low'].includes(lower)) {
      return cancerSlug === 'lung-cancer' ? '1' : 0;
    }
    return trimmed;
  };

  for (const feat of featureNames) {
    const directReport = reportFeatures[feat];
    const normReport = normalizedReport.get(normalizeLookupKey(feat));
    const reportVal = !isMissingValue(directReport) ? directReport : normReport;

    if (!isMissingValue(reportVal)) {
      features[feat] = coerceForFeature(feat, reportVal as string | number);
      fromReportCount++;
    } else if (!isMissingValue(answerMap[feat])) {
      features[feat] = answerMap[feat];
      fromAnswersCount++;
    } else {
      features[feat] = imputationValues[feat] ?? 0;
      fromBaselineCount++;
    }
  }

  return { features, fromReportCount, fromAnswersCount, fromBaselineCount };
}

export function interpretScreeningVerdict(
  cancerSlug: ScreeningCancerSlug,
  predictedClass: string,
  classProbabilities: Array<{ label: string; probability: number }>
): {
  hasCancerPattern: boolean;
  positiveProbability: number;
  verdictTitle: string;
  verdictAnswer: string;
  verdictSummary: string;
} {
  const positiveLabel =
    cancerSlug === 'breast-cancer' ? 'M' : cancerSlug === 'lung-cancer' ? 'YES' : '1';

  const positiveEntry = classProbabilities.find(
    (p) => p.label.trim().toUpperCase() === positiveLabel.toUpperCase()
  );
  const positiveProbability = positiveEntry ? positiveEntry.probability : 0;
  const hasCancerPattern = predictedClass.trim().toUpperCase() === positiveLabel.toUpperCase();

  if (hasCancerPattern) {
    return {
      hasCancerPattern: true,
      positiveProbability,
      verdictTitle: 'Cancer Pattern Detected (Elevated Risk Profile)',
      verdictAnswer: 'Yes — Cancer-associated pattern detected',
      verdictSummary:
        'Based on the submitted medical report values and health answers, the machine learning model matched a pattern consistent with positive cases in the reference dataset. Please share your official lab report with a physician for proper medical evaluation.',
    };
  }

  return {
    hasCancerPattern: false,
    positiveProbability,
    verdictTitle: 'No Cancer Pattern Detected (Low Risk Profile)',
    verdictAnswer: 'No — No cancer-associated pattern detected',
    verdictSummary:
      'Based on the submitted medical report values and health answers, the machine learning model matched a non-cancer / low-risk baseline pattern in the reference dataset. Continue routine checkups and consult a doctor if symptoms persist.',
  };
}

export function buildSampleMedicalReport(
  cancerSlug: ScreeningCancerSlug,
  profile: 'high' | 'low'
): { filename: string; content: string } {
  if (cancerSlug === 'breast-cancer') {
    const high = profile === 'high';
    return {
      filename: `sample_breast_biopsy_${profile}_risk.txt`,
      content: [
        'MEDIPREDICT DE-IDENTIFIED PATHOLOGY LAB REPORT',
        'Test Panel: Breast Fine Needle Aspiration (FNA) Cell Morphology',
        `Sample Profile: ${high ? 'Elevated Finding Reference' : 'Normal / Benign Reference'}`,
        '',
        `radius_mean: ${high ? '18.25' : '11.84'}`,
        `texture_mean: ${high ? '22.40' : '17.12'}`,
        `perimeter_mean: ${high ? '121.30' : '75.80'}`,
        `area_mean: ${high ? '1045.0' : '438.5'}`,
        `smoothness_mean: ${high ? '0.106' : '0.089'}`,
        `compactness_mean: ${high ? '0.158' : '0.072'}`,
        `concavity_mean: ${high ? '0.174' : '0.039'}`,
        `concave_points_mean: ${high ? '0.094' : '0.021'}`,
        `symmetry_mean: ${high ? '0.198' : '0.170'}`,
        `fractal_dimension_mean: ${high ? '0.064' : '0.061'}`,
        `radius_worst: ${high ? '22.10' : '12.95'}`,
        `texture_worst: ${high ? '30.20' : '22.40'}`,
        `perimeter_worst: ${high ? '148.50' : '84.10'}`,
        `area_worst: ${high ? '1510.0' : '528.0'}`,
        `concavity_worst: ${high ? '0.470' : '0.149'}`,
        `concave_points_worst: ${high ? '0.191' : '0.068'}`,
      ].join('\n'),
    };
  }

  if (cancerSlug === 'cervical-cancer') {
    const high = profile === 'high';
    return {
      filename: `sample_cervical_screening_${profile}_risk.txt`,
      content: [
        'MEDIPREDICT DE-IDENTIFIED GYNECOLOGY SCREENING REPORT',
        'Test Panel: Cervical Screening & Clinical History',
        `Sample Profile: ${high ? 'High-Risk Screening Reference' : 'Low-Risk Routine Reference'}`,
        '',
        `Age: ${high ? '37' : '27'}`,
        `Number_of_sexual_partners: ${high ? '4' : '2'}`,
        `First_sexual_intercourse: ${high ? '15' : '19'}`,
        `Num_of_pregnancies: ${high ? '3' : '1'}`,
        `Smokes: ${high ? '1' : '0'}`,
        `Smokes_years: ${high ? '9' : '0'}`,
        `Hormonal_Contraceptives: ${high ? '1' : '0'}`,
        `STDs: ${high ? '1' : '0'}`,
        `Dx_HPV: ${high ? '1' : '0'}`,
        `Dx_CIN: ${high ? '1' : '0'}`,
        `Dx_Cancer: ${high ? '1' : '0'}`,
      ].join('\n'),
    };
  }

  const high = profile === 'high';
  return {
    filename: `sample_lung_screening_${profile}_risk.txt`,
    content: [
      'MEDIPREDICT DE-IDENTIFIED PULMONARY SCREENING REPORT',
      'Test Panel: Respiratory Clinical Symptom & Risk Evaluation',
      `Sample Profile: ${high ? 'High-Risk Respiratory Reference' : 'Low-Risk Clear Reference'}`,
      '',
      `GENDER: ${high ? 'M' : 'F'}`,
      `AGE: ${high ? '67' : '42'}`,
      `SMOKING: ${high ? 'Yes' : 'No'}`,
      `YELLOW_FINGERS: ${high ? 'Yes' : 'No'}`,
      `CHRONIC_DISEASE: ${high ? 'Yes' : 'No'}`,
      `FATIGUE: ${high ? 'Yes' : 'No'}`,
      `WHEEZING: ${high ? 'Yes' : 'No'}`,
      `COUGHING: ${high ? 'Yes' : 'No'}`,
      `SHORTNESS_OF_BREATH: ${high ? 'Yes' : 'No'}`,
      `SWALLOWING_DIFFICULTY: ${high ? 'Yes' : 'No'}`,
      `CHEST_PAIN: ${high ? 'Yes' : 'No'}`,
    ].join('\n'),
  };
}
