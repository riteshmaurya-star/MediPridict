import React, { useState } from 'react';
import { api } from '../services/api';

interface SettingsPageProps {
  theme: 'dark' | 'light';
  onSetTheme: (theme: 'dark' | 'light') => void;
  defaultTestSize: number;
  defaultRandomSeed: number;
  onUpdateDefaults: (testSize: number, seed: number) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  theme,
  onSetTheme,
  defaultTestSize,
  defaultRandomSeed,
  onUpdateDefaults,
}) => {
  const [testSize, setTestSize] = useState(defaultTestSize);
  const [seed, setSeed] = useState(defaultRandomSeed);
  const [maxRows, setMaxRows] = useState('5000');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await api.saveSettings({
        theme,
        default_test_size: String(testSize),
        default_random_seed: String(seed),
        max_memory_rows: maxRows,
      });
      onUpdateDefaults(testSize, seed);
      setSavedMsg('Platform settings saved to SQLite.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-5"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
          Appearance &amp; ML Runtime Preferences
        </h2>

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Interface Theme
          </span>
          <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'dark' ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Dark Mode (#0B1220)
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'light' ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Light Mode (#F8FAFC)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-split" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Test Split Ratio
            </label>
            <select
              id="set-split"
              value={testSize}
              onChange={(e) => setTestSize(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
            >
              <option value={0.15}>15% Test Split</option>
              <option value={0.2}>20% Test Split</option>
              <option value={0.25}>25% Test Split</option>
              <option value={0.3}>30% Test Split</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-seed" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Random Seed
            </label>
            <input
              id="set-seed"
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label htmlFor="set-rows" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Memory Cap (Max Rows per Batch Window)
          </label>
          <input
            id="set-rows"
            type="number"
            min={500}
            max={20000}
            value={maxRows}
            onChange={(e) => setMaxRows(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm font-mono"
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Target hardware: ASUS VivoBook S16 · Intel Core Ultra 5 225H · 16 GB DDR5 · CPU-only mode.
          </p>
        </div>

        {savedMsg && <p className="text-xs text-[#16A34A]">{savedMsg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
};
