import { useCallback, useEffect, useState } from 'react';
import { Moon, ShieldAlert, Sun } from 'lucide-react';
import { Layout } from './components/Layout';
import { api } from './services/api';
import {
  CancerCategory,
  DashboardStats,
  DatasetRecord,
  PageId,
  PredictionHistoryItem,
  StarterDatasetItem,
  TrainedModelRecord,
} from './types/platform';
import { SimpleScreeningPage } from './pages/SimpleScreeningPage';
import { HomePage } from './pages/HomePage';
import { DashboardPage } from './pages/DashboardPage';
import { CancerCategoriesPage } from './pages/CancerCategoriesPage';
import { DatasetManagementPage } from './pages/DatasetManagementPage';
import { DatasetExplorerPage } from './pages/DatasetExplorerPage';
import { SupervisedLearningPage } from './pages/SupervisedLearningPage';
import { UnsupervisedLearningPage } from './pages/UnsupervisedLearningPage';
import { ReinforcementLearningPage } from './pages/ReinforcementLearningPage';
import { ModelComparisonPage } from './pages/ModelComparisonPage';
import { ExplainableAiPage } from './pages/ExplainableAiPage';
import { AiPredictionPage } from './pages/AiPredictionPage';
import { PredictionHistoryPage } from './pages/PredictionHistoryPage';
import { AboutProjectPage } from './pages/AboutProjectPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const [appMode, setAppMode] = useState<'simple' | 'lab'>('simple');
  const [simpleView, setSimpleView] = useState<'check' | 'recent'>('check');
  const [simpleResetSignal, setSimpleResetSignal] = useState(0);

  const [activePage, setActivePage] = useState<PageId>('home');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [categories, setCategories] = useState<CancerCategory[]>([]);
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [starterCatalog, setStarterCatalog] = useState<StarterDatasetItem[]>([]);
  const [models, setModels] = useState<TrainedModelRecord[]>([]);
  const [history, setHistory] = useState<PredictionHistoryItem[]>([]);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDatasetId, setSelectedDatasetId] = useState<number | null>(null);
  const [preselectedCancerId, setPreselectedCancerId] = useState<number | null>(null);
  const [defaultTestSize, setDefaultTestSize] = useState(0.2);
  const [defaultRandomSeed, setDefaultRandomSeed] = useState(42);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  const refreshAll = useCallback(async () => {
    try {
      const [catRes, dsRes, stRes, modRes, histRes, dashRes, setRes] = await Promise.all([
        api.getCancerTypes(),
        api.getDatasets(),
        api.getStarterCatalog(),
        api.getModels(),
        api.getPredictionHistory(),
        api.getDashboardStats(),
        api.getSettings(),
      ]);
      setCategories(catRes.categories);
      setDatasets(dsRes.datasets);
      setStarterCatalog(stRes.catalog);
      setModels(modRes.models);
      setHistory(histRes.history);
      setDashboardStats(dashRes);
      if (setRes.settings.theme === 'light' || setRes.settings.theme === 'dark') {
        setTheme(setRes.settings.theme);
      }
      if (setRes.settings.default_test_size) {
        setDefaultTestSize(Number(setRes.settings.default_test_size) || 0.2);
      }
      if (setRes.settings.default_random_seed) {
        setDefaultRandomSeed(Number(setRes.settings.default_random_seed) || 42);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    api.saveSettings({ theme: next }).catch(() => {});
  };

  const handleSetTheme = (next: 'dark' | 'light') => {
    setTheme(next);
    api.saveSettings({ theme: next }).catch(() => {});
  };

  const handleSelectCancerForAction = (cancerId: number, targetPage: PageId) => {
    setPreselectedCancerId(cancerId);
    setActivePage(targetPage);
  };

  const handleQuickStartBreastCancer = () => {
    const breast = categories.find((c) => c.slug === 'breast-cancer');
    if (breast) setPreselectedCancerId(breast.id);
    setActivePage('datasets');
  };

  const handleNewSimpleCheck = () => {
    setSimpleView('check');
    setSimpleResetSignal((n) => n + 1);
  };

  if (appMode === 'simple') {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1220] text-slate-900 dark:text-[#F8FAFC]">
        <header className="sticky top-0 z-30 h-16 px-3 sm:px-8 bg-white/95 dark:bg-[#0B1220]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 sm:gap-8">
          <button
            type="button"
            onClick={handleNewSimpleCheck}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
          >
            MediPredict
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setSimpleView('check')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                simpleView === 'check' ? 'text-slate-900 dark:text-white underline underline-offset-4' : ''
              }`}
            >
              Health Check
            </button>
            <button
              type="button"
              onClick={() => setSimpleView('recent')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                simpleView === 'recent' ? 'text-slate-900 dark:text-white underline underline-offset-4' : ''
              }`}
            >
              Recent Results
            </button>
            <button
              type="button"
              onClick={() => setAppMode('lab')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Research Lab
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSimpleView(simpleView === 'recent' ? 'check' : 'recent')}
              className="md:hidden px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              {simpleView === 'recent' ? 'Check' : 'Results'}
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleNewSimpleCheck}
              className="px-3 sm:px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              New Check
            </button>
          </div>
        </header>

        <div
          role="note"
          aria-label="Medical Safety Disclaimer"
          className="px-4 sm:px-8 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/60 flex items-start sm:items-center justify-center gap-2 text-xs text-amber-900 dark:text-amber-200"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-[#F59E0B] mt-0.5 sm:mt-0" />
          <p className="leading-relaxed">
            Educational and research screening tool only — not a medical diagnosis. Always consult a qualified physician for medical advice.
          </p>
        </div>

        <main className="flex-1 px-4 sm:px-6 py-4 w-full max-w-[1200px] mx-auto">
          <SimpleScreeningPage
            view={simpleView}
            history={history}
            onRefreshAll={refreshAll}
            onSwitchView={setSimpleView}
            onOpenLab={() => setAppMode('lab')}
            resetSignal={simpleResetSignal}
          />
        </main>
      </div>
    );
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onOpenSimpleMode={() => {
        setSimpleView('check');
        setAppMode('simple');
      }}
    >
      {activePage === 'home' && (
        <HomePage
          categories={categories}
          datasetCount={datasets.length}
          modelCount={models.length}
          predictionCount={history.length}
          onNavigate={setActivePage}
          onQuickStartBreastCancer={handleQuickStartBreastCancer}
        />
      )}

      {activePage === 'dashboard' && (
        <DashboardPage stats={dashboardStats} loading={loading} onNavigate={setActivePage} />
      )}

      {activePage === 'categories' && (
        <CancerCategoriesPage
          categories={categories}
          onNavigate={setActivePage}
          onSelectCancerForAction={handleSelectCancerForAction}
        />
      )}

      {activePage === 'datasets' && (
        <DatasetManagementPage
          categories={categories}
          datasets={datasets}
          starterCatalog={starterCatalog}
          preselectedCancerId={preselectedCancerId}
          onRefreshAll={refreshAll}
          onNavigate={setActivePage}
          onSelectDatasetForExplorer={(id) => {
            setSelectedDatasetId(id);
            setActivePage('explorer');
          }}
        />
      )}

      {activePage === 'explorer' && (
        <DatasetExplorerPage
          categories={categories}
          datasets={datasets}
          selectedDatasetId={selectedDatasetId}
          onSelectDatasetId={setSelectedDatasetId}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'supervised' && (
        <SupervisedLearningPage
          categories={categories}
          datasets={datasets}
          preselectedCancerId={preselectedCancerId}
          defaultTestSize={defaultTestSize}
          defaultRandomSeed={defaultRandomSeed}
          onRefreshAll={refreshAll}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'unsupervised' && (
        <UnsupervisedLearningPage datasets={datasets} onNavigate={setActivePage} />
      )}

      {activePage === 'reinforcement' && <ReinforcementLearningPage />}

      {activePage === 'comparison' && (
        <ModelComparisonPage datasets={datasets} models={models} onNavigate={setActivePage} />
      )}

      {activePage === 'explainability' && (
        <ExplainableAiPage models={models} onNavigate={setActivePage} />
      )}

      {activePage === 'prediction' && (
        <AiPredictionPage
          categories={categories}
          models={models}
          preselectedCancerId={preselectedCancerId}
          onRefreshAll={refreshAll}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'history' && (
        <PredictionHistoryPage history={history} onNavigate={setActivePage} />
      )}

      {activePage === 'about' && <AboutProjectPage />}

      {activePage === 'settings' && (
        <SettingsPage
          theme={theme}
          onSetTheme={handleSetTheme}
          defaultTestSize={defaultTestSize}
          defaultRandomSeed={defaultRandomSeed}
          onUpdateDefaults={(ts, sd) => {
            setDefaultTestSize(ts);
            setDefaultRandomSeed(sd);
          }}
        />
      )}
    </Layout>
  );
}
