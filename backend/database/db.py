import sqlite3
from config import DATABASE_PATH


def get_connection():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    conn = get_connection()
    cur = conn.cursor()
    cur.executescript(
        """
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
        """
    )
    conn.commit()
    conn.close()
