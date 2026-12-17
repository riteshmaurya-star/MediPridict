export type PageId =
  | 'home'
  | 'dashboard'
  | 'categories'
  | 'prediction'
  | 'explorer'
  | 'datasets'
  | 'supervised'
  | 'unsupervised'
  | 'reinforcement'
  | 'comparison'
  | 'explainability'
  | 'history'
  | 'about'
  | 'settings';

export interface CancerCategory {
  id: number;
  slug: string;
  name: string;
  overview: string;
  dataset_source: string;
  source_url: string;
  dataset_info: string;
  starter_supported: number;
  image_extension_ready: number;
  image_modality: string | null;
  dataset_count: number;
  dataset_available: boolean;
  trained_model_count: number;
  training_status: string;
  evaluation_status: string;
  prediction_available: boolean;
  best_accuracy: number | null;
  available_algorithms: string[];
}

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

export interface DatasetRecord {
  id: number;
  cancer_type_id: number;
  cancer_type_name: string;
  cancer_type_slug: string;
  name: string;
  filename: string;
  source_name: string;
  source_url: string;
  license_info: string;
  row_count: number;
  column_count: number;
  missing_count: number;
  duplicate_count: number;
  is_cleaned: number;
  created_at: string;
  columns: string[];
  stats: DatasetProfile;
}

export interface StarterDatasetItem {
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
  alreadyImported: boolean;
}

export interface FeatureImportanceEntry {
  feature: string;
  modelImportance: number;
  permutationImportance: number;
}

export interface ClassificationReportRow {
  label: string;
  precision: number;
  recall: number;
  f1Score: number;
  support: number;
}

export interface TrainedModelRecord {
  id: number;
  cancer_type_id: number;
  cancer_type_name: string;
  cancer_type_slug: string;
  dataset_id: number;
  dataset_name: string;
  name: string;
  algorithm: string;
  target_column: string;
  feature_columns: string[];
  class_labels: string[];
  test_size: number;
  random_seed: number;
  scaling_enabled: number;
  missing_strategy: string;
  created_at: string;
  accuracy: number;
  precision_score: number;
  recall_score: number;
  f1_score: number;
  roc_auc: number | null;
  confusion_matrix: number[][];
  classification_report: ClassificationReportRow[];
  feature_importances: FeatureImportanceEntry[];
  training_time_ms: number;
  train_samples: number;
  test_samples: number;
  false_positives: number;
  false_negatives: number;
  feature_stats: Record<
    string,
    { min: number; max: number; mean: number; std: number; dtype: 'numeric' | 'categorical'; options?: string[] }
  >;
}

export interface PredictionResult {
  predictionId: number;
  cancerCategory: string;
  modelId: number;
  modelName: string;
  algorithm: string;
  predictedClass: string;
  classProbabilities: Array<{ label: string; probability: number }>;
  evaluationAccuracy: number;
  evaluationF1Score: number;
  localFactors: Array<{ feature: string; scaledValue: number; importance: number; direction: 'positive' | 'negative' | 'neutral' }>;
  timestamp: string;
  safetyNote: string;
}

export interface PredictionHistoryItem {
  id: number;
  cancer_type_id: number;
  cancer_type_name: string;
  model_id: number;
  model_name: string;
  algorithm: string;
  predicted_class: string;
  probabilities: Array<{ label: string; probability: number }>;
  input_summary: Record<string, string | number>;
  evaluation_accuracy: number;
  created_at: string;
}

export interface UnsupervisedResult {
  algorithm: string;
  nSamples: number;
  nFeatures: number;
  nClusters: number;
  noiseCount: number;
  silhouetteScore: number | null;
  daviesBouldinScore: number | null;
  explainedVarianceRatio: [number, number];
  pcaPoints: Array<{ index: number; pc1: number; pc2: number; cluster: number; label?: string }>;
  clusterDistribution: Array<{ cluster: string; count: number; percentage: number }>;
  note: string;
}

export interface QLearningResult {
  config: {
    episodes: number;
    learningRate: number;
    discountFactor: number;
    epsilonStart: number;
    epsilonDecay: number;
  };
  states: string[];
  actions: string[];
  episodeMetrics: Array<{
    episode: number;
    totalReward: number;
    movingAverageReward: number;
    epsilon: number;
    stepsToTerminal: number;
  }>;
  qTable: Array<{
    stateId: number;
    stateName: string;
    qValues: number[];
    bestAction: string;
    bestValue: number;
  }>;
  initialAvgReward: number;
  finalAvgReward: number;
  optimalPolicySummary: Array<{ state: string; recommendedAction: string; expectedValue: number }>;
  disclaimer: string;
}

export interface DashboardStats {
  summary: {
    totalCancerCategories: number;
    importedDatasets: number;
    trainedModels: number;
    availablePredictionModules: number;
    experimentalPredictions: number;
  };
  datasetDistribution: Array<{ category: string; datasets: number; totalRows: number }>;
  categoryCoverage: {
    predictionReady: number;
    datasetOnly: number;
    awaitingDataset: number;
  };
  modelMetrics: Array<{
    id: number;
    name: string;
    algorithm: string;
    cancerType: string;
    accuracy: number;
    precision: number;
    recall: number;
    f1Score: number;
    rocAuc: number | null;
    trainingTimeMs: number;
    confusionMatrix: number[][];
    classLabels: string[];
  }>;
}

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
  breastLump?: boolean;
  skinDimpling?: boolean;
  priorAbnormalImaging?: boolean;
  familyHistory?: boolean;
  pregnancies?: number;
  hormonalContraceptives?: boolean;
  stdsHistory?: boolean;
  hpvPositive?: boolean;
  abnormalPapOrCin?: boolean;
}

export interface ParsedMedicalReport {
  fileName: string;
  fileType: string;
  extractedFeatures: Record<string, string | number>;
  detectedSummary: Array<{ field: string; value: string }>;
  rawSnippet: string;
}

export interface ScreeningAssessmentResult {
  predictionId: number;
  cancerSlug: ScreeningCancerSlug;
  cancerCategory: string;
  hasCancerPattern: boolean;
  verdictTitle: string;
  verdictAnswer: string;
  verdictSummary: string;
  positiveProbability: number;
  predictedClass: string;
  classProbabilities: Array<{ label: string; probability: number }>;
  modelName: string;
  algorithm: string;
  modelAccuracy: number;
  sources: {
    fromReportCount: number;
    fromAnswersCount: number;
    fromBaselineCount: number;
  };
  keyFactors: Array<{
    feature: string;
    label: string;
    rawValue: string;
    scaledValue: number;
    importance: number;
    direction: 'positive' | 'negative' | 'neutral';
  }>;
  timestamp: string;
  safetyNote: string;
}
