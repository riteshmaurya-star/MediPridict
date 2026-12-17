import {
  CancerCategory,
  DashboardStats,
  DatasetRecord,
  ParsedMedicalReport,
  PredictionHistoryItem,
  PredictionResult,
  QLearningResult,
  ScreeningAssessmentResult,
  ScreeningCancerSlug,
  ScreeningQuestionnaireAnswers,
  StarterDatasetItem,
  TrainedModelRecord,
  UnsupervisedResult,
} from '../types/platform';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ status: string; engine: string; cancerCategories: number }>('/api/health'),

  getCancerTypes: () => request<{ categories: CancerCategory[] }>('/api/cancer-types'),

  getStarterCatalog: () => request<{ catalog: StarterDatasetItem[] }>('/api/datasets/starter-catalog'),

  importStarterDataset: (key: StarterDatasetItem['key']) =>
    request<{ message: string; datasetId: number; alreadyImported?: boolean }>('/api/datasets/import-starter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    }),

  getDatasets: (cancerTypeId?: number) =>
    request<{ datasets: DatasetRecord[] }>(
      cancerTypeId ? `/api/datasets?cancerTypeId=${cancerTypeId}` : '/api/datasets'
    ),

  uploadDataset: async (formData: FormData) => {
    const res = await fetch('/api/datasets/upload', { method: 'POST', body: formData });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Dataset upload failed.');
    return data as { message: string; datasetId: number };
  },

  previewDataset: (id: number, page = 1, pageSize = 20) =>
    request<{
      datasetId: number;
      name: string;
      headers: string[];
      rows: Record<string, string>[];
      page: number;
      pageSize: number;
      totalRows: number;
      totalPages: number;
    }>(`/api/datasets/${id}/preview?page=${page}&pageSize=${pageSize}`),

  cleanDataset: (id: number, dropDuplicates: boolean, missingStrategy: string) =>
    request<{ message: string; removedDuplicates: number; imputedCells: number; droppedRows: number }>(
      `/api/datasets/${id}/clean`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dropDuplicates, missingStrategy }),
      }
    ),

  deleteDataset: (id: number) =>
    request<{ message: string }>(`/api/datasets/${id}`, { method: 'DELETE' }),

  trainModel: (payload: {
    datasetId: number;
    algorithm: string;
    targetColumn: string;
    featureColumns: string[];
    testSize: number;
    randomSeed: number;
    missingStrategy: string;
    scaleFeatures: boolean;
    modelName?: string;
  }) =>
    request<{
      message: string;
      modelId: number;
      name: string;
      algorithm: string;
      metrics: {
        accuracy: number;
        precision: number;
        recall: number;
        f1Score: number;
        rocAuc: number | null;
        confusionMatrix: number[][];
        classLabels: string[];
        classificationReport: Array<{ label: string; precision: number; recall: number; f1Score: number; support: number }>;
        trainingTimeMs: number;
        trainSamples: number;
        testSamples: number;
        falsePositives: number;
        falseNegatives: number;
      };
    }>('/api/models/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getModels: (cancerTypeId?: number) =>
    request<{ models: TrainedModelRecord[] }>(
      cancerTypeId ? `/api/models?cancerTypeId=${cancerTypeId}` : '/api/models'
    ),

  compareFair: (payload: {
    datasetId: number;
    targetColumn: string;
    featureColumns: string[];
    testSize: number;
    randomSeed: number;
    missingStrategy: string;
    scaleFeatures: boolean;
  }) =>
    request<{
      datasetName: string;
      targetColumn: string;
      testSize: number;
      randomSeed: number;
      results: Array<{
        algorithm: string;
        label: string;
        accuracy: number;
        precision: number;
        recall: number;
        f1Score: number;
        rocAuc: number | null;
        trainingTimeMs: number;
        trainSamples: number;
        testSamples: number;
      }>;
    }>('/api/models/compare-fair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSampleInput: (modelId: number) =>
    request<{ samplesByClass: Record<string, Record<string, string>> }>(`/api/models/${modelId}/sample-input`),

  predict: (payload: { cancerTypeId: number; modelId: number; features: Record<string, string | number> }) =>
    request<PredictionResult>('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getPredictionHistory: () => request<{ history: PredictionHistoryItem[] }>('/api/predictions/history'),

  runUnsupervised: (payload: {
    datasetId: number;
    algorithm: string;
    featureColumns: string[];
    labelColumn?: string;
    nClusters?: number;
    eps?: number;
    minSamples?: number;
    scaleFeatures?: boolean;
  }) =>
    request<{ result: UnsupervisedResult }>('/api/unsupervised/cluster', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  runReinforcement: (payload: {
    episodes: number;
    learningRate: number;
    discountFactor: number;
    epsilonStart: number;
    epsilonDecay: number;
  }) =>
    request<{ result: QLearningResult }>('/api/reinforcement/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getDashboardStats: () => request<DashboardStats>('/api/dashboard/statistics'),

  getExplainability: (modelId: number) =>
    request<{
      modelId: number;
      modelName: string;
      algorithm: string;
      cancerCategory: string;
      accuracy: number;
      featureImportances: Array<{ feature: string; modelImportance: number; permutationImportance: number }>;
      disclaimer: string;
    }>(`/api/explainability?modelId=${modelId}`),

  getSettings: () => request<{ settings: Record<string, string> }>('/api/settings'),

  saveSettings: (settings: Record<string, string>) =>
    request<{ message: string }>('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings }),
    }),

  parseMedicalReport: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/screening/parse-report', { method: 'POST', body: formData });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not parse medical report.');
    return data as { report: ParsedMedicalReport };
  },

  assessScreening: (payload: {
    cancerSlug: ScreeningCancerSlug;
    answers: ScreeningQuestionnaireAnswers;
    reportFeatures?: Record<string, string | number>;
  }) =>
    request<ScreeningAssessmentResult>('/api/screening/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSampleReportUrl: (cancerSlug: ScreeningCancerSlug, profile: 'high' | 'low') =>
    `/api/screening/sample-report?cancerSlug=${encodeURIComponent(cancerSlug)}&profile=${profile}`,
};
