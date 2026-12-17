import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { CancerCategory, PageId, PredictionResult, TrainedModelRecord } from '../types/platform';

interface AiPredictionPageProps {
  categories: CancerCategory[];
  models: TrainedModelRecord[];
  preselectedCancerId?: number | null;
  onRefreshAll: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export const AiPredictionPage: React.FC<AiPredictionPageProps> = ({
  categories,
  models,
  preselectedCancerId,
  onRefreshAll,
  onNavigate,
}) => {
  const [cancerId, setCancerId] = useState<number>(
    preselectedCancerId || categories.find((c) => c.prediction_available)?.id || categories[0]?.id || 1
  );

  useEffect(() => {
    if (preselectedCancerId) setCancerId(preselectedCancerId);
  }, [preselectedCancerId]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === cancerId) || categories[0],
    [categories, cancerId]
  );

  const compatibleModels = useMemo(
    () => models.filter((m) => m.cancer_type_id === cancerId),
    [models, cancerId]
  );

  const [modelId, setModelId] = useState<number>(compatibleModels[0]?.id || 0);
  const activeModel = useMemo(
    () => compatibleModels.find((m) => m.id === modelId) || compatibleModels[0] || null,
    [compatibleModels, modelId]
  );

  const [featureValues, setFeatureValues] = useState<Record<string, string>>({});
  const [samplesByClass, setSamplesByClass] = useState<Record<string, Record<string, string>>>({});
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);

  useEffect(() => {
    if (compatibleModels.length > 0 && !compatibleModels.some((m) => m.id === modelId)) {
      setModelId(compatibleModels[0].id);
    }
  }, [cancerId, compatibleModels, modelId]);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [cancerId, activeModel?.id]);

  useEffect(() => {
    if (!activeModel) {
      setFeatureValues({});
      setSamplesByClass({});
      return;
    }
    const defaults: Record<string, string> = {};
    for (const feat of activeModel.feature_columns) {
      const stat = activeModel.feature_stats?.[feat];
      if (stat?.dtype === 'categorical' && stat.options && stat.options.length > 0) {
        defaults[feat] = stat.options[0];
      } else if (stat) {
        defaults[feat] = String(stat.mean);
      } else {
        defaults[feat] = '';
      }
    }
    setFeatureValues(defaults);
    api
      .getSampleInput(activeModel.id)
      .then((res) => setSamplesByClass(res.samplesByClass))
      .catch(() => setSamplesByClass({}));
  }, [activeModel?.id]);

  const handleLoadSample = (cls: string) => {
    const sample = samplesByClass[cls];
    if (sample) {
      setFeatureValues({ ...sample });
      setResult(null);
      setError(null);
    }
  };

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModel || !activeCategory) return;
    setError(null);

    // Client-side validation before sending
    for (const feat of activeModel.feature_columns) {
      const v = featureValues[feat];
      if (v === undefined || v.trim() === '') {
        setError(`Please enter a value for "${feat}".`);
        return;
      }
      if (activeModel.feature_stats?.[feat]?.dtype === 'numeric' && !Number.isFinite(Number(v))) {
        setError(`Feature "${feat}" must be a valid number.`);
        return;
      }
    }

    setPredicting(true);
    try {
      const res = await api.predict({
        cancerTypeId: activeCategory.id,
        modelId: activeModel.id,
        features: featureValues,
      });
      setResult(res);
      await onRefreshAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPredicting(false);
    }
  };

  const isPredictionReady = Boolean(activeCategory?.dataset_available && activeModel);

  return (
    <div className="space-y-6">
      {/* Step 1: Select Cancer Category & Model */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="pred-cancer" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            1. Select Cancer Category
          </label>
          <select
            id="pred-cancer"
            value={cancerId}
            onChange={(e) => setCancerId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.prediction_available ? 'Model Ready' : c.dataset_available ? 'Dataset Ready (Untrained)' : 'No Dataset'}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="pred-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            2. Select Compatible Trained Model
          </label>
          <select
            id="pred-model"
            disabled={compatibleModels.length === 0}
            value={activeModel?.id || ''}
            onChange={(e) => setModelId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-sm disabled:opacity-50"
          >
            {compatibleModels.length === 0 ? (
              <option value="">No trained model available</option>
            ) : (
              compatibleModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({(m.accuracy * 100).toFixed(1)}% Test Acc)
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Strict Gate Check */}
      {!isPredictionReady ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-amber-950 dark:text-amber-100">
                {activeCategory?.name}: Prediction Unavailable
              </h2>
              <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">
                Prediction is currently unavailable. Please import a compatible dataset and train the corresponding model.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              Import or Upload Dataset
            </button>
            {activeCategory?.dataset_available && (
              <button
                type="button"
                onClick={() => onNavigate('supervised')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Train Corresponding Model
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Dynamic Feature Form */}
          <form
            onSubmit={handlePredict}
            className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                  3. Enter Feature Vector ({activeModel.feature_columns.length} features)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Values are validated and transformed using the saved training pipeline before inference.
                </p>
              </div>
              {Object.keys(samplesByClass).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Load sample:</span>
                  {Object.keys(samplesByClass).map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => handleLoadSample(cls)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-mono hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Class {cls}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="max-h-[420px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeModel.feature_columns.map((feat) => {
                const stat = activeModel.feature_stats?.[feat];
                const inputId = `pred-feat-${feat}`;
                return (
                  <div key={feat}>
                    <label htmlFor={inputId} className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1 truncate">
                      {feat}
                    </label>
                    {stat?.dtype === 'categorical' && stat.options ? (
                      <select
                        id={inputId}
                        value={featureValues[feat] ?? ''}
                        onChange={(e) =>
                          setFeatureValues((prev) => ({ ...prev, [feat]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-2.5 py-1.5 text-xs font-mono"
                      >
                        {stat.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={inputId}
                        type="number"
                        step="any"
                        value={featureValues[feat] ?? ''}
                        onChange={(e) =>
                          setFeatureValues((prev) => ({ ...prev, [feat]: e.target.value }))
                        }
                        placeholder={stat ? `${stat.min} – ${stat.max}` : ''}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-2.5 py-1.5 text-xs font-mono tabular-nums"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={predicting}
              className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {predicting ? 'Running Saved Pipeline...' : 'Generate Experimental Prediction'}
            </button>
          </form>

          {/* Prediction Result Panel */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Experimental Prediction Result
            </h2>

            {!result ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Submit the feature vector on the left (or load a sample dataset record) to run inference using the saved preprocessing pipeline and model.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/20 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#16A34A]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Saved to SQLite Prediction History</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Predicted Class</p>
                  <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {result.predictedClass}
                  </p>
                </div>

                <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  <div className="py-2 flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Cancer Category</dt>
                    <dd className="font-medium">{result.cancerCategory}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Model</dt>
                    <dd className="font-medium">{result.modelName}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Model Test Accuracy / F1</dt>
                    <dd className="font-mono tabular-nums">
                      {(result.evaluationAccuracy * 100).toFixed(2)}% / {(result.evaluationF1Score * 100).toFixed(2)}%
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Timestamp</dt>
                    <dd className="font-mono tabular-nums">{new Date(result.timestamp).toLocaleString()}</dd>
                  </div>
                </dl>

                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Model Class Probabilities (Dataset Statistical Likelihood)
                  </h3>
                  <div className="space-y-2">
                    {result.classProbabilities.map((cp) => (
                      <div key={cp.label} className="space-y-1">
                        <div className="flex justify-between text-xs font-mono tabular-nums">
                          <span>Class {cp.label}</span>
                          <span>{cp.probability.toFixed(2)}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#2563EB]"
                            style={{ width: `${Math.min(100, Math.max(0, cp.probability))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {result.localFactors.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Top Influencing Features for This Input
                    </h3>
                    <div className="space-y-1 text-xs">
                      {result.localFactors.slice(0, 5).map((f) => (
                        <div key={f.feature} className="flex justify-between font-mono tabular-nums">
                          <span className="truncate pr-2">{f.feature}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            z={f.scaledValue} · imp={(f.importance * 100).toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-xs text-amber-800 dark:text-amber-300 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {result.safetyNote}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
