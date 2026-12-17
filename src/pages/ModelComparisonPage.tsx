import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { DatasetRecord, PageId, TrainedModelRecord } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface ModelComparisonPageProps {
  datasets: DatasetRecord[];
  models: TrainedModelRecord[];
  onNavigate: (page: PageId) => void;
}

type RankMetric = 'accuracy' | 'f1Score' | 'precision' | 'recall' | 'rocAuc';

export const ModelComparisonPage: React.FC<ModelComparisonPageProps> = ({
  datasets,
  models,
  onNavigate,
}) => {
  const [datasetId, setDatasetId] = useState<number>(datasets[0]?.id || 0);
  const [targetColumn, setTargetColumn] = useState('');
  const [rankMetric, setRankMetric] = useState<RankMetric>('f1Score');
  const [runningBenchmark, setRunningBenchmark] = useState(false);
  const [benchmarkResults, setBenchmarkResults] = useState<
    Awaited<ReturnType<typeof api.compareFair>>['results'] | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === datasetId) || datasets[0] || null,
    [datasets, datasetId]
  );

  useEffect(() => {
    if (!activeDataset) return;
    const guess =
      activeDataset.columns.find((c) => ['diagnosis', 'LUNG_CANCER', 'Biopsy', 'class'].includes(c)) ||
      activeDataset.columns[activeDataset.columns.length - 1];
    setTargetColumn(guess);
  }, [activeDataset?.id]);

  const handleRunFairBenchmark = async () => {
    if (!activeDataset || !targetColumn) return;
    setRunningBenchmark(true);
    setError(null);
    try {
      const features = activeDataset.columns.filter((c) => c !== targetColumn);
      const res = await api.compareFair({
        datasetId: activeDataset.id,
        targetColumn,
        featureColumns: features,
        testSize: 0.2,
        randomSeed: 42,
        missingStrategy: 'median',
        scaleFeatures: true,
      });
      setBenchmarkResults(res.results);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunningBenchmark(false);
    }
  };

  if (datasets.length === 0 && models.length === 0) {
    return (
      <EmptyState
        title="No datasets or models available for comparison"
        description="Import a dataset and train models to compare Logistic Regression, Random Forest, Decision Tree, SVM, and KNN."
        actionLabel="Go to Dataset Management"
        onAction={() => onNavigate('datasets')}
      />
    );
  }

  const sortedBenchmark = useMemo(() => {
    if (!benchmarkResults) return [];
    return [...benchmarkResults].sort((a, b) => {
      const av = a[rankMetric] ?? -1;
      const bv = b[rankMetric] ?? -1;
      return Number(bv) - Number(av);
    });
  }, [benchmarkResults, rankMetric]);

  const bestAlgoId = sortedBenchmark[0]?.algorithm;

  const chartData = sortedBenchmark.map((r) => ({
    name: r.label.replace('Support Vector Machine', 'SVM').replace('K-Nearest Neighbors', 'KNN'),
    Accuracy: Number((r.accuracy * 100).toFixed(2)),
    Precision: Number((r.precision * 100).toFixed(2)),
    Recall: Number((r.recall * 100).toFixed(2)),
    'F1-Score': Number((r.f1Score * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      {/* Fair Same-Split Benchmark Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div>
              <label htmlFor="cmp-ds" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Benchmark Dataset
              </label>
              <select
                id="cmp-ds"
                value={activeDataset?.id || ''}
                onChange={(e) => setDatasetId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cancer_type_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cmp-target" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Column
              </label>
              <select
                id="cmp-target"
                value={targetColumn}
                onChange={(e) => setTargetColumn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
              >
                {activeDataset?.columns.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cmp-metric" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Highlight Best Algorithm By
              </label>
              <select
                id="cmp-metric"
                value={rankMetric}
                onChange={(e) => setRankMetric(e.target.value as RankMetric)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
              >
                <option value="f1Score">F1-Score</option>
                <option value="accuracy">Accuracy</option>
                <option value="precision">Precision</option>
                <option value="recall">Recall</option>
                <option value="rocAuc">ROC-AUC</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={runningBenchmark || !activeDataset}
            onClick={handleRunFairBenchmark}
            className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
          >
            {runningBenchmark ? 'Running 5-Algorithm Benchmark...' : 'Run Fair 5-Model Benchmark'}
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          All five algorithms (Logistic Regression, Random Forest, Decision Tree, SVM, KNN) are evaluated on the exact same stratified 80/20 test split (seed 42).
        </p>
        {error && <p className="text-xs text-rose-500">{error}</p>}
      </div>

      {sortedBenchmark.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
            <h2 className="font-display text-base font-semibold mb-4">Fair Comparison Chart (%)</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Accuracy" fill="#2563EB" />
                  <Bar dataKey="Precision" fill="#06B6D4" />
                  <Bar dataKey="Recall" fill="#16A34A" />
                  <Bar dataKey="F1-Score" fill="#F59E0B" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
            <h2 className="font-display text-base font-semibold mb-4">Fair Evaluation Table</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-2 text-left">Algorithm</th>
                    <th className="py-2 px-2 text-right">Accuracy</th>
                    <th className="py-2 px-2 text-right">Precision</th>
                    <th className="py-2 px-2 text-right">Recall</th>
                    <th className="py-2 px-2 text-right">F1</th>
                    <th className="py-2 px-2 text-right">ROC-AUC</th>
                    <th className="py-2 px-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sortedBenchmark.map((row) => {
                    const isBest = row.algorithm === bestAlgoId;
                    return (
                      <tr key={row.algorithm} className={isBest ? 'bg-emerald-500/10' : ''}>
                        <td className="py-2.5 px-2 font-medium text-slate-900 dark:text-white">
                          {row.label} {isBest ? '★ Best' : ''}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {(row.accuracy * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {(row.precision * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {(row.recall * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {(row.f1Score * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {row.rocAuc !== null ? row.rocAuc.toFixed(4) : '—'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {row.trainingTimeMs.toFixed(1)} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Saved Trained Models Log */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
        <h2 className="font-display text-base font-semibold mb-3">
          Saved Trained Models in SQLite ({models.length})
        </h2>
        {models.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No models saved yet. Train models in Supervised Learning to save them for predictions.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-2 text-left">Model Name</th>
                  <th className="py-2 px-2 text-left">Cancer Type</th>
                  <th className="py-2 px-2 text-left">Algorithm</th>
                  <th className="py-2 px-2 text-right">Accuracy</th>
                  <th className="py-2 px-2 text-right">Precision</th>
                  <th className="py-2 px-2 text-right">Recall</th>
                  <th className="py-2 px-2 text-right">F1-Score</th>
                  <th className="py-2 px-2 text-right">ROC-AUC</th>
                  <th className="py-2 px-2 text-right">Train Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {models.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-2 font-medium text-slate-900 dark:text-white">{m.name}</td>
                    <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">{m.cancer_type_name}</td>
                    <td className="py-2.5 px-2 font-mono">{m.algorithm}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{(m.accuracy * 100).toFixed(2)}%</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{(m.precision_score * 100).toFixed(2)}%</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{(m.recall_score * 100).toFixed(2)}%</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{(m.f1_score * 100).toFixed(2)}%</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {m.roc_auc !== null ? m.roc_auc.toFixed(4) : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{m.training_time_ms.toFixed(1)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
