import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import {
  ParsedMedicalReport,
  PredictionHistoryItem,
  ScreeningAssessmentResult,
  ScreeningCancerSlug,
  ScreeningQuestionnaireAnswers,
} from '../types/platform';

interface SimpleScreeningPageProps {
  view: 'check' | 'recent';
  history: PredictionHistoryItem[];
  onRefreshAll: () => Promise<void>;
  onSwitchView: (view: 'check' | 'recent') => void;
  onOpenLab: () => void;
  resetSignal: number;
}

const SCREENING_TYPES: Array<{ slug: ScreeningCancerSlug; label: string; summary: string }> = [
  {
    slug: 'lung-cancer',
    label: 'Lung Cancer',
    summary: 'Respiratory symptoms, smoking history, and pulmonary checkup notes.',
  },
  {
    slug: 'breast-cancer',
    label: 'Breast Cancer',
    summary: 'Breast symptom questions and FNA cell-morphology lab reports.',
  },
  {
    slug: 'cervical-cancer',
    label: 'Cervical Cancer',
    summary: 'Screening history, HPV/Pap findings, and clinical lab values.',
  },
];

interface YesNoQuestionProps {
  id: string;
  label: string;
  value: boolean | undefined;
  onChange: (val: boolean) => void;
}

const YesNoQuestion: React.FC<YesNoQuestionProps> = ({ id, label, value, onChange }) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 border-b border-slate-200 dark:border-slate-800 last:border-b-0">
      <label htmlFor={id} className="text-sm font-medium text-slate-800 dark:text-slate-200">
        {label}
      </label>
      <div id={id} role="group" aria-label={label} className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 shrink-0 self-start sm:self-auto">
        <button
          type="button"
          onClick={() => onChange(true)}
          aria-pressed={value === true}
          className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            value === true
              ? 'bg-[#2563EB] text-white'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Yes
        </button>
        <button
          type="button"
          onClick={() => onChange(false)}
          aria-pressed={value === false}
          className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            value === false
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          No
        </button>
      </div>
    </div>
  );
};

export const SimpleScreeningPage: React.FC<SimpleScreeningPageProps> = ({
  view,
  history,
  onRefreshAll,
  onSwitchView,
  onOpenLab,
  resetSignal,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [cancerSlug, setCancerSlug] = useState<ScreeningCancerSlug>('lung-cancer');
  const [answers, setAnswers] = useState<ScreeningQuestionnaireAnswers>({
    age: 45,
    gender: 'M',
    smoking: false,
    coughing: false,
    shortnessOfBreath: false,
    fatigue: false,
    chestPain: false,
    wheezing: false,
    chronicDisease: false,
    breastLump: false,
    skinDimpling: false,
    priorAbnormalImaging: false,
    familyHistory: false,
    pregnancies: 1,
    hormonalContraceptives: false,
    stdsHistory: false,
    hpvPositive: false,
    abnormalPapOrCin: false,
  });

  const [parsedReport, setParsedReport] = useState<ParsedMedicalReport | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScreeningAssessmentResult | null>(null);

  React.useEffect(() => {
    if (resetSignal > 0) {
      setStep(1);
      setParsedReport(null);
      setResult(null);
      setError(null);
    }
  }, [resetSignal]);

  const updateAnswer = <K extends keyof ScreeningQuestionnaireAnswers>(
    key: K,
    val: ScreeningQuestionnaireAnswers[K]
  ) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
  };

  const handleReportUpload = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const res = await api.parseMedicalReport(file);
      setParsedReport(res.report);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleRunScreening = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const assessment = await api.assessScreening({
        cancerSlug,
        answers,
        reportFeatures: parsedReport?.extractedFeatures || {},
      });
      setResult(assessment);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await onRefreshAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReset = () => {
    setStep(1);
    setParsedReport(null);
    setResult(null);
    setError(null);
    onSwitchView('check');
  };

  if (view === 'recent') {
    return (
      <div className="max-w-4xl mx-auto py-4 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-[#F8FAFC] text-balance">
              Recent Screening Checks
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Saved assessments generated from your health answers and uploaded reports.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            New Health Check
          </button>
        </div>

        <div className="bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                No screening checks recorded yet
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Complete the 3-step health questionnaire and medical report check to see your results here.
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="mt-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Start First Screening
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Screening Focus</th>
                    <th className="py-3 px-4">Result</th>
                    <th className="py-3 px-4 text-right">Top Likelihood</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {history.map((item) => {
                    const topProb = [...item.probabilities].sort((a, b) => b.probability - a.probability)[0];
                    const isPositive =
                      item.predicted_class.includes('Cancer Pattern') ||
                      ['M', 'YES', '1'].includes(item.predicted_class.trim().toUpperCase());
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {new Date(item.created_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-[#F8FAFC]">
                          {item.cancer_type_name}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-medium ${
                              isPositive
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {isPositive ? 'Cancer Pattern Detected' : 'No Cancer Pattern Detected'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {topProb ? `${topProb.probability.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeCancerMeta = SCREENING_TYPES.find((c) => c.slug === cancerSlug)!;

  return (
    <div className="max-w-3xl mx-auto py-4 space-y-6">
      {/* Focused Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F8FAFC] text-balance">
            Cancer Risk Screening Check
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-1.5">
            Answer a few simple health questions and upload your medical report to check whether a cancer-related pattern is detected.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLab}
          className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-400 underline underline-offset-4 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Open ML Research Lab
        </button>
      </div>

      {/* Stepper */}
      <div
        role="tablist"
        aria-label="Screening steps"
        className="grid grid-cols-3 gap-2 p-1.5 rounded-xl bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-slate-800"
      >
        {[
          { num: 1 as const, label: '01. Health Questions', shortLabel: '01. Questions' },
          { num: 2 as const, label: '02. Medical Report', shortLabel: '02. Report' },
          { num: 3 as const, label: '03. Prediction Result', shortLabel: '03. Result' },
        ].map((item) => {
          const isCurrent = step === item.num;
          const isCompleted = step > item.num || (item.num === 3 && result !== null);
          const canJump = item.num === 1 || item.num === 2 || (item.num === 3 && result !== null);
          return (
            <button
              key={item.num}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              disabled={!canJump}
              onClick={() => {
                if (canJump) setStep(item.num);
              }}
              className={`px-2 sm:px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                isCurrent
                  ? 'bg-[#2563EB] text-white'
                  : isCompleted
                    ? 'text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                    : 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              <span className="sm:hidden">{item.shortLabel}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Simple Health Questions */}
      {step === 1 && (
        <section
          aria-label="Step 1: Health Questions"
          className="bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-7 space-y-6"
        >
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
              1. Which screening check do you want to run?
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              {SCREENING_TYPES.map((item) => {
                const active = cancerSlug === item.slug;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => {
                      setCancerSlug(item.slug);
                      setError(null);
                    }}
                    aria-pressed={active}
                    className={`p-3.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <p className="font-semibold text-sm text-slate-900 dark:text-[#F8FAFC]">
                      {item.label}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {item.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
              2. Answer a few quick questions ({activeCancerMeta.label})
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="screening-age"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Patient Age (years)
                </label>
                <input
                  id="screening-age"
                  type="number"
                  min={15}
                  max={100}
                  value={answers.age ?? 45}
                  onChange={(e) => updateAnswer('age', Number(e.target.value) || 18)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              {cancerSlug === 'lung-cancer' && (
                <div>
                  <label
                    htmlFor="screening-gender"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Biological Sex
                  </label>
                  <select
                    id="screening-gender"
                    value={answers.gender ?? 'M'}
                    onChange={(e) => updateAnswer('gender', e.target.value as 'M' | 'F')}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                  </select>
                </div>
              )}

              {cancerSlug === 'cervical-cancer' && (
                <div>
                  <label
                    htmlFor="screening-pregnancies"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Number of Pregnancies
                  </label>
                  <input
                    id="screening-pregnancies"
                    type="number"
                    min={0}
                    max={15}
                    value={answers.pregnancies ?? 1}
                    onChange={(e) => updateAnswer('pregnancies', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              )}
            </div>

            {cancerSlug === 'lung-cancer' && (
              <div className="pt-2">
                <YesNoQuestion
                  id="q-smoking"
                  label="Do you currently smoke or have a long-term smoking history?"
                  value={answers.smoking}
                  onChange={(v) => updateAnswer('smoking', v)}
                />
                <YesNoQuestion
                  id="q-coughing"
                  label="Have you had a persistent or worsening cough?"
                  value={answers.coughing}
                  onChange={(v) => updateAnswer('coughing', v)}
                />
                <YesNoQuestion
                  id="q-breath"
                  label="Do you experience shortness of breath during daily activities?"
                  value={answers.shortnessOfBreath}
                  onChange={(v) => updateAnswer('shortnessOfBreath', v)}
                />
                <YesNoQuestion
                  id="q-fatigue"
                  label="Have you felt unusual or ongoing fatigue?"
                  value={answers.fatigue}
                  onChange={(v) => updateAnswer('fatigue', v)}
                />
                <YesNoQuestion
                  id="q-chest"
                  label="Have you experienced chest pain or tightness?"
                  value={answers.chestPain}
                  onChange={(v) => updateAnswer('chestPain', v)}
                />
                <YesNoQuestion
                  id="q-wheeze"
                  label="Do you hear wheezing when breathing?"
                  value={answers.wheezing}
                  onChange={(v) => updateAnswer('wheezing', v)}
                />
                <YesNoQuestion
                  id="q-chronic"
                  label="Do you have a chronic lung or medical condition?"
                  value={answers.chronicDisease}
                  onChange={(v) => updateAnswer('chronicDisease', v)}
                />
              </div>
            )}

            {cancerSlug === 'breast-cancer' && (
              <div className="pt-2">
                <YesNoQuestion
                  id="q-lump"
                  label="Have you noticed a new breast lump or area of tissue thickening?"
                  value={answers.breastLump}
                  onChange={(v) => updateAnswer('breastLump', v)}
                />
                <YesNoQuestion
                  id="q-skin"
                  label="Have you noticed skin dimpling, puckering, or texture changes?"
                  value={answers.skinDimpling}
                  onChange={(v) => updateAnswer('skinDimpling', v)}
                />
                <YesNoQuestion
                  id="q-imaging"
                  label="Did a recent mammogram, ultrasound, or biopsy show an abnormal finding?"
                  value={answers.priorAbnormalImaging}
                  onChange={(v) => updateAnswer('priorAbnormalImaging', v)}
                />
                <YesNoQuestion
                  id="q-family"
                  label="Is there a close family history of breast cancer?"
                  value={answers.familyHistory}
                  onChange={(v) => updateAnswer('familyHistory', v)}
                />
              </div>
            )}

            {cancerSlug === 'cervical-cancer' && (
              <div className="pt-2">
                <YesNoQuestion
                  id="q-hpv"
                  label="Have you ever tested positive for HPV?"
                  value={answers.hpvPositive}
                  onChange={(v) => updateAnswer('hpvPositive', v)}
                />
                <YesNoQuestion
                  id="q-cin"
                  label="Have you had an abnormal Pap smear or CIN biopsy result?"
                  value={answers.abnormalPapOrCin}
                  onChange={(v) => updateAnswer('abnormalPapOrCin', v)}
                />
                <YesNoQuestion
                  id="q-cerv-smoke"
                  label="Do you smoke cigarettes regularly?"
                  value={answers.smoking}
                  onChange={(v) => updateAnswer('smoking', v)}
                />
                <YesNoQuestion
                  id="q-hc"
                  label="Have you used hormonal contraceptives?"
                  value={answers.hormonalContraceptives}
                  onChange={(v) => updateAnswer('hormonalContraceptives', v)}
                />
                <YesNoQuestion
                  id="q-stds"
                  label="Any prior history of sexually transmitted infections (STDs)?"
                  value={answers.stdsHistory}
                  onChange={(v) => updateAnswer('stdsHistory', v)}
                />
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Continue to Report Upload
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Upload Medical Report */}
      {step === 2 && (
        <section
          aria-label="Step 2: Upload Medical Report"
          className="bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-7 space-y-6"
        >
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Upload Medical or Lab Report
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Upload your lab or clinical report (CSV, Excel .xlsx, TXT, JSON, or PDF). Extracted measurements are combined with your health answers before running the trained ML model.
            </p>
          </div>

          <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center space-y-3 bg-slate-50/70 dark:bg-[#0B1220]/60">
            <Upload className="w-8 h-8 text-[#2563EB] mx-auto" />
            <div>
              <label
                htmlFor="medical-report-input"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium cursor-pointer transition-colors whitespace-nowrap"
              >
                {uploading ? 'Reading report...' : 'Choose Medical Report File'}
              </label>
              <input
                id="medical-report-input"
                type="file"
                accept=".csv,.xlsx,.txt,.json,.pdf"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  handleReportUpload(file);
                  e.target.value = '';
                }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Accepted formats: .csv, .xlsx, .txt, .json, .pdf (max 15 MB)
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <span>Need a test report?</span>
              <a
                href={api.getSampleReportUrl(cancerSlug, 'high')}
                download
                className="inline-flex items-center gap-1 text-[#2563EB] dark:text-blue-400 hover:underline font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                High-Risk Sample
              </a>
              <span aria-hidden="true">·</span>
              <a
                href={api.getSampleReportUrl(cancerSlug, 'low')}
                download
                className="inline-flex items-center gap-1 text-[#2563EB] dark:text-blue-400 hover:underline font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Low-Risk Sample
              </a>
            </div>
          </div>

          {parsedReport && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                      {parsedReport.fileName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {parsedReport.fileType} · {parsedReport.detectedSummary.length} fields extracted
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setParsedReport(null)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>

              {parsedReport.detectedSummary.length > 0 ? (
                <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800 pt-3">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-1.5 pr-4 font-medium">Detected Biomarker / Field</th>
                        <th className="py-1.5 text-right font-medium">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {parsedReport.detectedSummary.map((item) => (
                        <tr key={item.field}>
                          <td className="py-1.5 pr-4 text-slate-700 dark:text-slate-300 font-mono">
                            {item.field}
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                            {item.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  No structured key-value metrics were detected in this file. Your health questionnaire answers will still be analyzed.
                </p>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Questions
            </button>

            <button
              type="button"
              disabled={analyzing || uploading}
              onClick={handleRunScreening}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {analyzing
                ? 'Analyzing Report & Answers...'
                : parsedReport
                  ? 'Analyze Report & Predict'
                  : 'Skip Report & Predict from Answers'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Clear Result */}
      {step === 3 && result && (
        <section
          aria-label="Step 3: Screening Result"
          className="bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-7 space-y-6"
        >
          {/* Main Verdict Box */}
          <div
            className={`p-5 rounded-xl border ${
              result.hasCancerPattern
                ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900'
                : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
            }`}
          >
            <div className="flex items-start gap-3.5">
              {result.hasCancerPattern ? (
                <AlertTriangle className="w-7 h-7 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5 min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {result.cancerCategory} · Statistical Pattern Assessment
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {result.verdictAnswer}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {result.verdictSummary}
                </p>
              </div>
            </div>

            {/* Probability Bar */}
            <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Cancer Pattern Likelihood
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {result.positiveProbability.toFixed(1)}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    result.hasCancerPattern ? 'bg-rose-600 dark:bg-rose-500' : 'bg-emerald-600 dark:bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(2, result.positiveProbability))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Model Provenance Summary (unboxed metadata) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span>Model: {result.modelName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Validation Accuracy: {(result.modelAccuracy * 100).toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">From Report: {result.sources.fromReportCount} values</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">From Answers: {result.sources.fromAnswersCount} values</span>
          </div>

          {/* Top Contributing Factors */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Key Factors Evaluated
            </h4>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {result.keyFactors.slice(0, 6).map((factor) => (
                <div key={factor.feature} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium text-slate-800 dark:text-slate-200">{factor.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Submitted value: <span className="font-mono">{factor.rawValue}</span>
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      factor.direction === 'positive'
                        ? 'text-rose-700 dark:text-rose-400'
                        : factor.direction === 'negative'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {factor.direction === 'positive'
                      ? 'Increases risk score'
                      : factor.direction === 'negative'
                        ? 'Lowers risk score'
                        : 'Neutral baseline'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Medical Safety Note */}
          <div
            role="note"
            className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 text-[#F59E0B] mt-0.5" />
            <p className="leading-relaxed">{result.safetyNote}</p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Start New Screening
            </button>
            <button
              type="button"
              onClick={() => onSwitchView('recent')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              View Recent Results
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
