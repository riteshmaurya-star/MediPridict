export interface QLearningConfig {
  episodes: number;
  learningRate: number;
  discountFactor: number;
  epsilonStart: number;
  epsilonDecay: number;
  seed?: number;
}

export interface EpisodeMetric {
  episode: number;
  totalReward: number;
  movingAverageReward: number;
  epsilon: number;
  stepsToTerminal: number;
}

export interface QTableRow {
  stateId: number;
  stateName: string;
  qValues: number[];
  bestAction: string;
  bestValue: number;
}

export interface QLearningResult {
  config: QLearningConfig;
  states: string[];
  actions: string[];
  episodeMetrics: EpisodeMetric[];
  qTable: QTableRow[];
  initialAvgReward: number;
  finalAvgReward: number;
  optimalPolicySummary: Array<{ state: string; recommendedAction: string; expectedValue: number }>;
  disclaimer: string;
}

const STATES = [
  'Baseline Observation',
  'Low Anomaly Signal',
  'Moderate Marker Drift',
  'Elevated Risk Pattern',
  'High Priority Review',
  'Resolved / Stable State',
];

const ACTIONS = [
  'Routine Monitoring',
  'Request Biomarker Panel',
  'Schedule Secondary Screening',
  'Escalate Specialist Review',
];

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Simulated transition dynamics for an educational Markov Decision Process
 * modeling abstract screening-workflow triage efficiency (strictly non-clinical).
 */
function stepEnvironment(
  state: number,
  action: number,
  rand: () => number
): { nextState: number; reward: number; done: boolean } {
  // Ideal action indices per state:
  // 0 (Baseline) -> 0 (Routine Monitoring)
  // 1 (Low Anomaly) -> 1 (Request Biomarker Panel)
  // 2 (Moderate Drift) -> 2 (Schedule Secondary Screening)
  // 3 (Elevated Pattern) -> 2 or 3
  // 4 (High Priority) -> 3 (Escalate Specialist Review)
  if (state === 5) {
    return { nextState: 5, reward: 0, done: true };
  }

  const optimalAction = Math.min(3, state);
  const diff = Math.abs(action - optimalAction);

  let reward = 0;
  let nextState = state;
  let done = false;

  if (diff === 0) {
    reward = 10;
    nextState = rand() < 0.78 ? 5 : Math.max(0, state - 1);
    done = nextState === 5;
  } else if (diff === 1) {
    reward = 2;
    nextState = rand() < 0.45 ? 5 : Math.min(4, state + (rand() < 0.3 ? 1 : 0));
    done = nextState === 5;
  } else {
    // Either under-triaging high signal or over-escalating baseline
    reward = action < optimalAction ? -10 : -5;
    nextState = action < optimalAction ? Math.min(4, state + 1) : state;
  }

  return { nextState, reward, done };
}

export function runQLearningSimulation(inputConfig: Partial<QLearningConfig> = {}): QLearningResult {
  const config: QLearningConfig = {
    episodes: Math.max(20, Math.min(500, Math.round(inputConfig.episodes ?? 150))),
    learningRate: Math.max(0.01, Math.min(1, Number(inputConfig.learningRate ?? 0.15))),
    discountFactor: Math.max(0.1, Math.min(0.99, Number(inputConfig.discountFactor ?? 0.9))),
    epsilonStart: Math.max(0.05, Math.min(1, Number(inputConfig.epsilonStart ?? 0.9))),
    epsilonDecay: Math.max(0.85, Math.min(0.999, Number(inputConfig.epsilonDecay ?? 0.97))),
    seed: inputConfig.seed ?? 42,
  };

  const rand = seededRand(config.seed!);
  const nStates = STATES.length;
  const nActions = ACTIONS.length;
  const Q: number[][] = Array.from({ length: nStates }, () => new Array(nActions).fill(0));

  let epsilon = config.epsilonStart;
  const episodeMetrics: EpisodeMetric[] = [];
  const rewardHistory: number[] = [];

  for (let ep = 1; ep <= config.episodes; ep++) {
    let state = Math.floor(rand() * 5); // Start in one of the 5 active states
    let totalReward = 0;
    let steps = 0;

    for (let step = 0; step < 15; step++) {
      steps++;
      let action = 0;
      if (rand() < epsilon) {
        action = Math.floor(rand() * nActions);
      } else {
        let bestA = 0;
        for (let a = 1; a < nActions; a++) {
          if (Q[state][a] > Q[state][bestA]) bestA = a;
        }
        action = bestA;
      }

      const { nextState, reward, done } = stepEnvironment(state, action, rand);
      totalReward += reward;

      const maxNextQ = done ? 0 : Math.max(...Q[nextState]);
      Q[state][action] =
        Q[state][action] +
        config.learningRate * (reward + config.discountFactor * maxNextQ - Q[state][action]);

      state = nextState;
      if (done) break;
    }

    rewardHistory.push(totalReward);
    const windowSlice = rewardHistory.slice(Math.max(0, rewardHistory.length - 10));
    const movingAvg = windowSlice.reduce((a, b) => a + b, 0) / windowSlice.length;

    episodeMetrics.push({
      episode: ep,
      totalReward: Number(totalReward.toFixed(2)),
      movingAverageReward: Number(movingAvg.toFixed(2)),
      epsilon: Number(epsilon.toFixed(3)),
      stepsToTerminal: steps,
    });

    epsilon = Math.max(0.05, epsilon * config.epsilonDecay);
  }

  const qTable: QTableRow[] = STATES.slice(0, 5).map((stateName, sIdx) => {
    const row = Q[sIdx].map((v) => Number(v.toFixed(3)));
    let bestA = 0;
    for (let a = 1; a < nActions; a++) {
      if (row[a] > row[bestA]) bestA = a;
    }
    return {
      stateId: sIdx,
      stateName,
      qValues: row,
      bestAction: ACTIONS[bestA],
      bestValue: row[bestA],
    };
  });

  const head = rewardHistory.slice(0, Math.min(10, rewardHistory.length));
  const tail = rewardHistory.slice(Math.max(0, rewardHistory.length - 10));

  return {
    config,
    states: STATES.slice(0, 5),
    actions: ACTIONS,
    episodeMetrics,
    qTable,
    initialAvgReward: Number((head.reduce((a, b) => a + b, 0) / Math.max(1, head.length)).toFixed(2)),
    finalAvgReward: Number((tail.reduce((a, b) => a + b, 0) / Math.max(1, tail.length)).toFixed(2)),
    optimalPolicySummary: qTable.map((r) => ({
      state: r.stateName,
      recommendedAction: r.bestAction,
      expectedValue: r.bestValue,
    })),
    disclaimer:
      'Educational Q-learning simulation only. This environment demonstrates reinforcement learning mechanics and must never be used for clinical triage or cancer treatment decisions.',
  };
}
