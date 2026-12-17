import React, { useState } from 'react';
import { Download, ExternalLink, Sparkles, Trash2, Upload } from 'lucide-react';
import { api } from '../services/api';
import { CancerCategory, DatasetRecord, PageId, StarterDatasetItem } from '../types/platform';

interface DatasetManagementPageProps {
  categories: CancerCategory[];
  datasets: DatasetRecord[];
  starterCatalog: StarterDatasetItem[];
  preselectedCancerId?: number | null;
  onRefreshAll: () => Promise<void>;
  onNavigate: (page: PageId) => void;
  onSelectDatasetForExplorer: (datasetId: number) => void;
}

const PUBLIC_REPOSITORIES = [
  { name: 'Kaggle Cancer Datasets', url: 'https://www.kaggle.com/datasets?search=cancer' },
  { name: 'UCI Machine Learning Repository', url: 'https://archive.ics.uci.edu/' },
  { name: 'TCGA Genomic Data Commons', url: 'https://portal.gdc.cancer.gov/' },
  { name: 'The Cancer Imaging Archive (TCIA)', url: 'https://www.cancerimagingarchive.net/' },
  { name: 'cBioPortal Cancer Genomics', url: 'https://www.cbioportal.org/' },
  { name: 'NCBI Gene Expression Omnibus (GEO)', url: 'https://www.ncbi.nlm.nih.gov/geo/' },
];

export const DatasetManagementPage: React.FC<DatasetManagementPageProps> = ({
  categories,
  datasets,
  starterCatalog,
  preselectedCancerId,
  onRefreshAll,
  onSelectDatasetForExplorer,
}) => {
  const [cancerTypeId, setCancerTypeId] = useState<number>(
    preselectedCancerId || categories[0]?.id || 1
  );
  const [datasetName, setDatasetName] = useState('');
  const [sourceName, setSourceName] = useState('User Uploaded CSV/Excel');
  const [file, setFile] = useState<File | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cleanStrategy, setCleanStrategy] = useState<'median' | 'mean' | 'mode' | 'drop'>('median');

  const handleImportStarter = async (key: StarterDatasetItem['key']) => {
    setBusyKey(key);
    setFeedback(null);
    try {
      const res = await api.importStarterDataset(key);
      setFeedback({ type: 'success', text: res.message });
      await onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setFeedback({ type: 'error', text: 'Please select a .csv or .xlsx file first.' });
      return;
    }
    setBusyKey('upload');
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('cancerTypeId', String(cancerTypeId));
      fd.append('name', datasetName.trim() || file.name.replace(/\.(csv|xlsx)$/i, ''));
      fd.append('sourceName', sourceName.trim());
      const res = await api.uploadDataset(fd);
      setFeedback({ type: 'success', text: res.message });
      setFile(null);
      setDatasetName('');
      await onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClean = async (id: number) => {
    setBusyKey(`clean-${id}`);
    setFeedback(null);
    try {
      const res = await api.cleanDataset(id, true, cleanStrategy);
      setFeedback({
        type: 'success',
        text: `${res.message} Removed ${res.removedDuplicates} duplicates, imputed ${res.imputedCells} cells, dropped ${res.droppedRows} rows.`,
      });
      await onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyKey(`del-${id}`);
    setFeedback(null);
    try {
      await api.deleteDataset(id);
      setFeedback({ type: 'success', text: 'Dataset removed from SQLite registry.' });
      await onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Four Starter Datasets */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Initial Integrated Starter Datasets (On-Demand Loading)
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Datasets remain idle on disk until selected, keeping memory overhead low on 16 GB systems.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {starterCatalog.map((item) => (
            <div
              key={item.key}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-[#F8FAFC]">
                    {item.displayName}
                  </h3>
                  <span className="text-xs font-medium text-[#06B6D4]">{item.cancerName}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.description}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {item.sourceName} · Target: <span className="font-mono">{item.defaultTarget}</span>
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-[#2563EB]"
                >
                  Source <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  disabled={busyKey === item.key || item.alreadyImported}
                  onClick={() => handleImportStarter(item.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    item.alreadyImported
                      ? 'bg-emerald-600/15 text-[#16A34A] cursor-default'
                      : 'bg-[#2563EB] text-white hover:bg-blue-700 disabled:opacity-60'
                  }`}
                >
                  {busyKey === item.key
                    ? 'Importing...'
                    : item.alreadyImported
                      ? 'Imported'
                      : 'Import Dataset'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CSV / Excel Upload Form + Public Repository Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleUpload}
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#2563EB]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Upload Custom CSV or Excel (.xlsx) Dataset
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="upload-cancer-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cancer Category
              </label>
              <select
                id="upload-cancer-type"
                value={cancerTypeId}
                onChange={(e) => setCancerTypeId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="upload-dataset-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dataset Title
              </label>
              <input
                id="upload-dataset-name"
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="e.g., TCGA Clinical Cohort"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="upload-source-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Dataset Source / Attribution
            </label>
            <input
              id="upload-source-name"
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC]"
            />
          </div>

          <div>
            <label htmlFor="upload-file-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Select File (.csv or .xlsx, max 15 MB)
            </label>
            <input
              id="upload-file-input"
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-[#2563EB] file:text-white hover:file:bg-blue-700"
            />
          </div>

          <button
            type="submit"
            disabled={busyKey === 'upload'}
            className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {busyKey === 'upload' ? 'Uploading & Profiling...' : 'Upload & Profile Dataset'}
          </button>
        </form>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Manual Dataset Download Sources
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            To preserve storage and respect dataset licenses, download additional de-identified tabular datasets manually from these scientific repositories and upload them here.
          </p>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
            {PUBLIC_REPOSITORIES.map((repo) => (
              <li key={repo.name} className="py-2 flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300">{repo.name}</span>
                <a
                  href={repo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#06B6D4] hover:underline whitespace-nowrap"
                >
                  Open <ExternalLink className="w-3 h-3" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Registered Datasets Table with Cleaning & Export */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Registered Datasets ({datasets.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clean missing values and duplicates, download processed CSVs, or open in Explorer.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="clean-strategy" className="text-xs text-slate-600 dark:text-slate-400">
              Cleaning Strategy:
            </label>
            <select
              id="clean-strategy"
              value={cleanStrategy}
              onChange={(e) => setCleanStrategy(e.target.value as typeof cleanStrategy)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F8FAFC]"
            >
              <option value="median">Median / Mode Imputation</option>
              <option value="mean">Mean / Mode Imputation</option>
              <option value="mode">Mode Imputation</option>
              <option value="drop">Drop Rows with Missing</option>
            </select>
          </div>
        </div>

        {datasets.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            No datasets imported yet. Import one of the four starter datasets above or upload a CSV/XLSX file.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 text-left font-medium">Dataset</th>
                  <th className="py-2.5 px-3 text-left font-medium">Category</th>
                  <th className="py-2.5 px-3 text-right font-medium">Rows</th>
                  <th className="py-2.5 px-3 text-right font-medium">Cols</th>
                  <th className="py-2.5 px-3 text-right font-medium">Missing</th>
                  <th className="py-2.5 px-3 text-right font-medium">Duplicates</th>
                  <th className="py-2.5 px-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {datasets.map((ds) => (
                  <tr key={ds.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectDatasetForExplorer(ds.id)}
                        className="font-medium text-[#2563EB] dark:text-[#06B6D4] hover:underline text-left"
                      >
                        {ds.name}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ds.source_name} {ds.is_cleaned ? '· Cleaned' : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{ds.cancer_type_name}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{ds.row_count}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{ds.column_count}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {ds.missing_count}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{ds.duplicate_count}</td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleClean(ds.id)}
                          disabled={busyKey === `clean-${ds.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Sparkles className="w-3 h-3" />
                          Clean
                        </button>
                        <a
                          href={`/api/datasets/${ds.id}/download`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3 h-3" />
                          CSV
                        </a>
                        <button
                          type="button"
                          aria-label={`Delete ${ds.name}`}
                          onClick={() => handleDelete(ds.id)}
                          disabled={busyKey === `del-${ds.id}`}
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
