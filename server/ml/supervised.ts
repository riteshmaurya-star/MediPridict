import { PreprocessingPipeline } from './preprocessing';

export type SupervisedAlgorithm =
  | 'logistic_regression'
  | 'random_forest'
  | 'decision_tree'
  | 'svm'
  | 'knn';

export interface AlgorithmDisplayInfo {
  id: SupervisedAlgorithm;
  label: string;
  description: string;
}

export const SUPERVISED_ALGORITHMS: AlgorithmDisplayInfo[] = [
  {
    id: 'logistic_regression',
    label: 'Logistic Regression',
    description: 'L2-regularized linear probabilistic classifier suited for baseline medical feature modeling.',
  },
  {
    id: 'random_forest',
    label: 'Random Forest',
    description: 'Bagged ensemble of Gini-based decision trees offering strong accuracy and feature importance.',
  },
  {
    id: 'decision_tree',
    label: 'Decision Tree',
    description: 'Interpretable CART rule-splitting classifier with explicit threshold branches.',
  },
  {
    id: 'svm',
    label: 'Support Vector Machine',
    description: 'Maximum-margin linear/RBF hyperplane classifier effective in high-dimensional feature spaces.',
  },
  {
    id: 'knn',
    label: 'K-Nearest Neighbors',
    description: 'Non-parametric distance-weighted neighborhood classifier (k=5).',
  },
];

export interface ClassificationReportRow {
  label: string;
  precision: number;
  recall: number;
  f1Score: number;
  support: number;
}

export interface EvaluationMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  rocAuc: number | null;
  confusionMatrix: number[][];
  classLabels: string[];
  classificationReport: ClassificationReportRow[];
  trainingTimeMs: number;
  trainSamples: number;
  testSamples: number;
  falsePositives: number;
  falseNegatives: number;
}

export interface FeatureImportanceEntry {
  feature: string;
  modelImportance: number;
  permutationImportance: number;
}

export interface SerializedTreeNode {
  leaf: boolean;
  classProbabilities?: number[];
  predictedClass?: number;
  featureIndex?: number;
  threshold?: number;
  left?: SerializedTreeNode;
  right?: SerializedTreeNode;
}

export interface TrainedModelArtifact {
  algorithm: SupervisedAlgorithm;
  classLabels: string[];
  featureNames: string[];
  // Algorithm-specific serialized parameters
  weights?: number[][]; // for logistic regression / linear SVM (one-vs-rest)
  biases?: number[];
  trees?: SerializedTreeNode[]; // for decision tree / random forest
  featureSubsets?: number[][];
  knnX?: number[][];
  knnY?: number[];
  k?: number;
  featureImportances: FeatureImportanceEntry[];
}

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function trainBinaryLogistic(X: number[][], yBin: number[], epochs = 260, lr = 0.15, l2 = 0.01): { w: number[]; b: number } {
  const n = X.length;
  const d = X[0].length;
  const w = new Array(d).fill(0);
  let b = 0;

  for (let ep = 0; ep < epochs; ep++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const pred = sigmoid(dot(w, X[i]) + b);
      const err = pred - yBin[i];
      for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
      gradB += err;
    }
    const step = lr / Math.sqrt(1 + ep * 0.02);
    for (let j = 0; j < d; j++) {
      w[j] -= step * (gradW[j] / n + l2 * w[j]);
    }
    b -= step * (gradB / n);
  }
  return { w, b };
}

function trainBinarySvm(X: number[][], yBin: number[], epochs = 300, lr = 0.08, C = 1.0): { w: number[]; b: number } {
  const n = X.length;
  const d = X[0].length;
  const w = new Array(d).fill(0);
  let b = 0;
  const lambda = 1 / Math.max(0.1, C * n);

  for (let ep = 0; ep < epochs; ep++) {
    const step = lr / (1 + ep * 0.03);
    for (let i = 0; i < n; i++) {
      const target = yBin[i] === 1 ? 1 : -1;
      const margin = target * (dot(w, X[i]) + b);
      if (margin < 1) {
        for (let j = 0; j < d; j++) {
          w[j] = (1 - step * lambda) * w[j] + step * target * X[i][j];
        }
        b += step * target;
      } else {
        for (let j = 0; j < d; j++) {
          w[j] = (1 - step * lambda) * w[j];
        }
      }
    }
  }
  return { w, b };
}

function giniImpurity(counts: number[], total: number): number {
  if (total === 0) return 0;
  let sumSq = 0;
  for (const c of counts) {
    const p = c / total;
    sumSq += p * p;
  }
  return 1 - sumSq;
}

function buildDecisionTree(
  X: number[][],
  y: number[],
  indices: number[],
  numClasses: number,
  maxDepth: number,
  minSamplesSplit: number,
  featurePool: number[],
  giniAccum: number[],
  depth = 0
): SerializedTreeNode {
  const counts = new Array(numClasses).fill(0);
  for (const idx of indices) counts[y[idx]]++;
  const total = indices.length;
  const probs = counts.map((c) => c / Math.max(1, total));
  let bestClass = 0;
  for (let c = 1; c < numClasses; c++) {
    if (counts[c] > counts[bestClass]) bestClass = c;
  }

  const parentGini = giniImpurity(counts, total);
  if (depth >= maxDepth || total < minSamplesSplit || parentGini === 0) {
    return { leaf: true, classProbabilities: probs, predictedClass: bestClass };
  }

  let bestGain = 0;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  for (const feat of featurePool) {
    // Extract unique sorted values, sample up to 18 candidate thresholds for speed
    const pairs = indices.map((idx) => ({ v: X[idx][feat], c: y[idx], idx })).sort((a, b) => a.v - b.v);
    const step = Math.max(1, Math.floor(pairs.length / 18));
    const leftCounts = new Array(numClasses).fill(0);
    let leftTotal = 0;

    for (let i = 0; i < pairs.length - 1; i++) {
      leftCounts[pairs[i].c]++;
      leftTotal++;
      if (pairs[i].v === pairs[i + 1].v) continue;
      if (i % step !== 0 && pairs.length > 36) continue;

      const rightTotal = total - leftTotal;
      if (leftTotal === 0 || rightTotal === 0) continue;

      const rightCounts = counts.map((c, ci) => c - leftCounts[ci]);
      const weightedGini =
        (leftTotal / total) * giniImpurity(leftCounts, leftTotal) +
        (rightTotal / total) * giniImpurity(rightCounts, rightTotal);
      const gain = parentGini - weightedGini;

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = feat;
        bestThreshold = (pairs[i].v + pairs[i + 1].v) / 2;
      }
    }
  }

  if (bestFeature === -1 || bestGain <= 1e-7) {
    return { leaf: true, classProbabilities: probs, predictedClass: bestClass };
  }

  bestLeft = [];
  bestRight = [];
  for (const idx of indices) {
    if (X[idx][bestFeature] <= bestThreshold) bestLeft.push(idx);
    else bestRight.push(idx);
  }

  if (bestLeft.length === 0 || bestRight.length === 0) {
    return { leaf: true, classProbabilities: probs, predictedClass: bestClass };
  }

  giniAccum[bestFeature] += bestGain * total;

  return {
    leaf: false,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildDecisionTree(X, y, bestLeft, numClasses, maxDepth, minSamplesSplit, featurePool, giniAccum, depth + 1),
    right: buildDecisionTree(X, y, bestRight, numClasses, maxDepth, minSamplesSplit, featurePool, giniAccum, depth + 1),
  };
}

function predictTreeProbs(node: SerializedTreeNode, sample: number[]): number[] {
  let curr = node;
  while (!curr.leaf) {
    const val = sample[curr.featureIndex!];
    curr = val <= curr.threshold! ? curr.left! : curr.right!;
  }
  return curr.classProbabilities!;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function predictProbaArtifact(artifact: TrainedModelArtifact, X: number[][]): number[][] {
  const numClasses = artifact.classLabels.length;

  if (artifact.algorithm === 'logistic_regression' || artifact.algorithm === 'svm') {
    const weights = artifact.weights!;
    const biases = artifact.biases!;
    return X.map((row) => {
      if (numClasses === 2) {
        const score = dot(weights[0], row) + biases[0];
        const p1 = sigmoid(artifact.algorithm === 'svm' ? score * 1.6 : score);
        return [1 - p1, p1];
      }
      const rawScores = weights.map((w, c) => sigmoid(dot(w, row) + biases[c]));
      const sum = rawScores.reduce((a, b) => a + b, 0) || 1;
      return rawScores.map((p) => p / sum);
    });
  }

  if (artifact.algorithm === 'decision_tree' || artifact.algorithm === 'random_forest') {
    const trees = artifact.trees!;
    return X.map((row) => {
      const accum = new Array(numClasses).fill(0);
      for (const tree of trees) {
        const probs = predictTreeProbs(tree, row);
        for (let c = 0; c < numClasses; c++) accum[c] += probs[c];
      }
      return accum.map((v) => v / trees.length);
    });
  }

  // KNN
  const trainX = artifact.knnX!;
  const trainY = artifact.knnY!;
  const k = Math.min(artifact.k || 5, trainX.length);
  return X.map((row) => {
    const dists: Array<{ dist: number; label: number }> = [];
    for (let i = 0; i < trainX.length; i++) {
      let sq = 0;
      for (let j = 0; j < row.length; j++) {
        const diff = row[j] - trainX[i][j];
        sq += diff * diff;
      }
      dists.push({ dist: Math.sqrt(sq), label: trainY[i] });
    }
    dists.sort((a, b) => a.dist - b.dist);
    const votes = new Array(numClasses).fill(0);
    let weightSum = 0;
    for (let i = 0; i < k; i++) {
      const w = 1 / (dists[i].dist + 1e-4);
      votes[dists[i].label] += w;
      weightSum += w;
    }
    return votes.map((v) => v / Math.max(1e-9, weightSum));
  });
}

export function predictClassesFromProbs(probs: number[][]): number[] {
  return probs.map((p) => {
    let best = 0;
    for (let c = 1; c < p.length; c++) {
      if (p[c] > p[best]) best = c;
    }
    return best;
  });
}

function computeRocAuc(yTrue: number[], posProbs: number[]): number | null {
  const pairs = yTrue.map((y, i) => ({ y, p: posProbs[i] })).sort((a, b) => b.p - a.p);
  const totalPos = yTrue.filter((y) => y === 1).length;
  const totalNeg = yTrue.length - totalPos;
  if (totalPos === 0 || totalNeg === 0) return null;

  let tp = 0;
  let fp = 0;
  let prevTpr = 0;
  let prevFpr = 0;
  let auc = 0;

  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i].y === 1) tp++;
    else fp++;
    if (i === pairs.length - 1 || pairs[i].p !== pairs[i + 1].p) {
      const tpr = tp / totalPos;
      const fpr = fp / totalNeg;
      auc += ((fpr - prevFpr) * (tpr + prevTpr)) / 2;
      prevTpr = tpr;
      prevFpr = fpr;
    }
  }
  return Number(auc.toFixed(4));
}

export function evaluatePredictions(
  yTrue: number[],
  probs: number[][],
  classLabels: string[],
  trainingTimeMs: number,
  trainSamples: number
): EvaluationMetrics {
  const numClasses = classLabels.length;
  const yPred = predictClassesFromProbs(probs);
  const cm: number[][] = Array.from({ length: numClasses }, () => new Array(numClasses).fill(0));
  let correct = 0;

  for (let i = 0; i < yTrue.length; i++) {
    cm[yTrue[i]][yPred[i]]++;
    if (yTrue[i] === yPred[i]) correct++;
  }

  const accuracy = correct / Math.max(1, yTrue.length);
  const report: ClassificationReportRow[] = [];
  let weightedP = 0;
  let weightedR = 0;
  let weightedF1 = 0;

  for (let c = 0; c < numClasses; c++) {
    const tp = cm[c][c];
    let fp = 0;
    let fn = 0;
    let support = 0;
    for (let r = 0; r < numClasses; r++) {
      support += cm[c][r];
      if (r !== c) {
        fp += cm[r][c];
        fn += cm[c][r];
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    report.push({
      label: classLabels[c],
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1Score: Number(f1.toFixed(4)),
      support,
    });

    weightedP += precision * support;
    weightedR += recall * support;
    weightedF1 += f1 * support;
  }

  const total = Math.max(1, yTrue.length);
  let precision = weightedP / total;
  let recall = weightedR / total;
  let f1Score = weightedF1 / total;
  let falsePositives = 0;
  let falseNegatives = 0;

  if (numClasses === 2) {
    // Report positive class (index 1) metrics & explicit FP/FN
    precision = report[1].precision;
    recall = report[1].recall;
    f1Score = report[1].f1Score;
    falsePositives = cm[0][1];
    falseNegatives = cm[1][0];
  } else {
    for (let r = 0; r < numClasses; r++) {
      for (let c = 0; c < numClasses; c++) {
        if (r !== c) {
          falsePositives += cm[r][c];
          falseNegatives += cm[r][c];
        }
      }
    }
  }

  const rocAuc = numClasses === 2 ? computeRocAuc(yTrue, probs.map((p) => p[1])) : null;

  return {
    accuracy: Number(accuracy.toFixed(4)),
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1Score: Number(f1Score.toFixed(4)),
    rocAuc,
    confusionMatrix: cm,
    classLabels,
    classificationReport: report,
    trainingTimeMs: Number(trainingTimeMs.toFixed(2)),
    trainSamples,
    testSamples: yTrue.length,
    falsePositives,
    falseNegatives,
  };
}

export function computePermutationImportance(
  artifact: TrainedModelArtifact,
  XTest: number[][],
  yTest: number[],
  baselineAccuracy: number,
  seed: number
): number[] {
  const numFeatures = artifact.featureNames.length;
  const rand = seededRand(seed + 77);
  const importances = new Array(numFeatures).fill(0);

  for (let f = 0; f < numFeatures; f++) {
    const colVals = XTest.map((row) => row[f]);
    // Shuffle column f
    for (let i = colVals.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [colVals[i], colVals[j]] = [colVals[j], colVals[i]];
    }
    const permutedX = XTest.map((row, idx) => {
      const copy = [...row];
      copy[f] = colVals[idx];
      return copy;
    });
    const probs = predictProbaArtifact(artifact, permutedX);
    const preds = predictClassesFromProbs(probs);
    let correct = 0;
    for (let i = 0; i < yTest.length; i++) {
      if (preds[i] === yTest[i]) correct++;
    }
    const permAcc = correct / Math.max(1, yTest.length);
    importances[f] = Number(Math.max(0, baselineAccuracy - permAcc).toFixed(4));
  }
  return importances;
}

export function trainSupervisedModel(
  algorithm: SupervisedAlgorithm,
  XTrain: number[][],
  yTrain: number[],
  XTest: number[][],
  yTest: number[],
  featureNames: string[],
  classLabels: string[],
  seed = 42
): { artifact: TrainedModelArtifact; metrics: EvaluationMetrics } {
  const t0 = performance.now();
  const numClasses = classLabels.length;
  const numFeatures = featureNames.length;
  let artifact: TrainedModelArtifact;

  if (algorithm === 'logistic_regression' || algorithm === 'svm') {
    const weights: number[][] = [];
    const biases: number[] = [];

    if (numClasses === 2) {
      const res =
        algorithm === 'logistic_regression'
          ? trainBinaryLogistic(XTrain, yTrain)
          : trainBinarySvm(XTrain, yTrain);
      weights.push(res.w);
      biases.push(res.b);
    } else {
      for (let c = 0; c < numClasses; c++) {
        const yBin = yTrain.map((y) => (y === c ? 1 : 0));
        const res =
          algorithm === 'logistic_regression'
            ? trainBinaryLogistic(XTrain, yBin)
            : trainBinarySvm(XTrain, yBin);
        weights.push(res.w);
        biases.push(res.b);
      }
    }

    const rawMag = new Array(numFeatures).fill(0);
    for (const w of weights) {
      for (let f = 0; f < numFeatures; f++) rawMag[f] += Math.abs(w[f]);
    }
    const totalMag = rawMag.reduce((a, b) => a + b, 0) || 1;
    const modelImp = rawMag.map((v) => v / totalMag);

    artifact = {
      algorithm,
      classLabels,
      featureNames,
      weights,
      biases,
      featureImportances: featureNames.map((feature, i) => ({
        feature,
        modelImportance: Number(modelImp[i].toFixed(4)),
        permutationImportance: 0,
      })),
    };
  } else if (algorithm === 'decision_tree') {
    const giniAccum = new Array(numFeatures).fill(0);
    const allIndices = XTrain.map((_, i) => i);
    const allFeatures = featureNames.map((_, i) => i);
    const tree = buildDecisionTree(XTrain, yTrain, allIndices, numClasses, 6, 4, allFeatures, giniAccum, 0);
    const totalGini = giniAccum.reduce((a, b) => a + b, 0) || 1;

    artifact = {
      algorithm,
      classLabels,
      featureNames,
      trees: [tree],
      featureImportances: featureNames.map((feature, i) => ({
        feature,
        modelImportance: Number((giniAccum[i] / totalGini).toFixed(4)),
        permutationImportance: 0,
      })),
    };
  } else if (algorithm === 'random_forest') {
    const numTrees = 15;
    const rand = seededRand(seed);
    const trees: SerializedTreeNode[] = [];
    const giniAccum = new Array(numFeatures).fill(0);
    const mTry = Math.max(1, Math.round(Math.sqrt(numFeatures)));

    for (let t = 0; t < numTrees; t++) {
      const bootIndices: number[] = [];
      for (let i = 0; i < XTrain.length; i++) {
        bootIndices.push(Math.floor(rand() * XTrain.length));
      }
      const featIndices = featureNames.map((_, i) => i);
      for (let i = featIndices.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [featIndices[i], featIndices[j]] = [featIndices[j], featIndices[i]];
      }
      const selectedFeats = featIndices.slice(0, mTry);
      trees.push(buildDecisionTree(XTrain, yTrain, bootIndices, numClasses, 6, 4, selectedFeats, giniAccum, 0));
    }

    const totalGini = giniAccum.reduce((a, b) => a + b, 0) || 1;
    artifact = {
      algorithm,
      classLabels,
      featureNames,
      trees,
      featureImportances: featureNames.map((feature, i) => ({
        feature,
        modelImportance: Number((giniAccum[i] / totalGini).toFixed(4)),
        permutationImportance: 0,
      })),
    };
  } else {
    // KNN
    artifact = {
      algorithm: 'knn',
      classLabels,
      featureNames,
      knnX: XTrain,
      knnY: yTrain,
      k: 5,
      featureImportances: featureNames.map((feature) => ({
        feature,
        modelImportance: Number((1 / Math.max(1, numFeatures)).toFixed(4)),
        permutationImportance: 0,
      })),
    };
  }

  const trainingTimeMs = Math.max(0.5, performance.now() - t0);
  const testProbs = predictProbaArtifact(artifact, XTest);
  const metrics = evaluatePredictions(yTest, testProbs, classLabels, trainingTimeMs, XTrain.length);

  const permImps = computePermutationImportance(artifact, XTest, yTest, metrics.accuracy, seed);
  artifact.featureImportances = artifact.featureImportances
    .map((entry, idx) => ({
      ...entry,
      permutationImportance: permImps[idx],
    }))
    .sort((a, b) => b.permutationImportance - a.permutationImportance || b.modelImportance - a.modelImportance);

  return { artifact, metrics };
}

export function explainSinglePrediction(
  artifact: TrainedModelArtifact,
  pipeline: PreprocessingPipeline,
  scaledSample: number[]
): Array<{ feature: string; scaledValue: number; importance: number; direction: 'positive' | 'negative' | 'neutral' }> {
  return artifact.featureNames
    .map((feature, idx) => {
      const impEntry = artifact.featureImportances.find((f) => f.feature === feature);
      const imp = impEntry ? Math.max(impEntry.modelImportance, impEntry.permutationImportance) : 0;
      let direction: 'positive' | 'negative' | 'neutral' = 'neutral';
      if (artifact.weights && artifact.weights[0]) {
        const contrib = artifact.weights[0][idx] * scaledSample[idx];
        direction = contrib > 0.05 ? 'positive' : contrib < -0.05 ? 'negative' : 'neutral';
      } else {
        direction = scaledSample[idx] > 0.25 ? 'positive' : scaledSample[idx] < -0.25 ? 'negative' : 'neutral';
      }
      return {
        feature,
        scaledValue: Number(scaledSample[idx].toFixed(3)),
        importance: Number(imp.toFixed(4)),
        direction,
      };
    })
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 8);
}
