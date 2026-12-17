import React, { useMemo, useState } from 'react';
import { PredictionHistoryItem, PageId } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface PredictionHistoryPageProps {
  history: PredictionHistoryItem[];
  onNavigate: (page: PageId) => void;
}

export const PredictionHistoryPage: React.FC<PredictionHistoryPageProps> = ({ history, onNavigate }) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    if (!search.trim()) return history;
    const q = search.toLowerCase();
    return history.filter(
      (h) =>
        h.cancer_type_name.toLowerCase().includes(q) ||
        h.model_name.toLowerCase().includes(q) ||
        h.predicted_class.toLowerCase().includes(q)
    );
  }, [history, search]);

  if (history.length === 0) {
    return (
      <EmptyState
        title="No experimental predictions recorded yet"
        description="Run an experimental prediction on a trained cancer model to store de-identified prediction metadata in SQLite."
        actionLabel="Go to AI Prediction"
        onAction={() => onNavigate('prediction')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            De-Identified Prediction Metadata Log ({history.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Stored locally in SQLite without patient names or personal identifiers.
          </p>
        </div>
        <input
          type="text"
          aria-label="Search prediction history"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by cancer type, model, or class..."
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm sm:w-72"
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-3 text-left">ID</th>
              <th className="py-2.5 px-3 text-left">Cancer Category</th>
              <th className="py-2.5 px-3 text-left">Model &amp; Algorithm</th>
              <th className="py-2.5 px-3 text-left">Predicted Class</th>
              <th className="py-2.5 px-3 text-left">Class Probabilities</th>
              <th className="py-2.5 px-3 text-right">Model Acc</th>
              <th className="py-2.5 px-3 text-right">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-3 font-mono tabular-nums text-slate-500">#{item.id}</td>
                <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">{item.cancer_type_name}</td>
                <td className="py-3 px-3">
                  <span className="block text-slate-800 dark:text-slate-200">{item.model_name}</span>
                  <span className="font-mono text-slate-500">{item.algorithm}</span>
                </td>
                <td className="py-3 px-3 font-mono font-bold text-[#06B6D4]">{item.predicted_class}</td>
                <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {item.probabilities.map((p) => `${p.label}: ${p.probability.toFixed(1)}%`).join(' · ')}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {(item.evaluation_accuracy * 100).toFixed(2)}%
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                  {item.created_at}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
