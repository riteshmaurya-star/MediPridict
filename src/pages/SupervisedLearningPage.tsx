import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { CancerCategory, DatasetRecord, PageId } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface SupervisedLearningPageProps {
  categories: CancerCategory[];
  datasets: DatasetRecord[];
  preselectedCancerId?: number | null;
  defaultTestSize: number;
  defaultRandomSeed: number;
  onRefreshAll: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

const ALGORITHMS = [
  { id: 'logistic_regression', label: 'Logistic Regression' },
  { id: 'random_forest', label: 'Random Forest' },
  { id: 'decision_tree', label: 'Decision Tree' },
  { id: 'svm', label: 'Support Vector Machine (SVM)' },
  { id: 'knn', label: 'K-Nearest Neighbors (KNN)' },
];

export const SupervisedLearningPage: React.FC<SupervisedLearningPageProps> = ({
  categories,
  datasets,
  preselectedCancerId,
  defaultTestSize,
  defaultRandomSeed,
  onRefreshAll,
  onNavigate,
}) => {
  const [cancerId, setCancerId] = useState<number>(preselectedCancerId || datasets[0]?.cancer_type_id || categories[0]?.id || 1);
  const matchingDatasets = useMemo(
    () => datasets.filter((d) => d.cancer_type_id === cancerId),
    [datasets, cancerId]
  );
  const [datasetId, setDatasetId] = useState<number>(matchingDatasets[0]?.id || 0);
  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === datasetId) || matchingDatasets[0] || null,
    [datasets, datasetId, matchingDatasets]
  );

  const [targetColumn, setTargetColumn] = useState('');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [algorithm, setAlgorithm] = useState('random_forest');
  const [missingStrategy, setMissingStrategy] = useState('median');
  const [scaleFeatures, setScaleFeatures] = useState(true);
  const [testSize, setTestSize] = useState(defaultTestSize);
  const [randomSeed, setRandomSeed] = useState(defaultRandomSeed);
  const [modelName, setModelName] = useState('');
  const [training, setTraining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.trainModel>> | null>(null);

  useEffect(() => {
    if (preselectedCancerId) setCancerId(preselectedCancerId);
  }, [preselectedCancerId]);

  useEffect(() => {
    if (matchingDatasets.length > 0 && !matchingDatasets.some((d) => d.id === datasetId)) {
      setDatasetId(matchingDatasets[0].id);
    }
  }, [matchingDatasets, datasetId]);

  useEffect(() => {
    if (!activeDataset) return;
    const cols = activeDataset.columns;
    const guessTarget =
      cols.find((c) => ['diagnosis', 'LUNG_CANCER', 'Biopsy', 'class', 'target'].includes(c)) ||
      cols[cols.length - 1];
    setTargetColumn(guessTarget);
    setSelectedFeatures(cols.filter((c) => c !== guessTarget));
  }, [activeDataset?.id]);

  const handleTargetChange = (newTarget: string) => {
    setTargetColumn(newTarget);
    if (activeDataset) {
      setSelectedFeatures(activeDataset.columns.filter((c) => c !== newTarget));
    }
  };

  const toggleFeature = (col: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(col) ? prev.filter((f) => f !== col) : [...prev, col]
    );
  };

  const handleTrain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset) return;
    setTraining(true);
    setError(null);
    try {
      const res = await api.trainModel({
        datasetId: activeDataset.id,
        algorithm,
        targetColumn,
        featureColumns: selectedFeatures,
        testSize,
        randomSeed,
        missingStrategy,
        scaleFeatures,
        modelName: modelName.trim() || undefined,
      });
      setResult(res);
      await onRefreshAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTraining(false);
    }
  };

  if (datasets.length === 0) {
    return (
      <EmptyState
        title="Import a dataset before training supervised models"
        description="Load the Breast Cancer Wisconsin Diagnostic dataset or upload your own CSV/XLSX dataset in Dataset Management."
        actionLabel="Go to Dataset Management"
        onAction={() => onNavigate('datasets')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Training Configuration Form */}
        <form
          onSubmit={handleTrain}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Supervised Training Pipeline
          </h2>

          <div>
            <label htmlFor="sup-cancer" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              1. Cancer Category
            </label>
            <select
              id="sup-cancer"
              value={cancerId}
              onChange={(e) => setCancerId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.dataset_count} datasets)
                </option>
              ))}
            </select>
          </div>

          {matchingDatasets.length === 0 ? (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
              No dataset imported for this cancer category.{' '}
              <button
                type="button"
                onClick={() => onNavigate('datasets')}
                className="font-semibold underline"
              >
                Import or upload a dataset
              </button>
              .
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="sup-dataset" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  2. Select Dataset
                </label>
                <select
                  id="sup-dataset"
                  value={activeDataset?.id || ''}
                  onChange={(e) => setDatasetId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
                >
                  {matchingDatasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.row_count}×{d.column_count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sup-target" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    3. Target Column
                  </label>
                  <select
                    id="sup-target"
                    value={targetColumn}
                    onChange={(e) => handleTargetChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
                  >
                    {activeDataset?.columns.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sup-algo" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    4. ML Algorithm
                  </label>
                  <select
                    id="sup-algo"
                    value={algorithm}
                    onChange={(e) => setAlgorithm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
                  >
                    {ALGORITHMS.map((a) => (
                      <option key={a.id} value={a.id}>{a.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    5. Input Features ({selectedFeatures.length} selected)
                  </span>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        activeDataset &&
                        setSelectedFeatures(activeDataset.columns.filter((c) => c !== targetColumn))
                      }
                      className="text-[#2563EB] dark:text-[#06B6D4] hover:underline"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedFeatures([])}
                      className="text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-2.5 grid grid-cols-2 gap-1.5 text-xs">
                  {activeDataset?.columns
                    .filter((c) => c !== targetColumn)
                    .map((col) => (
                      <label key={col} className="flex items-center gap-1.5 truncate cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedFeatures.includes(col)}
                          onChange={() => toggleFeature(col)}
                          className="rounded border-slate-400 text-[#2563EB]"
                        />
                        <span className="font-mono truncate">{col}</span>
                      </label>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sup-missing" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Missing Values
                  </label>
                  <select
                    id="sup-missing"
                    value={missingStrategy}
                    onChange={(e) => setMissingStrategy(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-xs"
                  >
                    <option value="median">Median / Mode Impute</option>
                    <option value="mean">Mean / Mode Impute</option>
                    <option value="drop">Drop Incomplete Rows</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="sup-split" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Test Split Ratio
                  </label>
                  <select
                    id="sup-split"
                    value={testSize}
                    onChange={(e) => setTestSize(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-xs"
                  >
                    <option value={0.15}>85% Train / 15% Test</option>
                    <option value={0.2}>80% Train / 20% Test</option>
                    <option value={0.25}>75% Train / 25% Test</option>
                    <option value={0.3}>70% Train / 30% Test</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label htmlFor="sup-seed" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Random Seed
                  </label>
                  <input
                    id="sup-seed"
                    type="number"
                    value={randomSeed}
                    onChange={(e) => setRandomSeed(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scaleFeatures}
                    onChange={(e) => setScaleFeatures(e.target.checked)}
                    className="rounded border-slate-400 text-[#2563EB]"
                  />
                  Standardize (fit train only)
                </label>
              </div>

              <div>
                <label htmlFor="sup-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Custom Model Name (optional)
                </label>
                <input
                  id="sup-name"
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={training || selectedFeatures.length === 0}
                className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                {training ? 'Training & Evaluating Model...' : 'Train & Save Model'}
              </button>
            </>
          )}
        </form>

        {/* Evaluation Output Panel */}
        <div className="lg:col-span-7 space-y-6">
          {!result ? (
            <EmptyState
              title="Ready to train a supervised classifier"
              description="Configure your dataset, target column, features, and preprocessing options on the left. Preprocessing fits strictly on the stratified training split to prevent data leakage."
            />
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    {result.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Train samples: {result.metrics.trainSamples} · Test samples: {result.metrics.testSamples} · Training time: {result.metrics.trainingTimeMs.toFixed(1)} ms
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('prediction')}
                  className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Test in AI Prediction
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Accuracy', val: `${(result.metrics.accuracy * 100).toFixed(2)}%` },
                  { label: 'Precision', val: `${(result.metrics.precision * 100).toFixed(2)}%` },
                  { label: 'Recall', val: `${(result.metrics.recall * 100).toFixed(2)}%` },
                  { label: 'F1-Score', val: `${(result.metrics.f1Score * 100).toFixed(2)}%` },
                  {
                    label: 'ROC-AUC',
                    val: result.metrics.rocAuc !== null ? result.metrics.rocAuc.toFixed(4) : 'N/A (Multi)',
                  },
                ].map((m) => (
                  <div key={m.label} className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800">
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">{m.label}</span>
                    <span className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white block">
                      {m.val}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] mb-2">
                    Confusion Matrix
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr>
                          <th className="p-2 text-left border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            Actual \ Pred
                          </th>
                          {result.metrics.classLabels.map((lbl) => (
                            <th key={lbl} className="p-2 text-right font-mono border-b border-slate-200 dark:border-slate-800">
                              {lbl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.metrics.confusionMatrix.map((row, r) => (
                          <tr key={r}>
                            <td className="p-2 font-mono font-medium border-b border-slate-200 dark:border-slate-800">
                              {result.metrics.classLabels[r]}
                            </td>
                            {row.map((val, c) => (
                              <td
                                key={c}
                                className={`p-2 text-right font-mono tabular-nums border-b border-slate-200 dark:border-slate-800 ${
                                  r === c ? 'font-bold text-[#16A34A] bg-emerald-500/10' : ''
                                }`}
                              >
                                {val}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    False Positives: <span className="font-mono tabular-nums">{result.metrics.falsePositives}</span> · False Negatives:{' '}
                    <span className="font-mono tabular-nums">{result.metrics.falseNegatives}</span>
                  </p>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] mb-2">
                    Classification Report
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 px-2 text-left">Class</th>
                          <th className="py-2 px-2 text-right">Prec</th>
                          <th className="py-2 px-2 text-right">Rec</th>
                          <th className="py-2 px-2 text-right">F1</th>
                          <th className="py-2 px-2 text-right">Support</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.metrics.classificationReport.map((row) => (
                          <tr key={row.label} className="border-b border-slate-200 dark:border-slate-800">
                            <td className="py-2 px-2 font-mono">{row.label}</td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">{row.precision.toFixed(3)}</td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">{row.recall.toFixed(3)}</td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">{row.f1Score.toFixed(3)}</td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">{row.support}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
