import { applyScaler, fitScaler } from './preprocessing';

export type UnsupervisedAlgorithm = 'kmeans' | 'dbscan' | 'hierarchical' | 'pca';

export interface PcaPoint {
  index: number;
  pc1: number;
  pc2: number;
  cluster: number;
  label?: string;
}

export interface ClusterDistributionItem {
  cluster: string;
  count: number;
  percentage: number;
}

export interface UnsupervisedResult {
  algorithm: UnsupervisedAlgorithm;
  nSamples: number;
  nFeatures: number;
  nClusters: number;
  noiseCount: number;
  silhouetteScore: number | null;
  daviesBouldinScore: number | null;
  explainedVarianceRatio: [number, number];
  pcaPoints: PcaPoint[];
  clusterDistribution: ClusterDistributionItem[];
  note: string;
}

function euclid(a: number[], b: number[]): number {
  let sq = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sq += d * d;
  }
  return Math.sqrt(sq);
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function computePca2D(X: number[][]): { points2D: [number, number][]; explainedVarianceRatio: [number, number] } {
  const n = X.length;
  const d = X[0].length;
  if (d === 1) {
    return {
      points2D: X.map((r) => [Number(r[0].toFixed(4)), 0]),
      explainedVarianceRatio: [1, 0],
    };
  }

  // Center columns
  const means = new Array(d).fill(0);
  for (const row of X) {
    for (let j = 0; j < d; j++) means[j] += row[j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;
  const centered = X.map((r) => r.map((v, j) => v - means[j]));

  // Covariance matrix C (d x d)
  const C: number[][] = Array.from({ length: d }, () => new Array(d).fill(0));
  for (const row of centered) {
    for (let i = 0; i < d; i++) {
      for (let j = i; j < d; j++) {
        C[i][j] += row[i] * row[j];
      }
    }
  }
  const denom = Math.max(1, n - 1);
  let totalVar = 0;
  for (let i = 0; i < d; i++) {
    for (let j = i; j < d; j++) {
      C[i][j] /= denom;
      C[j][i] = C[i][j];
    }
    totalVar += C[i][i];
  }

  // Power iteration for top 2 eigenvectors
  const powerEig = (mat: number[][]): { vec: number[]; val: number } => {
    let v = new Array(d).fill(0).map((_, i) => (i === 0 ? 1 : 0.37 / (i + 1)));
    let norm = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1;
    v = v.map((x) => x / norm);

    for (let iter = 0; iter < 60; iter++) {
      const next = new Array(d).fill(0);
      for (let i = 0; i < d; i++) {
        let s = 0;
        for (let j = 0; j < d; j++) s += mat[i][j] * v[j];
        next[i] = s;
      }
      norm = Math.sqrt(next.reduce((a, b) => a + b * b, 0)) || 1e-9;
      v = next.map((x) => x / norm);
    }

    let eigVal = 0;
    for (let i = 0; i < d; i++) {
      let s = 0;
      for (let j = 0; j < d; j++) s += mat[i][j] * v[j];
      eigVal += v[i] * s;
    }
    return { vec: v, val: Math.max(0, eigVal) };
  };

  const e1 = powerEig(C);
  // Deflate C
  const C2 = C.map((row, i) => row.map((val, j) => val - e1.val * e1.vec[i] * e1.vec[j]));
  const e2 = powerEig(C2);

  const safeVar = totalVar > 1e-9 ? totalVar : 1;
  const ratio1 = Number(Math.min(1, e1.val / safeVar).toFixed(4));
  const ratio2 = Number(Math.min(1 - ratio1, e2.val / safeVar).toFixed(4));

  const points2D: [number, number][] = centered.map((row) => {
    let p1 = 0;
    let p2 = 0;
    for (let j = 0; j < d; j++) {
      p1 += row[j] * e1.vec[j];
      p2 += row[j] * e2.vec[j];
    }
    return [Number(p1.toFixed(4)), Number(p2.toFixed(4))];
  });

  return { points2D, explainedVarianceRatio: [ratio1, ratio2] };
}

export function runKMeans(X: number[][], k: number, seed = 42): number[] {
  const n = X.length;
  const d = X[0].length;
  const safeK = Math.max(2, Math.min(k, n - 1));
  const rand = seededRand(seed);

  // K-Means++ initialization
  const centroids: number[][] = [];
  centroids.push([...X[Math.floor(rand() * n)]]);
  while (centroids.length < safeK) {
    const dists = X.map((pt) => {
      let best = Infinity;
      for (const c of centroids) {
        const dist = euclid(pt, c);
        if (dist < best) best = dist;
      }
      return best * best;
    });
    const sum = dists.reduce((a, b) => a + b, 0) || 1;
    let r = rand() * sum;
    let chosen = 0;
    for (let i = 0; i < n; i++) {
      r -= dists[i];
      if (r <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push([...X[chosen]]);
  }

  let labels = new Array(n).fill(0);
  for (let iter = 0; iter < 40; iter++) {
    let changed = false;
    const nextLabels = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < safeK; c++) {
        const dist = euclid(X[i], centroids[c]);
        if (dist < bestD) {
          bestD = dist;
          bestC = c;
        }
      }
      nextLabels[i] = bestC;
      if (nextLabels[i] !== labels[i]) changed = true;
    }
    labels = nextLabels;

    const sums = Array.from({ length: safeK }, () => new Array(d).fill(0));
    const counts = new Array(safeK).fill(0);
    for (let i = 0; i < n; i++) {
      const c = labels[i];
      counts[c]++;
      for (let j = 0; j < d; j++) sums[c][j] += X[i][j];
    }
    for (let c = 0; c < safeK; c++) {
      if (counts[c] > 0) {
        for (let j = 0; j < d; j++) centroids[c][j] = sums[c][j] / counts[c];
      }
    }
    if (!changed) break;
  }
  return labels;
}

export function runDbscan(X: number[][], eps = 2.2, minSamples = 5): number[] {
  const n = X.length;
  const labels = new Array(n).fill(-2); // -2 unvisited, -1 noise
  let clusterId = 0;

  const regionQuery = (idx: number): number[] => {
    const neighbors: number[] = [];
    for (let j = 0; j < n; j++) {
      if (euclid(X[idx], X[j]) <= eps) neighbors.push(j);
    }
    return neighbors;
  };

  for (let i = 0; i < n; i++) {
    if (labels[i] !== -2) continue;
    const neighbors = regionQuery(i);
    if (neighbors.length < minSamples) {
      labels[i] = -1;
      continue;
    }
    labels[i] = clusterId;
    const queue = [...neighbors];
    let qIdx = 0;
    while (qIdx < queue.length) {
      const pt = queue[qIdx++];
      if (labels[pt] === -1) labels[pt] = clusterId;
      if (labels[pt] !== -2) continue;
      labels[pt] = clusterId;
      const ptNeighbors = regionQuery(pt);
      if (ptNeighbors.length >= minSamples) {
        for (const nb of ptNeighbors) {
          if (labels[nb] === -2 || labels[nb] === -1) queue.push(nb);
        }
      }
    }
    clusterId++;
  }
  return labels;
}

export function runHierarchical(X: number[][], nClusters = 3): number[] {
  // Cap sample matrix for O(n^2) memory safety on 16GB laptop target
  const n = X.length;
  const safeK = Math.max(2, Math.min(nClusters, n - 1));
  const clusters: number[][] = X.map((_, i) => [i]);

  // Compute centroids for fast average-linkage updates
  const centroids: number[][] = X.map((row) => [...row]);

  while (clusters.length > safeK) {
    let bestI = 0;
    let bestJ = 1;
    let bestDist = Infinity;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const d = euclid(centroids[i], centroids[j]);
        if (d < bestDist) {
          bestDist = d;
          bestI = i;
          bestJ = j;
        }
      }
    }
    const merged = [...clusters[bestI], ...clusters[bestJ]];
    const d = X[0].length;
    const newCentroid = new Array(d).fill(0);
    for (const idx of merged) {
      for (let dim = 0; dim < d; dim++) newCentroid[dim] += X[idx][dim];
    }
    for (let dim = 0; dim < d; dim++) newCentroid[dim] /= merged.length;

    clusters[bestI] = merged;
    centroids[bestI] = newCentroid;
    clusters.splice(bestJ, 1);
    centroids.splice(bestJ, 1);
  }

  const labels = new Array(n).fill(0);
  clusters.forEach((members, cid) => {
    for (const idx of members) labels[idx] = cid;
  });
  return labels;
}

export function computeClusteringMetrics(
  X: number[][],
  labels: number[]
): { silhouetteScore: number | null; daviesBouldinScore: number | null } {
  const validIndices = labels.map((l, i) => (l >= 0 ? i : -1)).filter((i) => i >= 0);
  const uniqueClusters = Array.from(new Set(validIndices.map((i) => labels[i])));
  if (uniqueClusters.length < 2 || validIndices.length < 4) {
    return { silhouetteScore: null, daviesBouldinScore: null };
  }

  const d = X[0].length;
  // Silhouette on up to 250 samples for quick responsiveness
  const sampleIndices = validIndices.slice(0, 250);
  const clusterMembers = new Map<number, number[]>();
  for (const idx of sampleIndices) {
    const cid = labels[idx];
    const list = clusterMembers.get(cid) || [];
    list.push(idx);
    clusterMembers.set(cid, list);
  }

  let silSum = 0;
  let silCount = 0;
  for (const idx of sampleIndices) {
    const ownCid = labels[idx];
    const ownList = clusterMembers.get(ownCid)!;
    if (ownList.length <= 1) continue;

    let aSum = 0;
    for (const other of ownList) {
      if (other !== idx) aSum += euclid(X[idx], X[other]);
    }
    const a = aSum / (ownList.length - 1);

    let b = Infinity;
    for (const [cid, members] of clusterMembers.entries()) {
      if (cid === ownCid || members.length === 0) continue;
      let distSum = 0;
      for (const other of members) distSum += euclid(X[idx], X[other]);
      const meanDist = distSum / members.length;
      if (meanDist < b) b = meanDist;
    }

    if (Number.isFinite(b) && Math.max(a, b) > 0) {
      silSum += (b - a) / Math.max(a, b);
      silCount++;
    }
  }
  const silhouetteScore = silCount > 0 ? Number((silSum / silCount).toFixed(4)) : null;

  // Davies-Bouldin Index
  const centroids = new Map<number, number[]>();
  const scatters = new Map<number, number>();
  for (const [cid, members] of clusterMembers.entries()) {
    const cent = new Array(d).fill(0);
    for (const idx of members) {
      for (let dim = 0; dim < d; dim++) cent[dim] += X[idx][dim];
    }
    for (let dim = 0; dim < d; dim++) cent[dim] /= members.length;
    centroids.set(cid, cent);

    let s = 0;
    for (const idx of members) s += euclid(X[idx], cent);
    scatters.set(cid, s / members.length);
  }

  let dbSum = 0;
  const cids = Array.from(clusterMembers.keys());
  for (const ci of cids) {
    let maxRatio = 0;
    for (const cj of cids) {
      if (ci === cj) continue;
      const dist = euclid(centroids.get(ci)!, centroids.get(cj)!);
      if (dist > 1e-9) {
        const ratio = (scatters.get(ci)! + scatters.get(cj)!) / dist;
        if (ratio > maxRatio) maxRatio = ratio;
      }
    }
    dbSum += maxRatio;
  }
  const daviesBouldinScore = cids.length > 1 ? Number((dbSum / cids.length).toFixed(4)) : null;

  return { silhouetteScore, daviesBouldinScore };
}

export function runUnsupervisedAnalysis(
  rawMatrix: number[][],
  algorithm: UnsupervisedAlgorithm,
  options: { nClusters?: number; eps?: number; minSamples?: number; labels?: string[]; scaleFeatures?: boolean }
): UnsupervisedResult {
  // Cap matrix to 400 rows for lightweight CPU execution without GPU
  const capped = rawMatrix.slice(0, 400);
  const scale = options.scaleFeatures !== false;
  const X = scale ? applyScaler(capped, fitScaler(capped)) : capped;

  const { points2D, explainedVarianceRatio } = computePca2D(X);

  let clusterLabels: number[];
  if (algorithm === 'kmeans') {
    clusterLabels = runKMeans(X, options.nClusters || 3, 42);
  } else if (algorithm === 'dbscan') {
    clusterLabels = runDbscan(X, options.eps || 2.5, options.minSamples || 5);
  } else if (algorithm === 'hierarchical') {
    clusterLabels = runHierarchical(X, options.nClusters || 3);
  } else {
    // PCA visualization only (group by k-means k=2 reference or single group 0)
    clusterLabels = runKMeans(X, options.nClusters || 2, 42);
  }

  const { silhouetteScore, daviesBouldinScore } = computeClusteringMetrics(X, clusterLabels);

  const counts = new Map<number, number>();
  let noiseCount = 0;
  for (const c of clusterLabels) {
    if (c === -1) noiseCount++;
    counts.set(c, (counts.get(c) || 0) + 1);
  }

  const clusterDistribution: ClusterDistributionItem[] = Array.from(counts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([cid, count]) => ({
      cluster: cid === -1 ? 'Noise (-1)' : `Cluster ${cid + 1}`,
      count,
      percentage: Number(((count / capped.length) * 100).toFixed(1)),
    }));

  const pcaPoints: PcaPoint[] = points2D.map(([pc1, pc2], idx) => ({
    index: idx,
    pc1,
    pc2,
    cluster: clusterLabels[idx],
    label: options.labels?.[idx],
  }));

  const uniqueNonNoise = Array.from(counts.keys()).filter((c) => c >= 0).length;

  return {
    algorithm,
    nSamples: capped.length,
    nFeatures: X[0].length,
    nClusters: uniqueNonNoise,
    noiseCount,
    silhouetteScore,
    daviesBouldinScore,
    explainedVarianceRatio,
    pcaPoints,
    clusterDistribution,
    note: 'Unsupervised clustering and PCA identify statistical structure in unlabeled feature vectors and do not independently diagnose cancer.',
  };
}
