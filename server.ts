import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { createServer as createViteServer } from 'vite';
import { DATASETS_DIR, MODELS_DIR, getDb } from './server/db/sqlite';
import { ensureStarterFileOnDisk, STARTER_CATALOG, StarterDatasetMeta } from './server/data/starterDatasets';
import {
  PreprocessingPipeline,
  cleanDatasetRows,
  fitAndTransformTrainTest,
  isMissingValue,
  parseCsvText,
  profileDataset,
  stratifiedSplitRaw,
  transformSingleSample,
} from './server/ml/preprocessing';
import {
  SUPERVISED_ALGORITHMS,
  SupervisedAlgorithm,
  TrainedModelArtifact,
  explainSinglePrediction,
  predictClassesFromProbs,
  predictProbaArtifact,
  trainSupervisedModel,
} from './server/ml/supervised';
import { UnsupervisedAlgorithm, runUnsupervisedAnalysis } from './server/ml/unsupervised';
import { runQLearningSimulation } from './server/ml/reinforcement';
import { parseMedicalReportBuffer } from './server/ml/reportParser';
import {
  SCREENING_STARTER_KEY_MAP,
  ScreeningQuestionnaireAnswers,
  buildSampleMedicalReport,
  humanizeFeatureName,
  interpretScreeningVerdict,
  isSupportedScreeningSlug,
  mapScreeningInputToFeatures,
} from './server/ml/screening';

const app = express();
app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

function assertInsideDir(baseDir: string, targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Access denied: invalid file path boundary.');
  }
  return resolved;
}

function loadDatasetCsv(filePath: string): { headers: string[]; rows: Record<string, string>[] } {
  const safePath = assertInsideDir(DATASETS_DIR, filePath);
  if (!fs.existsSync(safePath)) {
    throw new Error('Dataset file not found on disk.');
  }
  const text = fs.readFileSync(safePath, 'utf-8');
  return parseCsvText(text);
}

function rowsToCsv(headers: string[], rows: Record<string, string>[]): string {
  const escape = (val: string) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(escape).join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escape(r[h] ?? '')).join(','));
  }
  return lines.join('\n');
}

function registerDatasetInDb(params: {
  cancerTypeId: number;
  name: string;
  filename: string;
  filePath: string;
  sourceName: string;
  sourceUrl: string;
  licenseInfo: string;
  headers: string[];
  rows: Record<string, string>[];
}) {
  const db = getDb();
  const profile = profileDataset(params.headers, params.rows);

  const info = db
    .prepare(
      `INSERT INTO datasets (
        cancer_type_id, name, filename, file_path, source_name, source_url, license_info,
        row_count, column_count, missing_count, duplicate_count, columns_json, stats_json, is_cleaned
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      params.cancerTypeId,
      params.name,
      params.filename,
      params.filePath,
      params.sourceName,
      params.sourceUrl,
      params.licenseInfo,
      profile.rowCount,
      profile.columnCount,
      profile.totalMissing,
      profile.duplicateCount,
      JSON.stringify(params.headers),
      JSON.stringify(profile)
    );

  return { id: Number(info.lastInsertRowid), profile };
}

// 1. Health check
app.get('/api/health', (_req: Request, res: Response) => {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM cancer_categories').get() as { c: number }).c;
  res.json({
    status: 'ok',
    engine: 'Lightweight Tabular ML & SQLite Engine',
    cancerCategories: count,
    timestamp: new Date().toISOString(),
  });
});

// 2. Cancer categories with live availability, training & prediction status
app.get('/api/cancer-types', (_req: Request, res: Response) => {
  const db = getDb();
  const categories = db.prepare('SELECT * FROM cancer_categories ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  const datasetCounts = db
    .prepare('SELECT cancer_type_id, COUNT(*) as count FROM datasets GROUP BY cancer_type_id')
    .all() as Array<{ cancer_type_id: number; count: number }>;
  const modelCounts = db
    .prepare('SELECT cancer_type_id, COUNT(*) as count FROM trained_models GROUP BY cancer_type_id')
    .all() as Array<{ cancer_type_id: number; count: number }>;
  const bestAccuracies = db
    .prepare(
      `SELECT tm.cancer_type_id, MAX(me.accuracy) as best_accuracy
       FROM trained_models tm
       JOIN model_evaluation me ON me.model_id = tm.id
       GROUP BY tm.cancer_type_id`
    )
    .all() as Array<{ cancer_type_id: number; best_accuracy: number }>;

  const dsMap = new Map(datasetCounts.map((d) => [d.cancer_type_id, d.count]));
  const mMap = new Map(modelCounts.map((m) => [m.cancer_type_id, m.count]));
  const accMap = new Map(bestAccuracies.map((a) => [a.cancer_type_id, a.best_accuracy]));

  const enriched = categories.map((cat) => {
    const id = Number(cat.id);
    const datasetCount = dsMap.get(id) || 0;
    const trainedModelCount = mMap.get(id) || 0;
    const predictionAvailable = datasetCount > 0 && trainedModelCount > 0;
    return {
      ...cat,
      dataset_count: datasetCount,
      dataset_available: datasetCount > 0,
      trained_model_count: trainedModelCount,
      training_status: trainedModelCount > 0 ? 'Trained' : datasetCount > 0 ? 'Dataset Ready' : 'No Dataset',
      evaluation_status: trainedModelCount > 0 ? 'Evaluated' : 'Not Evaluated',
      prediction_available: predictionAvailable,
      best_accuracy: accMap.get(id) ?? null,
      available_algorithms: SUPERVISED_ALGORITHMS.map((a) => a.label),
    };
  });

  res.json({ categories: enriched });
});

// 3. Starter dataset catalog
app.get('/api/datasets/starter-catalog', (_req: Request, res: Response) => {
  const db = getDb();
  const existing = db.prepare('SELECT filename FROM datasets').all() as Array<{ filename: string }>;
  const importedFiles = new Set(existing.map((e) => e.filename));
  res.json({
    catalog: STARTER_CATALOG.map((item) => ({
      ...item,
      alreadyImported: importedFiles.has(item.filename),
    })),
  });
});

// 4. Import a starter dataset on demand (never loads all simultaneously)
app.post('/api/datasets/import-starter', (req: Request, res: Response) => {
  try {
    const { key } = req.body as { key?: StarterDatasetMeta['key'] };
    if (!key) {
      res.status(400).json({ error: 'Starter dataset key is required.' });
      return;
    }

    const db = getDb();
    const { meta, filePath } = ensureStarterFileOnDisk(key);
    const category = db
      .prepare('SELECT id, name FROM cancer_categories WHERE slug = ?')
      .get(meta.cancerSlug) as { id: number; name: string } | undefined;

    if (!category) {
      res.status(404).json({ error: `Cancer category "${meta.cancerSlug}" not found.` });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM datasets WHERE cancer_type_id = ? AND filename = ?')
      .get(category.id, meta.filename) as { id: number } | undefined;

    if (existing) {
      res.json({ message: 'Dataset already imported.', datasetId: existing.id, alreadyImported: true });
      return;
    }

    const { headers, rows } = loadDatasetCsv(filePath);
    const { id, profile } = registerDatasetInDb({
      cancerTypeId: category.id,
      name: meta.displayName,
      filename: meta.filename,
      filePath,
      sourceName: meta.sourceName,
      sourceUrl: meta.sourceUrl,
      licenseInfo: meta.licenseInfo,
      headers,
      rows,
    });

    res.status(201).json({
      message: `Imported ${meta.displayName} successfully.`,
      datasetId: id,
      profile,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 5. List all imported datasets
app.get('/api/datasets', (req: Request, res: Response) => {
  const db = getDb();
  const cancerTypeId = req.query.cancerTypeId ? Number(req.query.cancerTypeId) : null;
  const rows = cancerTypeId
    ? db
        .prepare(
          `SELECT d.*, cc.name as cancer_type_name, cc.slug as cancer_type_slug
           FROM datasets d
           JOIN cancer_categories cc ON cc.id = d.cancer_type_id
           WHERE d.cancer_type_id = ?
           ORDER BY d.created_at DESC`
        )
        .all(cancerTypeId)
    : db
        .prepare(
          `SELECT d.*, cc.name as cancer_type_name, cc.slug as cancer_type_slug
           FROM datasets d
           JOIN cancer_categories cc ON cc.id = d.cancer_type_id
           ORDER BY d.created_at DESC`
        )
        .all();

  const datasets = (rows as Array<Record<string, unknown>>).map((r) => ({
    ...r,
    columns: JSON.parse(String(r.columns_json)),
    stats: JSON.parse(String(r.stats_json)),
  }));
  res.json({ datasets });
});

// 6. Upload CSV or Excel dataset
app.post('/api/datasets/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    const cancerTypeId = Number(req.body.cancerTypeId);
    const datasetName = String(req.body.name || '').trim();
    const sourceName = String(req.body.sourceName || 'User Uploaded Dataset').trim();
    const sourceUrl = String(req.body.sourceUrl || 'https://archive.ics.uci.edu/').trim();
    const licenseInfo = String(req.body.licenseInfo || 'Research / Academic Use').trim();

    if (!file) {
      res.status(400).json({ error: 'Please select a CSV or Excel (.xlsx) file to upload.' });
      return;
    }
    if (!Number.isFinite(cancerTypeId) || cancerTypeId <= 0) {
      res.status(400).json({ error: 'Valid cancer category is required.' });
      return;
    }

    const db = getDb();
    const category = db.prepare('SELECT id, name FROM cancer_categories WHERE id = ?').get(cancerTypeId) as
      | { id: number; name: string }
      | undefined;
    if (!category) {
      res.status(404).json({ error: 'Cancer category not found.' });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.csv', '.xlsx'].includes(ext)) {
      res.status(400).json({ error: 'Only .csv and .xlsx files are supported.' });
      return;
    }

    let headers: string[] = [];
    let rows: Record<string, string>[] = [];

    if (ext === '.csv') {
      const parsed = parseCsvText(file.buffer.toString('utf-8'));
      headers = parsed.headers;
      rows = parsed.rows;
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        res.status(400).json({ error: 'Uploaded Excel workbook has no worksheets.' });
        return;
      }
      const rawRows: string[][] = [];
      sheet.eachRow((row) => {
        const vals = (row.values as unknown[]).slice(1).map((v) => (v === null || v === undefined ? '' : String(v).trim()));
        rawRows.push(vals);
      });
      if (rawRows.length < 2) {
        res.status(400).json({ error: 'Excel sheet must contain a header row and at least 1 data row.' });
        return;
      }
      headers = rawRows[0].map((h, i) => h || `col_${i}`);
      rows = rawRows.slice(1).map((vals) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = vals[i] ?? '';
        });
        return obj;
      });
    }

    if (headers.length < 2 || rows.length < 10) {
      res.status(400).json({ error: 'Dataset must have at least 2 columns and 10 rows.' });
      return;
    }

    const safeBase = sanitizeFilename(path.basename(file.originalname, ext));
    const storedFilename = `${safeBase}_${Date.now()}.csv`;
    const storedPath = assertInsideDir(DATASETS_DIR, path.join(DATASETS_DIR, storedFilename));
    fs.writeFileSync(storedPath, rowsToCsv(headers, rows), 'utf-8');

    const { id, profile } = registerDatasetInDb({
      cancerTypeId,
      name: datasetName || path.basename(file.originalname, ext),
      filename: storedFilename,
      filePath: storedPath,
      sourceName,
      sourceUrl,
      licenseInfo,
      headers,
      rows,
    });

    res.status(201).json({
      message: 'Dataset uploaded and profiled successfully.',
      datasetId: id,
      profile,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 7. Paginated dataset preview
app.get('/api/datasets/:id/preview', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));

    const db = getDb();
    const ds = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const { headers, rows } = loadDatasetCsv(String(ds.file_path));
    const start = (page - 1) * pageSize;
    const pagedRows = rows.slice(start, start + pageSize);

    res.json({
      datasetId: id,
      name: ds.name,
      headers,
      rows: pagedRows,
      page,
      pageSize,
      totalRows: rows.length,
      totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 8. Dataset statistics
app.get('/api/datasets/:id/statistics', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const ds = db
      .prepare(
        `SELECT d.*, cc.name as cancer_type_name
         FROM datasets d
         JOIN cancer_categories cc ON cc.id = d.cancer_type_id
         WHERE d.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;

    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    res.json({
      dataset: {
        ...ds,
        columns: JSON.parse(String(ds.columns_json)),
        stats: JSON.parse(String(ds.stats_json)),
      },
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 9. Clean dataset (missing values + duplicates)
app.post('/api/datasets/:id/clean', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { dropDuplicates = true, missingStrategy = 'median' } = req.body as {
      dropDuplicates?: boolean;
      missingStrategy?: 'mean' | 'median' | 'mode' | 'drop';
    };

    const db = getDb();
    const ds = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const { headers, rows } = loadDatasetCsv(String(ds.file_path));
    const cleaned = cleanDatasetRows(headers, rows, { dropDuplicates, missingStrategy });
    const safePath = assertInsideDir(DATASETS_DIR, String(ds.file_path));
    fs.writeFileSync(safePath, rowsToCsv(headers, cleaned.rows), 'utf-8');

    const profile = profileDataset(headers, cleaned.rows);
    db.prepare(
      `UPDATE datasets
       SET row_count = ?, missing_count = ?, duplicate_count = ?, stats_json = ?, is_cleaned = 1
       WHERE id = ?`
    ).run(profile.rowCount, profile.totalMissing, profile.duplicateCount, JSON.stringify(profile), id);

    res.json({
      message: 'Dataset cleaned and re-profiled.',
      removedDuplicates: cleaned.removedDuplicates,
      imputedCells: cleaned.imputedCells,
      droppedRows: cleaned.droppedRows,
      profile,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 10. Download processed CSV
app.get('/api/datasets/:id/download', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const ds = db.prepare('SELECT filename, file_path FROM datasets WHERE id = ?').get(id) as
      | { filename: string; file_path: string }
      | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const safePath = assertInsideDir(DATASETS_DIR, ds.file_path);
    res.download(safePath, sanitizeFilename(ds.filename));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 11. Delete dataset
app.delete('/api/datasets/:id', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const ds = db.prepare('SELECT id FROM datasets WHERE id = ?').get(id) as { id: number } | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    db.prepare('DELETE FROM datasets WHERE id = ?').run(id);
    res.json({ message: 'Dataset deleted.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 12. Train supervised model (leak-free split -> fit preprocessing on train -> train -> evaluate -> persist)
app.post('/api/models/train', (req: Request, res: Response) => {
  try {
    const {
      datasetId,
      algorithm,
      targetColumn,
      featureColumns,
      testSize = 0.2,
      randomSeed = 42,
      missingStrategy = 'median',
      scaleFeatures = true,
      modelName,
    } = req.body as {
      datasetId: number;
      algorithm: SupervisedAlgorithm;
      targetColumn: string;
      featureColumns: string[];
      testSize?: number;
      randomSeed?: number;
      missingStrategy?: 'mean' | 'median' | 'mode' | 'drop';
      scaleFeatures?: boolean;
      modelName?: string;
    };

    if (!datasetId || !algorithm || !targetColumn || !Array.isArray(featureColumns) || featureColumns.length === 0) {
      res.status(400).json({ error: 'datasetId, algorithm, targetColumn, and featureColumns are required.' });
      return;
    }

    const validAlgos = SUPERVISED_ALGORITHMS.map((a) => a.id);
    if (!validAlgos.includes(algorithm)) {
      res.status(400).json({ error: `Unsupported algorithm: ${algorithm}` });
      return;
    }

    const db = getDb();
    const ds = db.prepare('SELECT * FROM datasets WHERE id = ?').get(datasetId) as Record<string, unknown> | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Selected dataset not found.' });
      return;
    }

    const { headers, rows } = loadDatasetCsv(String(ds.file_path));
    if (!headers.includes(targetColumn)) {
      res.status(400).json({ error: `Target column "${targetColumn}" does not exist in dataset.` });
      return;
    }

    const cleanFeatures = featureColumns.filter((f) => f !== targetColumn && headers.includes(f));
    if (cleanFeatures.length === 0) {
      res.status(400).json({ error: 'At least one valid input feature column is required.' });
      return;
    }

    const boundedTestSize = Math.min(0.4, Math.max(0.1, Number(testSize)));
    const { trainRows, testRows } = stratifiedSplitRaw(rows, targetColumn, boundedTestSize, Number(randomSeed));

    const prep = fitAndTransformTrainTest(
      trainRows,
      testRows,
      cleanFeatures,
      targetColumn,
      missingStrategy,
      Boolean(scaleFeatures)
    );

    const { artifact, metrics } = trainSupervisedModel(
      algorithm,
      prep.XTrain,
      prep.yTrain,
      prep.XTest,
      prep.yTest,
      prep.pipeline.featureNames,
      prep.pipeline.classLabels,
      Number(randomSeed)
    );

    const algoMeta = SUPERVISED_ALGORITHMS.find((a) => a.id === algorithm)!;
    const finalName = modelName?.trim() || `${algoMeta.label} (${String(ds.name)})`;
    const stamp = Date.now();
    const cancerTypeId = Number(ds.cancer_type_id);

    const artifactFilename = sanitizeFilename(`model_c${cancerTypeId}_${algorithm}_${stamp}.json`);
    const pipelineFilename = sanitizeFilename(`pipeline_c${cancerTypeId}_${algorithm}_${stamp}.json`);
    const artifactPath = assertInsideDir(MODELS_DIR, path.join(MODELS_DIR, artifactFilename));
    const pipelinePath = assertInsideDir(MODELS_DIR, path.join(MODELS_DIR, pipelineFilename));

    const fullPipeline: PreprocessingPipeline = {
      ...prep.pipeline,
      cancerTypeId,
      datasetId,
    };

    fs.writeFileSync(artifactPath, JSON.stringify(artifact), 'utf-8');
    fs.writeFileSync(pipelinePath, JSON.stringify(fullPipeline), 'utf-8');

    const insertModel = db.prepare(`
      INSERT INTO trained_models (
        cancer_type_id, dataset_id, name, algorithm, target_column, feature_columns_json,
        class_labels_json, artifact_path, pipeline_path, test_size, random_seed, scaling_enabled, missing_strategy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const modelRes = insertModel.run(
      cancerTypeId,
      datasetId,
      finalName,
      algorithm,
      targetColumn,
      JSON.stringify(cleanFeatures),
      JSON.stringify(prep.pipeline.classLabels),
      artifactPath,
      pipelinePath,
      boundedTestSize,
      Number(randomSeed),
      scaleFeatures ? 1 : 0,
      missingStrategy
    );
    const modelId = Number(modelRes.lastInsertRowid);

    db.prepare(`
      INSERT INTO model_evaluation (
        model_id, accuracy, precision_score, recall_score, f1_score, roc_auc,
        confusion_matrix_json, classification_report_json, feature_importances_json,
        training_time_ms, train_samples, test_samples, false_positives, false_negatives
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      modelId,
      metrics.accuracy,
      metrics.precision,
      metrics.recall,
      metrics.f1Score,
      metrics.rocAuc,
      JSON.stringify(metrics.confusionMatrix),
      JSON.stringify(metrics.classificationReport),
      JSON.stringify(artifact.featureImportances),
      metrics.trainingTimeMs,
      metrics.trainSamples,
      metrics.testSamples,
      metrics.falsePositives,
      metrics.falseNegatives
    );

    res.status(201).json({
      message: `${algoMeta.label} trained and evaluated successfully.`,
      modelId,
      name: finalName,
      algorithm,
      metrics,
      featureImportances: artifact.featureImportances,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 13. List trained models
app.get('/api/models', (req: Request, res: Response) => {
  const db = getDb();
  const cancerTypeId = req.query.cancerTypeId ? Number(req.query.cancerTypeId) : null;
  const sql = `
    SELECT tm.*, cc.name as cancer_type_name, cc.slug as cancer_type_slug,
           d.name as dataset_name,
           me.accuracy, me.precision_score, me.recall_score, me.f1_score, me.roc_auc,
           me.confusion_matrix_json, me.classification_report_json, me.feature_importances_json,
           me.training_time_ms, me.train_samples, me.test_samples, me.false_positives, me.false_negatives
    FROM trained_models tm
    JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
    JOIN datasets d ON d.id = tm.dataset_id
    JOIN model_evaluation me ON me.model_id = tm.id
    ${cancerTypeId ? 'WHERE tm.cancer_type_id = ?' : ''}
    ORDER BY tm.created_at DESC, tm.id DESC
  `;
  const rows = (cancerTypeId ? db.prepare(sql).all(cancerTypeId) : db.prepare(sql).all()) as Array<
    Record<string, unknown>
  >;

  const models = rows.map((r) => {
    const pipelineSafePath = assertInsideDir(MODELS_DIR, String(r.pipeline_path));
    let featureStats = {};
    if (fs.existsSync(pipelineSafePath)) {
      const p = JSON.parse(fs.readFileSync(pipelineSafePath, 'utf-8')) as PreprocessingPipeline;
      featureStats = p.featureStats;
    }
    return {
      ...r,
      feature_columns: JSON.parse(String(r.feature_columns_json)),
      class_labels: JSON.parse(String(r.class_labels_json)),
      confusion_matrix: JSON.parse(String(r.confusion_matrix_json)),
      classification_report: JSON.parse(String(r.classification_report_json)),
      feature_importances: JSON.parse(String(r.feature_importances_json)),
      feature_stats: featureStats,
    };
  });

  res.json({ models });
});

// 14. Compare trained models (existing trained models)
app.get('/api/models/compare', (req: Request, res: Response) => {
  const db = getDb();
  const cancerTypeId = req.query.cancerTypeId ? Number(req.query.cancerTypeId) : null;
  const sql = `
    SELECT tm.id, tm.name, tm.algorithm, tm.cancer_type_id, tm.dataset_id, tm.test_size, tm.random_seed, tm.created_at,
           cc.name as cancer_type_name, d.name as dataset_name,
           me.accuracy, me.precision_score, me.recall_score, me.f1_score, me.roc_auc, me.training_time_ms,
           me.train_samples, me.test_samples, me.false_positives, me.false_negatives
    FROM trained_models tm
    JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
    JOIN datasets d ON d.id = tm.dataset_id
    JOIN model_evaluation me ON me.model_id = tm.id
    ${cancerTypeId ? 'WHERE tm.cancer_type_id = ?' : ''}
    ORDER BY me.accuracy DESC
  `;
  const rows = cancerTypeId ? db.prepare(sql).all(cancerTypeId) : db.prepare(sql).all();
  res.json({ comparisons: rows });
});

// 15. Fair comparison across all 5 algorithms on the exact same stratified test split
app.post('/api/models/compare-fair', (req: Request, res: Response) => {
  try {
    const {
      datasetId,
      targetColumn,
      featureColumns,
      testSize = 0.2,
      randomSeed = 42,
      missingStrategy = 'median',
      scaleFeatures = true,
    } = req.body as {
      datasetId: number;
      targetColumn: string;
      featureColumns: string[];
      testSize?: number;
      randomSeed?: number;
      missingStrategy?: 'mean' | 'median' | 'mode' | 'drop';
      scaleFeatures?: boolean;
    };

    const db = getDb();
    const ds = db.prepare('SELECT * FROM datasets WHERE id = ?').get(datasetId) as Record<string, unknown> | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const { headers, rows } = loadDatasetCsv(String(ds.file_path));
    const cleanFeatures = (featureColumns || []).filter((f) => f !== targetColumn && headers.includes(f));
    if (!headers.includes(targetColumn) || cleanFeatures.length === 0) {
      res.status(400).json({ error: 'Valid targetColumn and featureColumns are required.' });
      return;
    }

    const boundedTestSize = Math.min(0.4, Math.max(0.1, Number(testSize)));
    const { trainRows, testRows } = stratifiedSplitRaw(rows, targetColumn, boundedTestSize, Number(randomSeed));
    const prep = fitAndTransformTrainTest(
      trainRows,
      testRows,
      cleanFeatures,
      targetColumn,
      missingStrategy,
      Boolean(scaleFeatures)
    );

    const results = SUPERVISED_ALGORITHMS.map((algo) => {
      const { metrics } = trainSupervisedModel(
        algo.id,
        prep.XTrain,
        prep.yTrain,
        prep.XTest,
        prep.yTest,
        prep.pipeline.featureNames,
        prep.pipeline.classLabels,
        Number(randomSeed)
      );
      return {
        algorithm: algo.id,
        label: algo.label,
        accuracy: metrics.accuracy,
        precision: metrics.precision,
        recall: metrics.recall,
        f1Score: metrics.f1Score,
        rocAuc: metrics.rocAuc,
        trainingTimeMs: metrics.trainingTimeMs,
        trainSamples: metrics.trainSamples,
        testSamples: metrics.testSamples,
        confusionMatrix: metrics.confusionMatrix,
        classLabels: metrics.classLabels,
      };
    });

    res.json({
      datasetName: ds.name,
      targetColumn,
      testSize: boundedTestSize,
      randomSeed: Number(randomSeed),
      results,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 16. Evaluation details for a specific model
app.get('/api/model/evaluation', (req: Request, res: Response) => {
  const modelId = Number(req.query.modelId);
  if (!Number.isFinite(modelId) || modelId <= 0) {
    res.status(400).json({ error: 'modelId query parameter is required.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare(
      `SELECT tm.*, cc.name as cancer_type_name, d.name as dataset_name,
              me.accuracy, me.precision_score, me.recall_score, me.f1_score, me.roc_auc,
              me.confusion_matrix_json, me.classification_report_json, me.feature_importances_json,
              me.training_time_ms, me.train_samples, me.test_samples, me.false_positives, me.false_negatives
       FROM trained_models tm
       JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
       JOIN datasets d ON d.id = tm.dataset_id
       JOIN model_evaluation me ON me.model_id = tm.id
       WHERE tm.id = ?`
    )
    .get(modelId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Model evaluation not found.' });
    return;
  }

  res.json({
    evaluation: {
      ...row,
      feature_columns: JSON.parse(String(row.feature_columns_json)),
      class_labels: JSON.parse(String(row.class_labels_json)),
      confusion_matrix: JSON.parse(String(row.confusion_matrix_json)),
      classification_report: JSON.parse(String(row.classification_report_json)),
      feature_importances: JSON.parse(String(row.feature_importances_json)),
    },
  });
});

// 17. Experimental prediction endpoint (strictly enforces dataset + trained model existence)
app.post('/api/predict', (req: Request, res: Response) => {
  try {
    const { cancerTypeId, modelId, features } = req.body as {
      cancerTypeId: number;
      modelId: number;
      features: Record<string, string | number>;
    };

    if (!cancerTypeId || !modelId || !features || typeof features !== 'object') {
      res.status(400).json({ error: 'cancerTypeId, modelId, and features object are required.' });
      return;
    }

    const db = getDb();
    const modelRow = db
      .prepare(
        `SELECT tm.*, cc.name as cancer_type_name, me.accuracy, me.f1_score
         FROM trained_models tm
         JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
         JOIN datasets d ON d.id = tm.dataset_id
         JOIN model_evaluation me ON me.model_id = tm.id
         WHERE tm.id = ? AND tm.cancer_type_id = ?`
      )
      .get(modelId, cancerTypeId) as Record<string, unknown> | undefined;

    if (!modelRow) {
      res.status(400).json({
        error: 'Prediction is currently unavailable. Please import a compatible dataset and train the corresponding model.',
      });
      return;
    }

    const artifactPath = assertInsideDir(MODELS_DIR, String(modelRow.artifact_path));
    const pipelinePath = assertInsideDir(MODELS_DIR, String(modelRow.pipeline_path));
    if (!fs.existsSync(artifactPath) || !fs.existsSync(pipelinePath)) {
      res.status(404).json({ error: 'Saved model or preprocessing pipeline file is missing.' });
      return;
    }

    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8')) as TrainedModelArtifact;
    const pipeline = JSON.parse(fs.readFileSync(pipelinePath, 'utf-8')) as PreprocessingPipeline;

    // Validate required features
    for (const feat of pipeline.featureNames) {
      const val = features[feat];
      if (isMissingValue(val)) {
        res.status(400).json({ error: `Feature "${feat}" is required and cannot be empty.` });
        return;
      }
      if (pipeline.featureStats[feat]?.dtype === 'numeric' && !Number.isFinite(Number(val))) {
        res.status(400).json({ error: `Feature "${feat}" must be a valid number.` });
        return;
      }
    }

    const scaledVec = transformSingleSample(features, pipeline);
    const probs = predictProbaArtifact(artifact, [scaledVec])[0];
    const predIdx = predictClassesFromProbs([probs])[0];
    const predictedClass = artifact.classLabels[predIdx];

    const classProbabilities = artifact.classLabels.map((label, idx) => ({
      label,
      probability: Number((probs[idx] * 100).toFixed(2)),
    }));

    const localFactors = explainSinglePrediction(artifact, pipeline, scaledVec);
    const timestamp = new Date().toISOString();

    const insertHist = db.prepare(`
      INSERT INTO prediction_history (
        cancer_type_id, model_id, model_name, algorithm, predicted_class,
        probabilities_json, input_summary_json, evaluation_accuracy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const histRes = insertHist.run(
      cancerTypeId,
      modelId,
      String(modelRow.name),
      String(modelRow.algorithm),
      predictedClass,
      JSON.stringify(classProbabilities),
      JSON.stringify(features),
      Number(modelRow.accuracy)
    );

    res.json({
      predictionId: Number(histRes.lastInsertRowid),
      cancerCategory: modelRow.cancer_type_name,
      modelId,
      modelName: modelRow.name,
      algorithm: modelRow.algorithm,
      predictedClass,
      classProbabilities,
      evaluationAccuracy: Number(modelRow.accuracy),
      evaluationF1Score: Number(modelRow.f1_score),
      localFactors,
      timestamp,
      safetyNote:
        'Experimental research output only. Model probability reflects statistical class likelihood within the training dataset and is not a clinical diagnosis of cancer.',
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// 18. Sample row helper for testing prediction UI cleanly with real dataset rows
app.get('/api/models/:id/sample-input', (req: Request, res: Response) => {
  try {
    const modelId = Number(req.params.id);
    const db = getDb();
    const row = db
      .prepare(
        `SELECT tm.pipeline_path, tm.target_column, d.file_path
         FROM trained_models tm
         JOIN datasets d ON d.id = tm.dataset_id
         WHERE tm.id = ?`
      )
      .get(modelId) as { pipeline_path: string; target_column: string; file_path: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Model not found.' });
      return;
    }

    const pipeline = JSON.parse(fs.readFileSync(assertInsideDir(MODELS_DIR, row.pipeline_path), 'utf-8')) as PreprocessingPipeline;
    const { rows } = loadDatasetCsv(row.file_path);

    const samplesByClass: Record<string, Record<string, string>> = {};
    for (const r of rows) {
      const cls = String(r[row.target_column] || '').trim();
      if (!cls || samplesByClass[cls]) continue;
      const valid = pipeline.featureNames.every((f) => !isMissingValue(r[f]));
      if (valid) {
        const subset: Record<string, string> = {};
        for (const f of pipeline.featureNames) subset[f] = r[f];
        samplesByClass[cls] = subset;
      }
      if (Object.keys(samplesByClass).length >= pipeline.classLabels.length) break;
    }

    res.json({ samplesByClass });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 19. Prediction history
app.get('/api/predictions/history', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ph.*, cc.name as cancer_type_name
       FROM prediction_history ph
       JOIN cancer_categories cc ON cc.id = ph.cancer_type_id
       ORDER BY ph.created_at DESC, ph.id DESC
       LIMIT 200`
    )
    .all() as Array<Record<string, unknown>>;

  const history = rows.map((r) => ({
    ...r,
    probabilities: JSON.parse(String(r.probabilities_json)),
    input_summary: JSON.parse(String(r.input_summary_json)),
  }));
  res.json({ history });
});

// 19b. Guided Screening — downloadable sample medical report (.txt)
app.get('/api/screening/sample-report', (req: Request, res: Response) => {
  const cancerSlugRaw = String(req.query.cancerSlug || 'lung-cancer').trim();
  const profileRaw = String(req.query.profile || 'high').trim();
  if (!isSupportedScreeningSlug(cancerSlugRaw)) {
    res.status(400).json({ error: 'Unsupported screening cancer type.' });
    return;
  }
  const profile = profileRaw === 'low' ? 'low' : 'high';
  const sample = buildSampleMedicalReport(cancerSlugRaw, profile);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(sample.filename)}"`);
  res.send(sample.content);
});

// 19c. Guided Screening — parse uploaded medical report (.csv, .xlsx, .txt, .json, .pdf)
app.post('/api/screening/parse-report', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a medical report file to upload.' });
      return;
    }
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.csv', '.xlsx', '.txt', '.json', '.pdf'].includes(ext)) {
      res.status(400).json({ error: 'Supported report formats are .csv, .xlsx, .txt, .json, and .pdf.' });
      return;
    }
    const parsed = await parseMedicalReportBuffer(sanitizeFilename(file.originalname), file.buffer);
    res.json({ report: parsed });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// 19d. Guided Screening — auto-prepare dataset/model if needed & run real ML assessment
app.post('/api/screening/assess', (req: Request, res: Response) => {
  try {
    const { cancerSlug, answers, reportFeatures } = req.body as {
      cancerSlug?: string;
      answers?: ScreeningQuestionnaireAnswers;
      reportFeatures?: Record<string, string | number>;
    };

    if (!cancerSlug || !isSupportedScreeningSlug(cancerSlug)) {
      res.status(400).json({
        error: 'Guided screening supports Lung Cancer, Breast Cancer, and Cervical Cancer.',
      });
      return;
    }

    const db = getDb();
    const category = db
      .prepare('SELECT id, name, slug FROM cancer_categories WHERE slug = ?')
      .get(cancerSlug) as { id: number; name: string; slug: string } | undefined;

    if (!category) {
      res.status(404).json({ error: 'Selected cancer category not found.' });
      return;
    }

    // Prefer calibrated logistic_regression for guided screening if trained, else any existing model for category
    let modelRow = db
      .prepare(
        `SELECT tm.*, me.accuracy, me.f1_score
         FROM trained_models tm
         JOIN datasets d ON d.id = tm.dataset_id
         JOIN model_evaluation me ON me.model_id = tm.id
         WHERE tm.cancer_type_id = ?
         ORDER BY CASE WHEN tm.algorithm = 'logistic_regression' THEN 0 ELSE 1 END, me.accuracy DESC, tm.id DESC
         LIMIT 1`
      )
      .get(category.id) as Record<string, unknown> | undefined;

    // Auto-import starter dataset & train calibrated Logistic Regression model on first screening for this cancer type
    if (!modelRow) {
      const starterKey = SCREENING_STARTER_KEY_MAP[cancerSlug];
      const { meta, filePath } = ensureStarterFileOnDisk(starterKey);
      let dsRow = db
        .prepare('SELECT id FROM datasets WHERE cancer_type_id = ? AND filename = ?')
        .get(category.id, meta.filename) as { id: number } | undefined;

      if (!dsRow) {
        const { headers, rows } = loadDatasetCsv(filePath);
        const reg = registerDatasetInDb({
          cancerTypeId: category.id,
          name: meta.displayName,
          filename: meta.filename,
          filePath,
          sourceName: meta.sourceName,
          sourceUrl: meta.sourceUrl,
          licenseInfo: meta.licenseInfo,
          headers,
          rows,
        });
        dsRow = { id: reg.id };
      }

      const { headers, rows } = loadDatasetCsv(filePath);
      const targetColumn = meta.defaultTarget;
      const featureColumns = headers.filter((h) => h !== targetColumn);
      const { trainRows, testRows } = stratifiedSplitRaw(rows, targetColumn, 0.2, 42);
      const prep = fitAndTransformTrainTest(trainRows, testRows, featureColumns, targetColumn, 'median', true);

      const algo: SupervisedAlgorithm = 'logistic_regression';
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

      const stamp = Date.now();
      const artifactPath = assertInsideDir(
        MODELS_DIR,
        path.join(MODELS_DIR, sanitizeFilename(`model_c${category.id}_${algo}_${stamp}.json`))
      );
      const pipelinePath = assertInsideDir(
        MODELS_DIR,
        path.join(MODELS_DIR, sanitizeFilename(`pipeline_c${category.id}_${algo}_${stamp}.json`))
      );
      const fullPipeline: PreprocessingPipeline = {
        ...prep.pipeline,
        cancerTypeId: category.id,
        datasetId: dsRow.id,
      };
      fs.writeFileSync(artifactPath, JSON.stringify(artifact), 'utf-8');
      fs.writeFileSync(pipelinePath, JSON.stringify(fullPipeline), 'utf-8');

      const finalName = `Logistic Regression (${meta.displayName})`;
      const modelRes = db
        .prepare(
          `INSERT INTO trained_models (
            cancer_type_id, dataset_id, name, algorithm, target_column, feature_columns_json,
            class_labels_json, artifact_path, pipeline_path, test_size, random_seed, scaling_enabled, missing_strategy
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          category.id,
          dsRow.id,
          finalName,
          algo,
          targetColumn,
          JSON.stringify(featureColumns),
          JSON.stringify(prep.pipeline.classLabels),
          artifactPath,
          pipelinePath,
          0.2,
          42,
          1,
          'median'
        );
      const newModelId = Number(modelRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO model_evaluation (
          model_id, accuracy, precision_score, recall_score, f1_score, roc_auc,
          confusion_matrix_json, classification_report_json, feature_importances_json,
          training_time_ms, train_samples, test_samples, false_positives, false_negatives
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newModelId,
        metrics.accuracy,
        metrics.precision,
        metrics.recall,
        metrics.f1Score,
        metrics.rocAuc,
        JSON.stringify(metrics.confusionMatrix),
        JSON.stringify(metrics.classificationReport),
        JSON.stringify(artifact.featureImportances),
        metrics.trainingTimeMs,
        metrics.trainSamples,
        metrics.testSamples,
        metrics.falsePositives,
        metrics.falseNegatives
      );

      modelRow = db
        .prepare(
          `SELECT tm.*, me.accuracy, me.f1_score
           FROM trained_models tm
           JOIN model_evaluation me ON me.model_id = tm.id
           WHERE tm.id = ?`
        )
        .get(newModelId) as Record<string, unknown>;
    }

    const artifactPath = assertInsideDir(MODELS_DIR, String(modelRow.artifact_path));
    const pipelinePath = assertInsideDir(MODELS_DIR, String(modelRow.pipeline_path));
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8')) as TrainedModelArtifact;
    const pipeline = JSON.parse(fs.readFileSync(pipelinePath, 'utf-8')) as PreprocessingPipeline;

    const mapped = mapScreeningInputToFeatures({
      cancerSlug,
      featureNames: pipeline.featureNames,
      imputationValues: pipeline.imputationValues,
      answers: answers || {},
      reportFeatures: reportFeatures || {},
    });

    const scaledVec = transformSingleSample(mapped.features, pipeline);
    const probs = predictProbaArtifact(artifact, [scaledVec])[0];
    const predIdx = predictClassesFromProbs([probs])[0];
    const predictedClass = artifact.classLabels[predIdx];
    const classProbabilities = artifact.classLabels.map((label, idx) => ({
      label,
      probability: Number((probs[idx] * 100).toFixed(2)),
    }));

    const formatFriendlyValue = (feat: string, val: string | number | undefined): string => {
      const str = String(val ?? '');
      if (cancerSlug === 'lung-cancer' && feat !== 'AGE' && feat !== 'GENDER') {
        if (str === '2') return 'Yes';
        if (str === '1') return 'No';
      }
      if (
        cancerSlug === 'cervical-cancer' &&
        ['Smokes', 'Hormonal_Contraceptives', 'IUD', 'STDs', 'Dx_Cancer', 'Dx_CIN', 'Dx_HPV'].includes(feat)
      ) {
        if (str === '1') return 'Yes';
        if (str === '0') return 'No';
      }
      return str;
    };

    const localFactors = explainSinglePrediction(artifact, pipeline, scaledVec).map((f) => ({
      ...f,
      label: humanizeFeatureName(f.feature),
      rawValue: formatFriendlyValue(f.feature, mapped.features[f.feature]),
    }));

    const verdict = interpretScreeningVerdict(cancerSlug, predictedClass, classProbabilities);
    const timestamp = new Date().toISOString();

    const histRes = db
      .prepare(
        `INSERT INTO prediction_history (
          cancer_type_id, model_id, model_name, algorithm, predicted_class,
          probabilities_json, input_summary_json, evaluation_accuracy
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        category.id,
        Number(modelRow.id),
        String(modelRow.name),
        String(modelRow.algorithm),
        verdict.hasCancerPattern ? `${predictedClass} (Cancer Pattern)` : `${predictedClass} (No Cancer Pattern)`,
        JSON.stringify(classProbabilities),
        JSON.stringify(mapped.features),
        Number(modelRow.accuracy)
      );

    res.json({
      predictionId: Number(histRes.lastInsertRowid),
      cancerSlug,
      cancerCategory: category.name,
      hasCancerPattern: verdict.hasCancerPattern,
      verdictTitle: verdict.verdictTitle,
      verdictAnswer: verdict.verdictAnswer,
      verdictSummary: verdict.verdictSummary,
      positiveProbability: verdict.positiveProbability,
      predictedClass,
      classProbabilities,
      modelName: String(modelRow.name),
      algorithm: String(modelRow.algorithm),
      modelAccuracy: Number(modelRow.accuracy),
      sources: {
        fromReportCount: mapped.fromReportCount,
        fromAnswersCount: mapped.fromAnswersCount,
        fromBaselineCount: mapped.fromBaselineCount,
      },
      keyFactors: localFactors,
      timestamp,
      safetyNote:
        'Experimental research screening tool only. This prediction reflects statistical similarity to a public reference dataset and is not a medical diagnosis. Please consult a qualified doctor or oncologist.',
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// 20. Unsupervised clustering & PCA
app.post('/api/unsupervised/cluster', (req: Request, res: Response) => {
  try {
    const {
      datasetId,
      algorithm = 'kmeans',
      featureColumns,
      labelColumn,
      nClusters = 3,
      eps = 2.4,
      minSamples = 5,
      scaleFeatures = true,
    } = req.body as {
      datasetId: number;
      algorithm: UnsupervisedAlgorithm;
      featureColumns: string[];
      labelColumn?: string;
      nClusters?: number;
      eps?: number;
      minSamples?: number;
      scaleFeatures?: boolean;
    };

    if (!datasetId || !Array.isArray(featureColumns) || featureColumns.length < 2) {
      res.status(400).json({ error: 'Select a dataset and at least 2 numeric features for clustering/PCA.' });
      return;
    }

    const db = getDb();
    const ds = db.prepare('SELECT * FROM datasets WHERE id = ?').get(datasetId) as Record<string, unknown> | undefined;
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const { headers, rows } = loadDatasetCsv(String(ds.file_path));
    const validFeats = featureColumns.filter((f) => headers.includes(f));
    if (validFeats.length < 2) {
      res.status(400).json({ error: 'At least 2 valid dataset columns are required.' });
      return;
    }

    // Encode numeric matrix cleanly (impute medians for missing values)
    const clean = cleanDatasetRows(headers, rows, { dropDuplicates: false, missingStrategy: 'median' });
    const profile = profileDataset(headers, clean.rows);
    const colTypes = new Map(profile.columns.map((c) => [c.name, c]));

    const matrix: number[][] = [];
    const labels: string[] = [];

    for (const r of clean.rows) {
      const vec: number[] = [];
      let valid = true;
      for (const f of validFeats) {
        const col = colTypes.get(f);
        if (col?.dtype === 'numeric') {
          const num = Number(r[f]);
          if (!Number.isFinite(num)) {
            valid = false;
            break;
          }
          vec.push(num);
        } else {
          // Deterministic frequency/index encoding for categorical columns
          const cats = col?.topCategories?.map((c) => c.value) || [];
          const idx = cats.indexOf(String(r[f]));
          vec.push(idx >= 0 ? idx : 0);
        }
      }
      if (valid) {
        matrix.push(vec);
        if (labelColumn && headers.includes(labelColumn)) {
          labels.push(String(r[labelColumn] || ''));
        }
      }
    }

    if (matrix.length < 6) {
      res.status(400).json({ error: 'Insufficient valid rows for clustering.' });
      return;
    }

    const result = runUnsupervisedAnalysis(matrix, algorithm, {
      nClusters: Number(nClusters),
      eps: Number(eps),
      minSamples: Number(minSamples),
      labels: labels.length > 0 ? labels : undefined,
      scaleFeatures: Boolean(scaleFeatures),
    });

    res.json({ result });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 21. Reinforcement Learning Q-Learning simulation
app.post('/api/reinforcement/train', (req: Request, res: Response) => {
  try {
    const result = runQLearningSimulation(req.body || {});
    res.json({ result });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 22. Explainable AI endpoint
app.get('/api/explainability', (req: Request, res: Response) => {
  const modelId = Number(req.query.modelId);
  if (!Number.isFinite(modelId) || modelId <= 0) {
    res.status(400).json({ error: 'modelId query parameter is required.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare(
      `SELECT tm.id, tm.name, tm.algorithm, cc.name as cancer_type_name,
              me.accuracy, me.feature_importances_json
       FROM trained_models tm
       JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
       JOIN model_evaluation me ON me.model_id = tm.id
       WHERE tm.id = ?`
    )
    .get(modelId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Model not found.' });
    return;
  }

  res.json({
    modelId: row.id,
    modelName: row.name,
    algorithm: row.algorithm,
    cancerCategory: row.cancer_type_name,
    accuracy: row.accuracy,
    featureImportances: JSON.parse(String(row.feature_importances_json)),
    disclaimer:
      'Feature and permutation importance scores measure statistical association inside the trained dataset and do not prove biological or medical causation.',
  });
});

// 23. Dashboard statistics (strictly computed from SQLite actual records)
app.get('/api/dashboard/statistics', (_req: Request, res: Response) => {
  const db = getDb();
  const totalCancerCategories = (db.prepare('SELECT COUNT(*) as c FROM cancer_categories').get() as { c: number }).c;
  const importedDatasets = (db.prepare('SELECT COUNT(*) as c FROM datasets').get() as { c: number }).c;
  const trainedModels = (db.prepare('SELECT COUNT(*) as c FROM trained_models').get() as { c: number }).c;
  const availablePredictionModules = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT tm.cancer_type_id) as c
         FROM trained_models tm
         JOIN datasets d ON d.id = tm.dataset_id`
      )
      .get() as { c: number }
  ).c;
  const experimentalPredictions = (db.prepare('SELECT COUNT(*) as c FROM prediction_history').get() as { c: number }).c;

  const datasetDistribution = db
    .prepare(
      `SELECT cc.name as category, COUNT(d.id) as datasets, COALESCE(SUM(d.row_count), 0) as totalRows
       FROM cancer_categories cc
       LEFT JOIN datasets d ON d.cancer_type_id = cc.id
       GROUP BY cc.id
       HAVING datasets > 0
       ORDER BY totalRows DESC`
    )
    .all();

  const categoryCoverage = db
    .prepare(
      `SELECT
         SUM(CASE WHEN d_count > 0 AND m_count > 0 THEN 1 ELSE 0 END) as predictionReady,
         SUM(CASE WHEN d_count > 0 AND m_count = 0 THEN 1 ELSE 0 END) as datasetOnly,
         SUM(CASE WHEN d_count = 0 THEN 1 ELSE 0 END) as awaitingDataset
       FROM (
         SELECT cc.id,
           (SELECT COUNT(*) FROM datasets d WHERE d.cancer_type_id = cc.id) as d_count,
           (SELECT COUNT(*) FROM trained_models tm WHERE tm.cancer_type_id = cc.id) as m_count
         FROM cancer_categories cc
       )`
    )
    .get();

  const modelMetrics = db
    .prepare(
      `SELECT tm.id, tm.name, tm.algorithm, cc.name as cancerType,
              me.accuracy, me.precision_score as precision, me.recall_score as recall,
              me.f1_score as f1Score, me.roc_auc as rocAuc, me.training_time_ms as trainingTimeMs,
              me.confusion_matrix_json, tm.class_labels_json
       FROM trained_models tm
       JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
       JOIN model_evaluation me ON me.model_id = tm.id
       ORDER BY me.accuracy DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    summary: {
      totalCancerCategories,
      importedDatasets,
      trainedModels,
      availablePredictionModules,
      experimentalPredictions,
    },
    datasetDistribution,
    categoryCoverage,
    modelMetrics: modelMetrics.map((m) => ({
      ...m,
      confusionMatrix: JSON.parse(String(m.confusion_matrix_json)),
      classLabels: JSON.parse(String(m.class_labels_json)),
    })),
  });
});

// 24. Application settings
app.get('/api/settings', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM application_settings').all() as Array<{ key: string; value: string }>;
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.key] = r.value;
  res.json({ settings });
});

app.post('/api/settings', (req: Request, res: Response) => {
  const updates = req.body?.settings as Record<string, string> | undefined;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'settings object is required.' });
    return;
  }
  const allowedKeys = new Set([
    'theme',
    'default_test_size',
    'default_random_seed',
    'max_memory_rows',
    'disclaimer_acknowledged',
  ]);
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO application_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  for (const [k, v] of Object.entries(updates)) {
    if (allowedKeys.has(k)) {
      stmt.run(k, String(v));
    }
  }
  res.json({ message: 'Settings saved.' });
});

async function startServer() {
  getDb();

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediPredict server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
