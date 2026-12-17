import React, { useEffect, useState } from 'react';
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
import { PageId, TrainedModelRecord } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface ExplainableAiPageProps {
  models: TrainedModelRecord[];
  onNavigate: (page: PageId) => void;
}

export const ExplainableAiPage: React.FC<ExplainableAiPageProps> = ({ models, onNavigate }) => {
  const [selectedModelId, setSelectedModelId] = useState<number>(models[0]?.id || 0);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getExplainability>> | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (models.length > 0 && !models.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(models[0].id);
    }
  }, [models, selectedModelId]);

  useEffect(() => {
    if (!selectedModelId) return;
    setLoading(true);
    api
      .getExplainability(selectedModelId)
      .then(setData)
      .finally(() => setLoading(false));
  }, [selectedModelId]);

  if (models.length === 0) {
    return (
      <EmptyState
        title="No trained models available for explainability"
        description="Train a supervised model first to inspect permutation importance and feature weight contributions."
        actionLabel="Go to Supervised Learning"
        onAction={() => onNavigate('supervised')}
      />
    );
  }

  const topFeatures = (data?.featureImportances || []).slice(0, 12).map((f) => ({
    feature: f.feature,
    'Permutation Importance': Number((f.permutationImportance * 100).toFixed(2)),
    'Intrinsic Model Weight': Number((f.modelImportance * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-cyan-50/70 dark:bg-cyan-950/20 px-4 py-3 text-xs text-cyan-950 dark:text-cyan-200">
        Interpretability Guardrail: Feature importance and permutation importance reflect statistical reliance within the trained dataset and do not prove biological or medical causation. SHAP remains an optional future extension.
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Select Trained Model
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect top contributing features via held-out permutation accuracy drop and model weights.
          </p>
        </div>
        <select
          aria-label="Select model for explainability"
          value={selectedModelId}
          onChange={(e) => setSelectedModelId(Number(e.target.value))}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm min-w-[260px]"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — {m.cancer_type_name} ({(m.accuracy * 100).toFixed(1)}%)
            </option>
          ))}
        </select>
      </div>

      {loading || !data ? (
        <p className="text-sm text-slate-500">Computing feature attribution summary...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
            <h3 className="font-display text-base font-semibold mb-4">
              Top Feature &amp; Permutation Importance (%)
            </h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topFeatures} layout="vertical" margin={{ left: 30, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="feature" width={135} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Permutation Importance" fill="#2563EB" />
                  <Bar dataKey="Intrinsic Model Weight" fill="#06B6D4" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
            <h3 className="font-display text-base font-semibold mb-3">
              Ranked Feature Influence Table
            </h3>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-2 text-left">Feature</th>
                    <th className="py-2 px-2 text-right">Permutation Δ Acc</th>
                    <th className="py-2 px-2 text-right">Model Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.featureImportances.map((item) => (
                    <tr key={item.feature}>
                      <td className="py-2 px-2 font-mono text-slate-900 dark:text-white">{item.feature}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {(item.permutationImportance * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {(item.modelImportance * 100).toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
