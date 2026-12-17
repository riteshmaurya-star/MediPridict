import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { api } from '../services/api';
import { DatasetRecord, PageId, UnsupervisedResult } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface UnsupervisedLearningPageProps {
  datasets: DatasetRecord[];
  onNavigate: (page: PageId) => void;
}

const CLUSTER_COLORS = ['#2563EB', '#06B6D4', '#16A34A', '#F59E0B', '#EC4899', '#8B5CF6', '#64748B'];

export const UnsupervisedLearningPage: React.FC<UnsupervisedLearningPageProps> = ({
  datasets,
  onNavigate,
}) => {
  const [datasetId, setDatasetId] = useState<number>(datasets[0]?.id || 0);
  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === datasetId) || datasets[0] || null,
    [datasets, datasetId]
  );

  const [algorithm, setAlgorithm] = useState<'kmeans' | 'dbscan' | 'hierarchical' | 'pca'>('kmeans');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [labelColumn, setLabelColumn] = useState<string>('');
  const [nClusters, setNClusters] = useState(2);
  const [eps, setEps] = useState(2.5);
  const [minSamples, setMinSamples] = useState(5);
  const [scaleFeatures, setScaleFeatures] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UnsupervisedResult | null>(null);

  useEffect(() => {
    if (!activeDataset) return;
    const numericCols = activeDataset.stats.columns.filter((c) => c.dtype === 'numeric').map((c) => c.name);
    const defaultFeats = numericCols.length >= 2 ? numericCols.slice(0, 10) : activeDataset.columns.slice(0, -1);
    setSelectedFeatures(defaultFeats);
    const guessLabel =
      activeDataset.columns.find((c) => ['diagnosis', 'LUNG_CANCER', 'Biopsy', 'class'].includes(c)) || '';
    setLabelColumn(guessLabel);
  }, [activeDataset?.id]);

  if (datasets.length === 0) {
    return (
      <EmptyState
        title="No datasets loaded for clustering"
        description="Import a dataset in Dataset Management to explore PCA projections and unsupervised clustering."
        actionLabel="Go to Dataset Management"
        onAction={() => onNavigate('datasets')}
      />
    );
  }

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runUnsupervised({
        datasetId: activeDataset.id,
        algorithm,
        featureColumns: selectedFeatures,
        labelColumn: labelColumn || undefined,
        nClusters,
        eps,
        minSamples,
        scaleFeatures,
      });
      setResult(res.result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const clusterGroups = useMemo(() => {
    if (!result) return [];
    const map = new Map<number, Array<{ pc1: number; pc2: number; label?: string }>>();
    for (const pt of result.pcaPoints) {
      const list = map.get(pt.cluster) || [];
      list.push(pt);
      map.set(pt.cluster, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [result]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-cyan-50/70 dark:bg-cyan-950/20 px-4 py-3 text-xs text-cyan-950 dark:text-cyan-200">
        Unsupervised algorithms (K-Means, DBSCAN, Hierarchical Clustering, PCA) discover statistical structure in unlabeled feature spaces and do not independently diagnose cancer.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleRun}
          className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Clustering &amp; PCA Setup
          </h2>

          <div>
            <label htmlFor="unsup-ds" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Dataset
            </label>
            <select
              id="unsup-ds"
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
            <label htmlFor="unsup-algo" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Algorithm
            </label>
            <select
              id="unsup-algo"
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as typeof algorithm)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
            >
              <option value="kmeans">K-Means + PCA</option>
              <option value="dbscan">DBSCAN + PCA</option>
              <option value="hierarchical">Hierarchical Clustering + PCA</option>
              <option value="pca">PCA Dimensionality Reduction</option>
            </select>
          </div>

          {algorithm === 'dbscan' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="unsup-eps" className="block text-xs font-medium mb-1">Epsilon (eps)</label>
                <input
                  id="unsup-eps"
                  type="number"
                  step="0.1"
                  value={eps}
                  onChange={(e) => setEps(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-1.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="unsup-min" className="block text-xs font-medium mb-1">Min Samples</label>
                <input
                  id="unsup-min"
                  type="number"
                  min={2}
                  value={minSamples}
                  onChange={(e) => setMinSamples(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-1.5 text-sm font-mono"
                />
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="unsup-k" className="block text-xs font-medium mb-1">
                Number of Clusters (k)
              </label>
              <input
                id="unsup-k"
                type="number"
                min={2}
                max={7}
                value={nClusters}
                onChange={(e) => setNClusters(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm font-mono"
              />
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Features ({selectedFeatures.length} selected)
            </span>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-2.5 grid grid-cols-1 gap-1 text-xs">
              {activeDataset?.columns.map((c) => (
                <label key={c} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedFeatures.includes(c)}
                    onChange={() =>
                      setSelectedFeatures((prev) =>
                        prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
                      )
                    }
                  />
                  <span className="font-mono truncate">{c}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={scaleFeatures}
              onChange={(e) => setScaleFeatures(e.target.checked)}
            />
            Standardize Features before Clustering &amp; PCA
          </label>

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={running || selectedFeatures.length < 2}
            className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {running ? 'Running Analysis...' : 'Run Clustering & PCA'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          {!result ? (
            <EmptyState
              title="Run Unsupervised Pattern Discovery"
              description="Select at least two features and execute K-Means, DBSCAN, Hierarchical Clustering, or PCA to visualize 2D projections and cluster validity scores."
            />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Clusters Found</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold">{result.nClusters}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Silhouette Score</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#06B6D4]">
                    {result.silhouetteScore !== null ? result.silhouetteScore.toFixed(4) : 'N/A'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Davies-Bouldin</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold">
                    {result.daviesBouldinScore !== null ? result.daviesBouldinScore.toFixed(4) : 'N/A'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">PCA Variance (2D)</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#16A34A]">
                    {((result.explainedVarianceRatio[0] + result.explainedVarianceRatio[1]) * 100).toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                <h3 className="font-display text-base font-semibold mb-1">
                  2D PCA Cluster Projection
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  PC1 ({(result.explainedVarianceRatio[0] * 100).toFixed(1)}% variance) vs PC2 ({(result.explainedVarianceRatio[1] * 100).toFixed(1)}% variance) · {result.nSamples} samples
                </p>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 16, bottom: 16, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis type="number" dataKey="pc1" name="PC1" tick={{ fontSize: 11 }} />
                      <YAxis type="number" dataKey="pc2" name="PC2" tick={{ fontSize: 11 }} />
                      <ZAxis range={[36, 36]} />
                      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                      {clusterGroups.map(([cid, pts], idx) => (
                        <Scatter
                          key={cid}
                          name={cid === -1 ? 'Noise' : `Cluster ${cid + 1}`}
                          data={pts}
                          fill={cid === -1 ? '#64748B' : CLUSTER_COLORS[idx % CLUSTER_COLORS.length]}
                        />
                      ))}
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                <h3 className="font-display text-base font-semibold mb-3">Cluster Distribution</h3>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={result.clusterDistribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="cluster" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Samples" radius={[4, 4, 0, 0]}>
                        {result.clusterDistribution.map((_, idx) => (
                          <Cell key={idx} fill={CLUSTER_COLORS[idx % CLUSTER_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
