import React, { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { CancerCategory, PageId } from '../types/platform';

interface CancerCategoriesPageProps {
  categories: CancerCategory[];
  onNavigate: (page: PageId) => void;
  onSelectCancerForAction: (cancerId: number, targetPage: PageId) => void;
}

export const CancerCategoriesPage: React.FC<CancerCategoriesPageProps> = ({
  categories,
  onSelectCancerForAction,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'dataset' | 'none'>('all');

  const filtered = useMemo(() => {
    return categories.filter((c) => {
      const matchesText =
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.dataset_source.toLowerCase().includes(search.toLowerCase());
      if (!matchesText) return false;
      if (statusFilter === 'ready') return c.prediction_available;
      if (statusFilter === 'dataset') return c.dataset_available && !c.prediction_available;
      if (statusFilter === 'none') return !c.dataset_available;
      return true;
    });
  }, [categories, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="category-search" className="sr-only">Search cancer categories</label>
          <input
            id="category-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search 20 cancer categories or repositories..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] text-sm text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1220]">
          {[
            { id: 'all', label: `All (${categories.length})` },
            { id: 'ready', label: 'Prediction Active' },
            { id: 'dataset', label: 'Dataset Ready' },
            { id: 'none', label: 'Awaiting Dataset' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-[#111C2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((cat) => (
          <article
            key={cat.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    {cat.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {cat.dataset_source}
                    {cat.image_modality ? ` · ${cat.image_modality}` : ''}
                  </p>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap ${
                    cat.prediction_available
                      ? 'text-[#16A34A]'
                      : cat.dataset_available
                        ? 'text-[#06B6D4]'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {cat.prediction_available ? '● Prediction Ready' : cat.dataset_available ? '◐ Dataset Loaded' : '○ No Dataset'}
                </span>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {cat.overview}
              </p>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Dataset</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {cat.dataset_available ? `${cat.dataset_count} Imported` : 'Not Imported'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Training Status</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{cat.training_status}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Evaluation</span>
                  <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                    {cat.best_accuracy !== null ? `${(cat.best_accuracy * 100).toFixed(1)}% Acc` : cat.evaluation_status}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Prediction</span>
                  <span className={`font-medium ${cat.prediction_available ? 'text-[#16A34A]' : 'text-amber-600 dark:text-amber-400'}`}>
                    {cat.prediction_available ? 'Enabled' : 'Unavailable'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dataset info: {cat.dataset_info}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Algorithms: {cat.available_algorithms.join(' · ')}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <a
                href={cat.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-[#06B6D4]"
              >
                Source Repository
                <ExternalLink className="w-3 h-3" />
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectCancerForAction(cat.id, 'datasets')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Upload Dataset
                </button>
                {cat.dataset_available && (
                  <button
                    type="button"
                    onClick={() => onSelectCancerForAction(cat.id, 'supervised')}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-xs font-medium text-white hover:bg-blue-700 transition-colors"
                  >
                    Train Model
                  </button>
                )}
                {cat.prediction_available && (
                  <button
                    type="button"
                    onClick={() => onSelectCancerForAction(cat.id, 'prediction')}
                    className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-xs font-medium text-white hover:bg-emerald-700 transition-colors"
                  >
                    Predict
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
