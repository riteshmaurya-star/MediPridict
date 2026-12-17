import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardStats, PageId } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface DashboardPageProps {
  stats: DashboardStats | null;
  loading: boolean;
  onNavigate: (page: PageId) => void;
}

const CHART_COLORS = ['#2563EB', '#06B6D4', '#16A34A', '#F59E0B', '#64748B'];

export const DashboardPage: React.FC<DashboardPageProps> = ({ stats, loading, onNavigate }) => {
  if (loading && !stats) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5"
          />
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <EmptyState
        title="Dashboard statistics unavailable"
        description="Unable to load live SQLite analytics. Verify the backend server is running."
      />
    );
  }

  const { summary, datasetDistribution, categoryCoverage, modelMetrics } = stats;

  const coverageData = [
    { name: 'Prediction Ready', value: categoryCoverage.predictionReady || 0, color: '#16A34A' },
    { name: 'Dataset Imported Only', value: categoryCoverage.datasetOnly || 0, color: '#06B6D4' },
    { name: 'Awaiting Dataset', value: categoryCoverage.awaitingDataset || 0, color: '#64748B' },
  ].filter((d) => d.value > 0);

  const modelChartData = modelMetrics.slice(0, 8).map((m) => ({
    name: m.name.length > 18 ? `${m.name.slice(0, 18)}…` : m.name,
    Accuracy: Number((m.accuracy * 100).toFixed(2)),
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    'F1-Score': Number((m.f1Score * 100).toFixed(2)),
  }));

  const topModel = modelMetrics[0];

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Cancer Categories', value: summary.totalCancerCategories, sub: 'Tracked oncology scopes' },
          { label: 'Imported Datasets', value: summary.importedDatasets, sub: 'Loaded on demand in SQLite' },
          { label: 'Trained Models', value: summary.trainedModels, sub: 'Saved with pipelines' },
          { label: 'Prediction Modules', value: summary.availablePredictionModules, sub: 'Active trained categories' },
          { label: 'Experimental Predictions', value: summary.experimentalPredictions, sub: 'Logged in SQLite history' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900 dark:text-[#F8FAFC]">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Category Coverage & Dataset Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                Cancer Category Readiness
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real status across all 20 cancer research categories
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-medium text-[#2563EB] dark:text-[#06B6D4] hover:underline"
            >
              View All 20
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={coverageData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {coverageData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                Imported Dataset Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total records per imported cancer dataset
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="text-xs font-medium text-[#2563EB] dark:text-[#06B6D4] hover:underline"
            >
              Import Data
            </button>
          </div>
          {datasetDistribution.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No datasets imported yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Import a starter dataset or upload a CSV/XLSX file to visualize record distribution.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('datasets')}
                className="mt-4 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                Go to Dataset Management
              </button>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datasetDistribution} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="totalRows" name="Rows" radius={[4, 4, 0, 0]}>
                    {datasetDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Model Comparison & Confusion Matrix */}
      {modelMetrics.length === 0 ? (
        <EmptyState
          title="No trained models evaluated yet"
          description="Train a Scikit-learn model in Supervised Learning to view real Accuracy, Precision, Recall, F1-Score, and Confusion Matrix analytics."
          actionLabel="Train First Model"
          onAction={() => onNavigate('supervised')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                  Trained Model Performance (%)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Actual test-split Accuracy, Precision, Recall, and F1-Score
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('comparison')}
                className="text-xs font-medium text-[#2563EB] dark:text-[#06B6D4] hover:underline"
              >
                Full Comparison
              </button>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={modelChartData} margin={{ top: 10, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Accuracy" fill="#2563EB" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Precision" fill="#06B6D4" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Recall" fill="#16A34A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="F1-Score" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Top Model Confusion Matrix
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {topModel.name} · {topModel.cancerType}
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      Actual \ Pred
                    </th>
                    {topModel.classLabels.map((lbl) => (
                      <th
                        key={lbl}
                        className="p-2 text-right font-mono text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800"
                      >
                        {lbl}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {topModel.confusionMatrix.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td className="p-2 font-mono font-medium text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                        {topModel.classLabels[rIdx]}
                      </td>
                      {row.map((val, cIdx) => (
                        <td
                          key={cIdx}
                          className={`p-2 text-right font-mono tabular-nums border-b border-slate-200 dark:border-slate-800 ${
                            rIdx === cIdx
                              ? 'font-bold text-[#16A34A] bg-emerald-500/10'
                              : val > 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500'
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
            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Accuracy</span>
                <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white">
                  {(topModel.accuracy * 100).toFixed(2)}%
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">F1-Score</span>
                <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white">
                  {(topModel.f1Score * 100).toFixed(2)}%
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
