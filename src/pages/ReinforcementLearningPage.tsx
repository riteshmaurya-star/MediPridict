import React, { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { QLearningResult } from '../types/platform';

export const ReinforcementLearningPage: React.FC = () => {
  const [episodes, setEpisodes] = useState(150);
  const [learningRate, setLearningRate] = useState(0.15);
  const [discountFactor, setDiscountFactor] = useState(0.9);
  const [epsilonDecay, setEpsilonDecay] = useState(0.97);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<QLearningResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await api.runReinforcement({
        episodes,
        learningRate,
        discountFactor,
        epsilonStart: 0.9,
        epsilonDecay,
      });
      setResult(res.result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-950 dark:text-amber-200">
        Educational Simulation Notice: This Q-Learning module simulates an abstract Markov Decision Process to demonstrate reinforcement learning reward optimization, exploration-exploitation decay, and Q-table convergence. It is not a cancer treatment or clinical decision system.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleRun}
          className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Q-Learning Hyperparameters
          </h2>

          <div>
            <label htmlFor="rl-episodes" className="block text-xs font-medium mb-1">
              Training Episodes ({episodes})
            </label>
            <input
              id="rl-episodes"
              type="range"
              min={30}
              max={400}
              step={10}
              value={episodes}
              onChange={(e) => setEpisodes(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="rl-alpha" className="block text-xs font-medium mb-1">
              Learning Rate (α = {learningRate.toFixed(2)})
            </label>
            <input
              id="rl-alpha"
              type="range"
              min={0.05}
              max={0.5}
              step={0.05}
              value={learningRate}
              onChange={(e) => setLearningRate(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="rl-gamma" className="block text-xs font-medium mb-1">
              Discount Factor (γ = {discountFactor.toFixed(2)})
            </label>
            <input
              id="rl-gamma"
              type="range"
              min={0.5}
              max={0.99}
              step={0.01}
              value={discountFactor}
              onChange={(e) => setDiscountFactor(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="rl-decay" className="block text-xs font-medium mb-1">
              Epsilon Decay ({epsilonDecay.toFixed(3)})
            </label>
            <input
              id="rl-decay"
              type="range"
              min={0.9}
              max={0.995}
              step={0.005}
              value={epsilonDecay}
              onChange={(e) => setEpsilonDecay(Number(e.target.value))}
              className="w-full"
            />
          </div>

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={running}
            className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {running ? 'Running Episodes...' : 'Start Q-Learning Simulation'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          {!result ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                Start the Educational Q-Learning Agent
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                Click &ldquo;Start Q-Learning Simulation&rdquo; to train a lightweight tabular agent across simulated screening-workflow states and visualize episode rewards and Q-table convergence.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Initial 10-Ep Avg Reward</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold">{result.initialAvgReward}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Final 10-Ep Avg Reward</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#16A34A]">{result.finalAvgReward}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Total Episodes</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold">{result.config.episodes}</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                <h3 className="font-display text-base font-semibold mb-3">
                  Episode Reward Progression
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={result.episodeMetrics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="episode" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="totalReward"
                        name="Episode Reward"
                        stroke="#64748B"
                        dot={false}
                        strokeWidth={1.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="movingAverageReward"
                        name="10-Episode Moving Avg"
                        stroke="#06B6D4"
                        dot={false}
                        strokeWidth={2.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                <h3 className="font-display text-base font-semibold mb-3">
                  Learned Q-Table (State × Action Values)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-2 text-left">Simulated State</th>
                        {result.actions.map((act) => (
                          <th key={act} className="py-2 px-2 text-right">{act}</th>
                        ))}
                        <th className="py-2 px-2 text-left pl-4">Optimal Policy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {result.qTable.map((row) => (
                        <tr key={row.stateId}>
                          <td className="py-2.5 px-2 font-medium text-slate-900 dark:text-white">{row.stateName}</td>
                          {row.qValues.map((val, idx) => (
                            <td
                              key={idx}
                              className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                                result.actions[idx] === row.bestAction
                                  ? 'font-bold text-[#16A34A] bg-emerald-500/10'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {val.toFixed(2)}
                            </td>
                          ))}
                          <td className="py-2.5 px-2 pl-4 font-medium text-[#2563EB] dark:text-[#06B6D4]">
                            {row.bestAction}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
