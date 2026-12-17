import React from 'react';
import { ArrowRight, Brain, Database, FileSpreadsheet, GitCompare, ShieldCheck, Sparkles } from 'lucide-react';
import { CancerCategory, PageId } from '../types/platform';

interface HomePageProps {
  categories: CancerCategory[];
  datasetCount: number;
  modelCount: number;
  predictionCount: number;
  onNavigate: (page: PageId) => void;
  onQuickStartBreastCancer: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  categories,
  datasetCount,
  modelCount,
  predictionCount,
  onNavigate,
  onQuickStartBreastCancer,
}) => {
  const readyCount = categories.filter((c) => c.prediction_available).length;

  return (
    <div className="space-y-8">
      {/* Hero section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-4">
            <p className="text-xs font-medium text-[#06B6D4]">
              B.Tech CSE Artificial Intelligence &amp; Machine Learning Research Prototype
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
              style={{ textWrap: 'balance' }}
            >
              Multi-Cancer AI Detection &amp; Research Platform
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Explore de-identified oncology datasets across 20 cancer categories, preprocess tabular features without data leakage, train classical Scikit-learn models on CPU, compare performance fairly, and inspect feature importance or educational Q-learning dynamics.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onQuickStartBreastCancer}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                Start Breast Cancer Workflow
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Open Analytics Dashboard
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Live Workspace Snapshot
            </h3>
            <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Cancer Categories</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{categories.length}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Imported Datasets</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{datasetCount}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Trained ML Models</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{modelCount}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Active Prediction Modules</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#16A34A]">{readyCount}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Experimental Predictions</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{predictionCount}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 id="modules-heading" className="font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Research Modules
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            On-demand dataset loading · Local SQLite persistence
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: 'Dataset Management & Cleaning',
              desc: 'Import starter datasets (Breast, Lung, Cervical, Primary Tumor) or upload custom CSV/Excel files with missing-value and duplicate cleaning.',
              page: 'datasets' as PageId,
              icon: Database,
              action: 'Manage Datasets',
            },
            {
              title: 'Dataset Explorer',
              desc: 'Inspect paginated rows, column data types, descriptive statistics, and feature distribution histograms.',
              page: 'explorer' as PageId,
              icon: FileSpreadsheet,
              action: 'Explore Data',
            },
            {
              title: 'Supervised ML Training',
              desc: 'Train Logistic Regression, Random Forest, Decision Tree, SVM, and KNN with stratified splitting and zero data leakage.',
              page: 'supervised' as PageId,
              icon: Brain,
              action: 'Train Models',
            },
            {
              title: 'Fair Model Comparison',
              desc: 'Benchmark all five supervised algorithms on the exact same test split to compare accuracy, F1, ROC-AUC, and runtime.',
              page: 'comparison' as PageId,
              icon: GitCompare,
              action: 'Compare Models',
            },
            {
              title: 'Unsupervised & PCA Lab',
              desc: 'Discover cluster structures with K-Means, DBSCAN, Hierarchical clustering, 2D PCA projections, Silhouette, and Davies-Bouldin scores.',
              page: 'unsupervised' as PageId,
              icon: Sparkles,
              action: 'Explore Clusters',
            },
            {
              title: 'Explainable AI & Safety',
              desc: 'Inspect permutation importance and feature weights alongside strict clinical non-diagnostic guardrails.',
              page: 'explainability' as PageId,
              icon: ShieldCheck,
              action: 'Inspect Explanations',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5 text-[#2563EB] dark:text-[#06B6D4]">
                    <Icon className="w-5 h-5" />
                    <h4 className="font-semibold text-slate-900 dark:text-[#F8FAFC] text-base">
                      {card.title}
                    </h4>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(card.page)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] dark:text-[#06B6D4] hover:underline self-start"
                >
                  {card.action}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recommended End-to-End Academic Workflow */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
          Recommended Research Workflow
        </h3>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          {[
            {
              step: '01. Import Dataset',
              body: 'Load the Breast Cancer Wisconsin Diagnostic dataset (or upload a CSV/XLSX) in Dataset Management.',
            },
            {
              step: '02. Inspect & Clean',
              body: 'Check missing values, duplicates, and descriptive distributions in Dataset Explorer.',
            },
            {
              step: '03. Train & Evaluate',
              body: 'Select target and features in Supervised Learning to train models and record real metrics.',
            },
            {
              step: '04. Predict & Explain',
              body: 'Generate experimental predictions only for trained categories and inspect feature contributions.',
            },
          ].map((item) => (
            <div key={item.step} className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{item.step}</p>
              <p className="mt-1.5 text-slate-600 dark:text-slate-400 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
