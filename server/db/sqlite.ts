import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export const ROOT_DIR = process.cwd();
export const DB_DIR = path.resolve(ROOT_DIR, 'backend', 'database');
export const DATASETS_DIR = path.resolve(ROOT_DIR, 'backend', 'datasets');
export const MODELS_DIR = path.resolve(ROOT_DIR, 'backend', 'trained_models');

for (const dir of [DB_DIR, DATASETS_DIR, MODELS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const DB_PATH = path.resolve(DB_DIR, 'oncoresearch.db');

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!dbInstance) {
    dbInstance = new Database(DB_PATH);
    dbInstance.pragma('journal_mode = WAL');
    dbInstance.pragma('foreign_keys = ON');
    initializeSchema(dbInstance);
    seedInitialData(dbInstance);
  }
  return dbInstance;
}

function initializeSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cancer_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      overview TEXT NOT NULL,
      dataset_source TEXT NOT NULL,
      source_url TEXT NOT NULL,
      dataset_info TEXT NOT NULL,
      starter_supported INTEGER NOT NULL DEFAULT 0,
      image_extension_ready INTEGER NOT NULL DEFAULT 0,
      image_modality TEXT
    );

    CREATE TABLE IF NOT EXISTS datasets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cancer_type_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      filename TEXT NOT NULL,
      file_path TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      license_info TEXT NOT NULL,
      row_count INTEGER NOT NULL,
      column_count INTEGER NOT NULL,
      missing_count INTEGER NOT NULL DEFAULT 0,
      duplicate_count INTEGER NOT NULL DEFAULT 0,
      columns_json TEXT NOT NULL,
      stats_json TEXT NOT NULL,
      is_cleaned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (cancer_type_id) REFERENCES cancer_categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS trained_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cancer_type_id INTEGER NOT NULL,
      dataset_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      target_column TEXT NOT NULL,
      feature_columns_json TEXT NOT NULL,
      class_labels_json TEXT NOT NULL,
      artifact_path TEXT NOT NULL,
      pipeline_path TEXT NOT NULL,
      test_size REAL NOT NULL DEFAULT 0.2,
      random_seed INTEGER NOT NULL DEFAULT 42,
      scaling_enabled INTEGER NOT NULL DEFAULT 1,
      missing_strategy TEXT NOT NULL DEFAULT 'median',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (cancer_type_id) REFERENCES cancer_categories(id) ON DELETE CASCADE,
      FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS model_evaluation (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_id INTEGER NOT NULL UNIQUE,
      accuracy REAL NOT NULL,
      precision_score REAL NOT NULL,
      recall_score REAL NOT NULL,
      f1_score REAL NOT NULL,
      roc_auc REAL,
      confusion_matrix_json TEXT NOT NULL,
      classification_report_json TEXT NOT NULL,
      feature_importances_json TEXT NOT NULL,
      training_time_ms REAL NOT NULL,
      train_samples INTEGER NOT NULL,
      test_samples INTEGER NOT NULL,
      false_positives INTEGER NOT NULL DEFAULT 0,
      false_negatives INTEGER NOT NULL DEFAULT 0,
      evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (model_id) REFERENCES trained_models(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS prediction_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cancer_type_id INTEGER NOT NULL,
      model_id INTEGER NOT NULL,
      model_name TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      predicted_class TEXT NOT NULL,
      probabilities_json TEXT NOT NULL,
      input_summary_json TEXT NOT NULL,
      evaluation_accuracy REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (cancer_type_id) REFERENCES cancer_categories(id) ON DELETE CASCADE,
      FOREIGN KEY (model_id) REFERENCES trained_models(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS application_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

interface CategorySeed {
  slug: string;
  name: string;
  overview: string;
  dataset_source: string;
  source_url: string;
  dataset_info: string;
  starter_supported: number;
  image_extension_ready: number;
  image_modality: string | null;
}

const CANCER_CATEGORIES_SEED: CategorySeed[] = [
  {
    slug: 'breast-cancer',
    name: 'Breast Cancer',
    overview: 'Tabular cell-nuclei morphological measurements derived from digitized fine-needle aspirate (FNA) smears for benign vs. malignant research classification.',
    dataset_source: 'UCI Machine Learning Repository (WDBC)',
    source_url: 'https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic',
    dataset_info: 'Breast Cancer Wisconsin (Diagnostic): 569 samples, 30 real-valued nuclear morphometry features, binary diagnosis (M/B).',
    starter_supported: 1,
    image_extension_ready: 1,
    image_modality: 'Breast Histopathology (Colab Extension)',
  },
  {
    slug: 'lung-cancer',
    name: 'Lung Cancer',
    overview: 'Survey-based thoracic symptom and behavioral risk factor modeling for experimental pulmonary malignancy screening research.',
    dataset_source: 'Kaggle Public Oncology Datasets',
    source_url: 'https://www.kaggle.com/datasets?search=lung+cancer',
    dataset_info: 'Lung Cancer Survey Dataset: 309 samples, 15 demographic/symptom indicators, binary target (YES/NO).',
    starter_supported: 1,
    image_extension_ready: 1,
    image_modality: 'Lung CT (Colab Extension)',
  },
  {
    slug: 'brain-cancer',
    name: 'Brain Cancer',
    overview: 'Neuro-oncology research module designed for clinical tabular biomarkers or future lightweight MRI feature extraction via Google Colab.',
    dataset_source: 'TCIA / Kaggle Brain Tumor MRI',
    source_url: 'https://www.cancerimagingarchive.net/',
    dataset_info: 'Requires manual CSV/Excel clinical feature upload or Colab-trained MRI feature table.',
    starter_supported: 0,
    image_extension_ready: 1,
    image_modality: 'Brain MRI (Colab Extension)',
  },
  {
    slug: 'skin-cancer',
    name: 'Skin Cancer',
    overview: 'Dermatologic lesion metadata and ABCDE morphological feature exploration for melanoma vs. nevus classification research.',
    dataset_source: 'TCIA / ISIC Archive / Kaggle',
    source_url: 'https://www.kaggle.com/datasets?search=skin+cancer',
    dataset_info: 'Requires manual clinical metadata CSV upload or Colab-exported lesion features.',
    starter_supported: 0,
    image_extension_ready: 1,
    image_modality: 'Skin Lesion Dermoscopy (Colab Extension)',
  },
  {
    slug: 'prostate-cancer',
    name: 'Prostate Cancer',
    overview: 'PSA kinetics, Gleason grade clinical indicators, and morphometric biomarker analysis.',
    dataset_source: 'cBioPortal / Kaggle Prostate Datasets',
    source_url: 'https://www.cbioportal.org/',
    dataset_info: 'Upload de-identified tabular PSA and clinical biopsy dataset (CSV/XLSX) to enable training.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'liver-cancer',
    name: 'Liver Cancer',
    overview: 'Hepatocellular carcinoma (HCC) serum panel, liver enzyme ratios, and clinical staging feature modeling.',
    dataset_source: 'UCI / TCGA-LIHC Portal',
    source_url: 'https://portal.gdc.cancer.gov/',
    dataset_info: 'Upload compatible HCC clinical CSV/XLSX dataset from UCI or TCGA to train models.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'cervical-cancer',
    name: 'Cervical Cancer',
    overview: 'Epidemiological risk-factor modeling with real-world missing value imputation and biopsy outcome classification.',
    dataset_source: 'UCI Cervical Cancer Risk Factors',
    source_url: 'https://archive.ics.uci.edu/dataset/383/cervical+cancer+risk+factors',
    dataset_info: 'Cervical Cancer Risk Factors Dataset: demographic, lifestyle, STD history, and Biopsy target with missing values.',
    starter_supported: 1,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'colorectal-cancer',
    name: 'Colorectal Cancer',
    overview: 'Colon and rectal adenocarcinoma clinical staging, CEA markers, and expression summary analysis.',
    dataset_source: 'TCGA-COAD / NCBI GEO',
    source_url: 'https://www.ncbi.nlm.nih.gov/geo/',
    dataset_info: 'Upload pre-harmonized tabular expression or clinical CSV from TCGA-COAD or GEO.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'kidney-cancer',
    name: 'Kidney Cancer',
    overview: 'Renal cell carcinoma (RCC) laboratory hematology, metabolic panel, and staging feature modeling.',
    dataset_source: 'UCI Chronic Kidney / TCGA-KIRC',
    source_url: 'https://portal.gdc.cancer.gov/',
    dataset_info: 'Upload tabular renal clinical features (CSV/XLSX) to run supervised or clustering experiments.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'pancreatic-cancer',
    name: 'Pancreatic Cancer',
    overview: 'Urinary and serum biomarker panel research (CA19-9, LYVE1, REG1B, TFF1) for experimental screening.',
    dataset_source: 'Kaggle Pancreatic Biomarkers / TCGA',
    source_url: 'https://www.kaggle.com/datasets?search=pancreatic+cancer',
    dataset_info: 'Upload de-identified pancreatic biomarker CSV/XLSX dataset to train classification models.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'ovarian-cancer',
    name: 'Ovarian Cancer',
    overview: 'Proteomic biomarker and CA-125 clinical panel feature exploration for benign vs. malignant research.',
    dataset_source: 'Kaggle / NCBI GEO',
    source_url: 'https://www.ncbi.nlm.nih.gov/geo/',
    dataset_info: 'Upload ovarian serum biomarker CSV/XLSX dataset to activate training and prediction.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'stomach-cancer',
    name: 'Stomach Cancer',
    overview: 'Gastric adenocarcinoma clinical risk indicators, H. pylori history, and endoscopic biopsy metadata.',
    dataset_source: 'TCGA-STAD / Kaggle',
    source_url: 'https://portal.gdc.cancer.gov/',
    dataset_info: 'Upload gastric clinical tabular dataset (CSV/XLSX) to start experiments.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'thyroid-cancer',
    name: 'Thyroid Cancer',
    overview: 'Endocrine TSH, T3, T4, and recurrence clinical risk factor modeling for differentiated thyroid carcinoma.',
    dataset_source: 'UCI Thyroid Disease / Differentiated Recurrence',
    source_url: 'https://archive.ics.uci.edu/',
    dataset_info: 'Upload UCI Thyroid tabular CSV/XLSX dataset to train and evaluate classifiers.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'blood-cancer-leukemia',
    name: 'Blood Cancer / Leukemia',
    overview: 'Hematologic blast counts, CBC morphology, and gene-expression summary classification (ALL vs. AML).',
    dataset_source: 'NCBI GEO / Kaggle Leukemia',
    source_url: 'https://www.ncbi.nlm.nih.gov/geo/',
    dataset_info: 'Upload reduced tabular hematology or top-variance gene-expression CSV/XLSX.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'lymphoma',
    name: 'Lymphoma',
    overview: 'Lymphoid tissue biopsy staging, LDH levels, and multi-class primary tumor clinical analysis.',
    dataset_source: 'UCI Primary Tumor / cBioPortal',
    source_url: 'https://archive.ics.uci.edu/dataset/83/primary+tumor',
    dataset_info: 'Compatible with UCI Primary Tumor multi-site dataset or uploaded clinical lymphoma CSV.',
    starter_supported: 1,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'bladder-cancer',
    name: 'Bladder Cancer',
    overview: 'Urothelial carcinoma clinical risk factors, smoking exposure, and cytology feature research.',
    dataset_source: 'TCGA-BLCA / cBioPortal',
    source_url: 'https://www.cbioportal.org/',
    dataset_info: 'Upload bladder carcinoma clinical CSV/XLSX dataset to activate modeling.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'bone-cancer',
    name: 'Bone Cancer',
    overview: 'Osteosarcoma and skeletal lesion clinical markers, alkaline phosphatase, and age-stratified features.',
    dataset_source: 'TCIA / Kaggle Osteosarcoma',
    source_url: 'https://www.cancerimagingarchive.net/',
    dataset_info: 'Upload de-identified bone tumor tabular clinical dataset (CSV/XLSX).',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'oral-cancer',
    name: 'Oral Cancer',
    overview: 'Oral cavity squamous lesion risk indicators (tobacco, alcohol, HPV status, lesion site) and future image extension.',
    dataset_source: 'Kaggle Oral Cancer Clinical Datasets',
    source_url: 'https://www.kaggle.com/datasets?search=oral+cancer',
    dataset_info: 'Upload oral lesion clinical CSV/XLSX or train image embeddings via Google Colab.',
    starter_supported: 0,
    image_extension_ready: 1,
    image_modality: 'Oral Lesion Photography (Colab Extension)',
  },
  {
    slug: 'esophageal-cancer',
    name: 'Esophageal Cancer',
    overview: 'Esophageal squamous/adenocarcinoma risk modeling using dysphagia, reflux, and clinical staging attributes.',
    dataset_source: 'TCGA-ESCA / NCBI GEO',
    source_url: 'https://portal.gdc.cancer.gov/',
    dataset_info: 'Upload esophageal clinical tabular dataset (CSV/XLSX) to run ML experiments.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
  {
    slug: 'endometrial-cancer',
    name: 'Endometrial Cancer',
    overview: 'Uterine corpus endometrial clinical risk profiling, BMI, hormone therapy history, and histologic grade.',
    dataset_source: 'TCGA-UCEC / cBioPortal',
    source_url: 'https://www.cbioportal.org/',
    dataset_info: 'Upload endometrial carcinoma clinical CSV/XLSX dataset to train supervised models.',
    starter_supported: 0,
    image_extension_ready: 0,
    image_modality: null,
  },
];

function seedInitialData(db: Database.Database): void {
  const existingCount = (db.prepare('SELECT COUNT(*) as c FROM cancer_categories').get() as { c: number }).c;
  if (existingCount === 0) {
    const insert = db.prepare(`
      INSERT INTO cancer_categories (
        slug, name, overview, dataset_source, source_url, dataset_info,
        starter_supported, image_extension_ready, image_modality
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const tx = db.transaction((items: CategorySeed[]) => {
      for (const item of items) {
        insert.run(
          item.slug,
          item.name,
          item.overview,
          item.dataset_source,
          item.source_url,
          item.dataset_info,
          item.starter_supported,
          item.image_extension_ready,
          item.image_modality
        );
      }
    });
    tx(CANCER_CATEGORIES_SEED);
  }

  const defaultSettings: Array<[string, string]> = [
    ['theme', 'dark'],
    ['default_test_size', '0.2'],
    ['default_random_seed', '42'],
    ['max_memory_rows', '5000'],
    ['hardware_profile', 'ASUS VivoBook S16 · Intel Core Ultra 5 225H · 16 GB DDR5 · CPU-Only Lightweight Mode'],
    ['disclaimer_acknowledged', 'true'],
  ];
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO application_settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v);
  }
}
