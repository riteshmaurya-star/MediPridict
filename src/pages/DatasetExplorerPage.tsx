import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { CancerCategory, DatasetRecord, PageId } from '../types/platform';
import { EmptyState } from '../components/EmptyState';

interface DatasetExplorerPageProps {
  categories: CancerCategory[];
  datasets: DatasetRecord[];
  selectedDatasetId: number | null;
  onSelectDatasetId: (id: number) => void;
  onNavigate: (page: PageId) => void;
}

export const DatasetExplorerPage: React.FC<DatasetExplorerPageProps> = ({
  categories,
  datasets,
  selectedDatasetId,
  onSelectDatasetId,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [cancerFilter, setCancerFilter] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{
    headers: string[];
    rows: Record<string, string>[];
    totalRows: number;
    totalPages: number;
  } | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const filteredDatasets = useMemo(() => {
    return datasets.filter((d) => {
      if (cancerFilter > 0 && d.cancer_type_id !== cancerFilter) return false;
      if (search && !d.name.toLowerCase().includes(search.toLowerCase()) && !d.cancer_type_name.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [datasets, cancerFilter, search]);

  const activeDataset = useMemo(() => {
    return filteredDatasets.find((d) => d.id === selectedDatasetId) || filteredDatasets[0] || null;
  }, [filteredDatasets, selectedDatasetId]);

  useEffect(() => {
    if (!activeDataset) {
      setPreview(null);
      return;
    }
    setSelectedColumn((prev) =>
      activeDataset.columns.includes(prev) ? prev : activeDataset.columns[0] || ''
    );
    setLoadingPreview(true);
    api
      .previewDataset(activeDataset.id, page, 15)
      .then((res) => {
        setPreview({
          headers: res.headers,
          rows: res.rows,
          totalRows: res.totalRows,
          totalPages: res.totalPages,
        });
      })
      .finally(() => setLoadingPreview(false));
  }, [activeDataset, page]);

  if (datasets.length === 0) {
    return (
      <EmptyState
        title="No datasets available to explore"
        description="Import one of the four starter datasets or upload a CSV/XLSX dataset in Dataset Management first."
        actionLabel="Go to Dataset Management"
        onAction={() => onNavigate('datasets')}
      />
    );
  }

  const colStats = activeDataset?.stats.columns.find((c) => c.name === selectedColumn);
  const chartData = colStats?.histogram
    ? colStats.histogram.map((h) => ({ label: h.bin, count: h.count }))
    : (colStats?.topCategories || []).map((t) => ({ label: t.value, count: t.count }));

  return (
    <div className="space-y-6">
      {/* Filter & Selector Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label htmlFor="explorer-search" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Search Datasets
          </label>
          <input
            id="explorer-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by dataset or cancer name..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC]"
          />
        </div>
        <div>
          <label htmlFor="explorer-cancer-filter" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Filter by Cancer Type
          </label>
          <select
            id="explorer-cancer-filter"
            value={cancerFilter}
            onChange={(e) => {
              setCancerFilter(Number(e.target.value));
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC]"
          >
            <option value={0}>All Cancer Types</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="explorer-active-dataset" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Active Dataset
          </label>
          <select
            id="explorer-active-dataset"
            value={activeDataset?.id || ''}
            onChange={(e) => {
              onSelectDatasetId(Number(e.target.value));
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC]"
          >
            {filteredDatasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.cancer_type_name})
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeDataset && (
        <>
          {/* Dataset Metadata Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            {[
              { label: 'Records', value: activeDataset.row_count },
              { label: 'Features / Cols', value: activeDataset.column_count },
              { label: 'Missing Cells', value: activeDataset.missing_count },
              { label: 'Duplicate Rows', value: activeDataset.duplicate_count },
              { label: 'Source', value: activeDataset.source_name, text: true },
              { label: 'License', value: activeDataset.license_info, text: true },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
                <p
                  className={`mt-1 ${
                    item.text
                      ? 'text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-2'
                      : 'font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white'
                  }`}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {/* Distribution Chart + Column Statistics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                  Feature Distribution
                </h2>
                <select
                  aria-label="Select column for distribution chart"
                  value={selectedColumn}
                  onChange={(e) => setSelectedColumn(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F8FAFC] max-w-[200px]"
                >
                  {activeDataset.columns.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-15} textAnchor="end" height={45} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#06B6D4" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC] mb-3">
                Column Data Types &amp; Descriptive Statistics
              </h2>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-white dark:bg-[#111C2E]">
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-2 text-left">Column</th>
                      <th className="py-2 px-2 text-left">Type</th>
                      <th className="py-2 px-2 text-right">Missing</th>
                      <th className="py-2 px-2 text-right">Unique</th>
                      <th className="py-2 px-2 text-right">Mean</th>
                      <th className="py-2 px-2 text-right">Std</th>
                      <th className="py-2 px-2 text-right">Min / Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {activeDataset.stats.columns.map((col) => (
                      <tr
                        key={col.name}
                        onClick={() => setSelectedColumn(col.name)}
                        className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          selectedColumn === col.name ? 'bg-blue-500/10' : ''
                        }`}
                      >
                        <td className="py-2 px-2 font-mono font-medium text-slate-900 dark:text-white">{col.name}</td>
                        <td className="py-2 px-2 text-slate-600 dark:text-slate-300">{col.dtype}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{col.missingCount}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{col.uniqueCount}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {col.mean !== undefined ? col.mean.toFixed(2) : '—'}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {col.std !== undefined ? col.std.toFixed(2) : '—'}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {col.min !== undefined ? `${col.min.toFixed(1)} / ${col.max?.toFixed(1)}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Paginated Preview Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                Dataset Preview (Paginated)
              </h2>
              {preview && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Page {page} of {preview.totalPages} ({preview.totalRows} rows)
                  </span>
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= preview.totalPages}
                    onClick={() => setPage((p) => Math.min(preview.totalPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>

            {loadingPreview || !preview ? (
              <p className="text-sm text-slate-500">Loading dataset slice...</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      {preview.headers.slice(0, 12).map((h) => (
                        <th key={h} className="py-2 px-2.5 text-left font-mono whitespace-nowrap">{h}</th>
                      ))}
                      {preview.headers.length > 12 && (
                        <th className="py-2 px-2.5 text-left font-mono">+{preview.headers.length - 12} more</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {preview.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        {preview.headers.slice(0, 12).map((h) => (
                          <td key={h} className="py-2 px-2.5 font-mono tabular-nums whitespace-nowrap text-slate-800 dark:text-slate-200">
                            {row[h] === '' || row[h] === '?' ? (
                              <span className="text-amber-600 dark:text-amber-400">missing</span>
                            ) : (
                              row[h]
                            )}
                          </td>
                        ))}
                        {preview.headers.length > 12 && <td className="py-2 px-2.5 text-slate-400">…</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
