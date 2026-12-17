import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Brain,
  Database,
  FileSpreadsheet,
  FolderKanban,
  GitCompare,
  History,
  Home,
  Layers,
  Menu,
  Moon,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { PageId } from '../types/platform';

interface NavGroup {
  label: string;
  items: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'home', label: 'Home', icon: Home },
      { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
      { id: 'categories', label: 'Cancer Categories', icon: Layers },
    ],
  },
  {
    label: 'Data Pipeline',
    items: [
      { id: 'datasets', label: 'Dataset Management', icon: FolderKanban },
      { id: 'explorer', label: 'Dataset Explorer', icon: FileSpreadsheet },
    ],
  },
  {
    label: 'Machine Learning',
    items: [
      { id: 'supervised', label: 'Supervised Learning', icon: Brain },
      { id: 'unsupervised', label: 'Unsupervised Learning', icon: Database },
      { id: 'reinforcement', label: 'Reinforcement Learning', icon: Sparkles },
      { id: 'comparison', label: 'Model Comparison', icon: GitCompare },
      { id: 'explainability', label: 'Explainable AI', icon: Activity },
    ],
  },
  {
    label: 'Experimental Inference',
    items: [
      { id: 'prediction', label: 'AI Prediction', icon: Activity },
      { id: 'history', label: 'Prediction History', icon: History },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'about', label: 'About Project', icon: BookOpen },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const PAGE_TITLES: Record<PageId, string> = {
  home: 'Research Platform Overview',
  dashboard: 'Analytics Dashboard',
  categories: '20 Cancer Research Categories',
  prediction: 'Experimental AI Prediction',
  explorer: 'Dataset Explorer',
  datasets: 'Dataset Management & Cleaning',
  supervised: 'Supervised Machine Learning',
  unsupervised: 'Unsupervised Pattern Discovery',
  reinforcement: 'Q-Learning Educational Simulation',
  comparison: 'Model Benchmark & Comparison',
  explainability: 'Explainable AI & Feature Importance',
  history: 'Prediction History Log',
  about: 'About Project & Architecture',
  settings: 'Platform Settings',
};

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenSimpleMode?: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  onOpenSimpleMode,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#111C2E] border-r border-slate-200 dark:border-slate-800">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
        >
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
            MediPredict
          </span>
        </button>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs text-slate-500 dark:text-slate-400">
        {onOpenSimpleMode && (
          <button
            type="button"
            onClick={() => {
              onOpenSimpleMode();
              setMobileOpen(false);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
          >
            Simple Screening Mode
          </button>
        )}
        <div>
          <p className="font-medium text-slate-700 dark:text-slate-300">Academic Research Build</p>
          <p className="mt-0.5">CPU-Only Scikit-learn &amp; SQLite</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1220] text-slate-900 dark:text-[#F8FAFC]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar: 3 clean zones */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/95 dark:bg-[#0B1220]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => handleNav('datasets')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Datasets
            </button>
            <button
              type="button"
              onClick={() => handleNav('supervised')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Train ML
            </button>
            <button
              type="button"
              onClick={() => handleNav('comparison')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Compare
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleNav('prediction')}
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Run Prediction
            </button>
          </div>
        </header>

        {/* Prominent Medical Safety Disclaimer */}
        <div
          role="note"
          aria-label="Medical Safety Disclaimer"
          className="px-4 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/60 flex items-start sm:items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-[#F59E0B] mt-0.5 sm:mt-0" />
          <p className="leading-relaxed">
            This application is an educational and research prototype. It is not a clinically validated diagnostic system. Its predictions must not be used to diagnose cancer or make treatment decisions. Consult qualified healthcare professionals for medical evaluation.
          </p>
        </div>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
