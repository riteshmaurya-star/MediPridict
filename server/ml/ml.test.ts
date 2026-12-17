import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanDatasetRows,
  fitAndTransformTrainTest,
  parseCsvText,
  profileDataset,
  stratifiedSplitRaw,
  transformSingleSample,
} from './preprocessing';
import { trainSupervisedModel } from './supervised';
import { runUnsupervisedAnalysis } from './unsupervised';
import { runQLearningSimulation } from './reinforcement';
import { extractKeyValuesFromText, parseMedicalReportBuffer } from './reportParser';

test('CSV parser, profiler, and cleaner detect missing values and duplicates', () => {
  const csv = [
    'f1,f2,target',
    '1.0,2.0,B',
    '1.0,2.0,B',
    '?,4.0,M',
    '3.0,6.0,M',
  ].join('\n');

  const parsed = parseCsvText(csv);
  assert.equal(parsed.headers.length, 3);
  assert.equal(parsed.rows.length, 4);

  const profile = profileDataset(parsed.headers, parsed.rows);
  assert.equal(profile.duplicateCount, 1);
  assert.equal(profile.totalMissing, 1);

  const cleaned = cleanDatasetRows(parsed.headers, parsed.rows, {
    dropDuplicates: true,
    missingStrategy: 'median',
  });
  assert.equal(cleaned.removedDuplicates, 1);
  assert.equal(cleaned.imputedCells, 1);
  assert.equal(cleaned.rows.length, 3);
});

test('Stratified split and scaling avoid data leakage and train supervised models accurately', () => {
  const rows: Record<string, string>[] = [];
  for (let i = 0; i < 60; i++) {
    const isMal = i >= 30;
    const f1 = isMal ? 18 + (i % 5) * 0.4 : 11 + (i % 5) * 0.3;
    const f2 = isMal ? 25 + (i % 4) * 0.5 : 14 + (i % 4) * 0.3;
    const f3 = isMal ? 0.18 + (i % 3) * 0.01 : 0.07 + (i % 3) * 0.01;
    rows.push({
      radius: f1.toFixed(2),
      texture: f2.toFixed(2),
      concavity: f3.toFixed(3),
      diagnosis: isMal ? 'M' : 'B',
    });
  }

  const { trainRows, testRows } = stratifiedSplitRaw(rows, 'diagnosis', 0.25, 42);
  assert.equal(trainRows.length, 44);
  assert.equal(testRows.length, 16);

  const prep = fitAndTransformTrainTest(
    trainRows,
    testRows,
    ['radius', 'texture', 'concavity'],
    'diagnosis',
    'median',
    true
  );

  // Check scaler was fitted on training split (mean ~ 0 on train)
  const trainCol0Mean = prep.XTrain.reduce((a, r) => a + r[0], 0) / prep.XTrain.length;
  assert.ok(Math.abs(trainCol0Mean) < 1e-6);

  for (const algo of ['logistic_regression', 'random_forest', 'decision_tree', 'svm', 'knn'] as const) {
    const { artifact, metrics } = trainSupervisedModel(
      algo,
      prep.XTrain,
      prep.yTrain,
      prep.XTest,
      prep.yTest,
      prep.pipeline.featureNames,
      prep.pipeline.classLabels,
      42
    );
    assert.ok(metrics.accuracy >= 0.85, `${algo} accuracy should be >= 0.85, got ${metrics.accuracy}`);
    assert.equal(artifact.featureImportances.length, 3);
  }

  const vec = transformSingleSample(
    { radius: 19.0, texture: 26.0, concavity: 0.19 },
    { ...prep.pipeline, cancerTypeId: 1, datasetId: 1 }
  );
  assert.equal(vec.length, 3);
});

test('Unsupervised K-Means and PCA return valid cluster structure and metrics', () => {
  const matrix: number[][] = [];
  for (let i = 0; i < 20; i++) matrix.push([0 + i * 0.05, 0 + i * 0.04, 1]);
  for (let i = 0; i < 20; i++) matrix.push([8 + i * 0.05, 8 + i * 0.04, 9]);

  const res = runUnsupervisedAnalysis(matrix, 'kmeans', { nClusters: 2, scaleFeatures: true });
  assert.equal(res.nClusters, 2);
  assert.equal(res.pcaPoints.length, 40);
  assert.ok(res.silhouetteScore !== null && res.silhouetteScore > 0.5);
  assert.ok(res.explainedVarianceRatio[0] > 0.5);
});

test('Q-learning simulation improves average episode reward over training', () => {
  const res = runQLearningSimulation({ episodes: 160, learningRate: 0.2, discountFactor: 0.9, seed: 42 });
  assert.equal(res.episodeMetrics.length, 160);
  assert.equal(res.qTable.length, 5);
  assert.ok(res.finalAvgReward > res.initialAvgReward);
});

test('Medical report parser extracts biomarkers from TXT and CSV reports', async () => {
  const txt = 'Patient Report\nAge: 63\nSmoking: Yes\nCoughing: Yes\nradius_mean: 19.4\n';
  const kv = extractKeyValuesFromText(txt);
  assert.equal(kv.AGE, 63);
  assert.equal(kv.SMOKING, '2');
  assert.equal(kv.radius_mean, 19.4);

  const csvReport = 'radius_mean,texture_mean,diagnosis\n18.2,22.4,M\n';
  const parsed = await parseMedicalReportBuffer('lab_report.csv', Buffer.from(csvReport, 'utf-8'));
  assert.equal(parsed.extractedFeatures.radius_mean, 18.2);
  assert.equal(parsed.extractedFeatures.diagnosis, undefined);
});

test('Screening feature mapper and trained models distinguish high-risk vs low-risk across datasets', async () => {
  const fs = await import('node:fs');
  const { ensureStarterFileOnDisk } = await import('../data/starterDatasets');
  const { predictProbaArtifact, predictClassesFromProbs } = await import('./supervised');
  const {
    buildSampleMedicalReport,
    interpretScreeningVerdict,
    mapScreeningInputToFeatures,
    SCREENING_STARTER_KEY_MAP,
  } = await import('./screening');

  for (const slug of ['breast-cancer', 'lung-cancer', 'cervical-cancer'] as const) {
    const key = SCREENING_STARTER_KEY_MAP[slug];
    const { meta, filePath } = ensureStarterFileOnDisk(key);
    const { headers, rows } = parseCsvText(fs.readFileSync(filePath, 'utf-8'));
    const featureCols = headers.filter((h) => h !== meta.defaultTarget);
    const { trainRows, testRows } = stratifiedSplitRaw(rows, meta.defaultTarget, 0.2, 42);
    const prep = fitAndTransformTrainTest(trainRows, testRows, featureCols, meta.defaultTarget, 'median', true);
    const { artifact } = trainSupervisedModel(
      'logistic_regression',
      prep.XTrain,
      prep.yTrain,
      prep.XTest,
      prep.yTest,
      prep.pipeline.featureNames,
      prep.pipeline.classLabels,
      42
    );
    const fullPipeline = { ...prep.pipeline, cancerTypeId: 1, datasetId: 1 };

    for (const profile of ['high', 'low'] as const) {
      const sample = buildSampleMedicalReport(slug, profile);
      const parsed = await parseMedicalReportBuffer(sample.filename, Buffer.from(sample.content, 'utf-8'));
      const answers =
        profile === 'high'
          ? {
              age: 66,
              gender: 'M' as const,
              smoking: true,
              coughing: true,
              shortnessOfBreath: true,
              fatigue: true,
              chestPain: true,
              wheezing: true,
              chronicDisease: true,
              breastLump: true,
              skinDimpling: true,
              priorAbnormalImaging: true,
              stdsHistory: true,
              hpvPositive: true,
              abnormalPapOrCin: true,
            }
          : {
              age: 35,
              gender: 'F' as const,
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
              stdsHistory: false,
              hpvPositive: false,
              abnormalPapOrCin: false,
            };

      const mapped = mapScreeningInputToFeatures({
        cancerSlug: slug,
        featureNames: fullPipeline.featureNames,
        imputationValues: fullPipeline.imputationValues,
        answers,
        reportFeatures: parsed.extractedFeatures,
      });
      const vec = transformSingleSample(mapped.features, fullPipeline);
      const probs = predictProbaArtifact(artifact, [vec])[0];
      const predIdx = predictClassesFromProbs([probs])[0];
      const predictedClass = artifact.classLabels[predIdx];
      const classProbs = artifact.classLabels.map((label, idx) => ({
        label,
        probability: Number((probs[idx] * 100).toFixed(2)),
      }));
      const verdict = interpretScreeningVerdict(slug, predictedClass, classProbs);
      assert.equal(
        verdict.hasCancerPattern,
        profile === 'high',
        `${slug} (${profile}) expected hasCancerPattern=${profile === 'high'}, got ${verdict.hasCancerPattern} (probs=${JSON.stringify(classProbs)})`
      );
    }
  }
});
