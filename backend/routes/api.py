import json
import os
import time
import joblib
import pandas as pd
from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename

from config import ALLOWED_EXTENSIONS, DATASETS_DIR, MODELS_DIR
from database.db import get_connection
from ml.reinforcement.q_learning import run_q_learning
from ml.supervised.trainer import train_and_evaluate
from ml.unsupervised.clustering import run_clustering
from preprocessing.pipeline import profile_dataframe

api_bp = Blueprint("api", __name__, url_prefix="/api")


def _safe_path(base_dir: str, candidate: str) -> str:
    resolved = os.path.abspath(candidate)
    base_abs = os.path.abspath(base_dir)
    if not resolved.startswith(base_abs + os.sep):
        raise ValueError("Invalid path boundary")
    return resolved


@api_bp.get("/health")
def health():
    conn = get_connection()
    count = conn.execute("SELECT COUNT(*) as c FROM cancer_categories").fetchone()["c"]
    conn.close()
    return jsonify({"status": "ok", "engine": "Flask + Scikit-learn + SQLite", "cancerCategories": count})


@api_bp.get("/cancer-types")
def get_cancer_types():
    conn = get_connection()
    rows = [dict(r) for r in conn.execute("SELECT * FROM cancer_categories ORDER BY id ASC").fetchall()]
    conn.close()
    return jsonify({"categories": rows})


@api_bp.get("/datasets")
def get_datasets():
    conn = get_connection()
    rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT d.*, cc.name as cancer_type_name
            FROM datasets d
            JOIN cancer_categories cc ON cc.id = d.cancer_type_id
            ORDER BY d.created_at DESC
            """
        ).fetchall()
    ]
    conn.close()
    for r in rows:
        r["columns"] = json.loads(r["columns_json"])
        r["stats"] = json.loads(r["stats_json"])
    return jsonify({"datasets": rows})


@api_bp.post("/datasets/upload")
def upload_dataset():
    file = request.files.get("file")
    cancer_type_id = request.form.get("cancerTypeId", type=int)
    name = (request.form.get("name") or "").strip()
    source_name = (request.form.get("sourceName") or "User Uploaded Dataset").strip()
    if not file or not cancer_type_id:
        return jsonify({"error": "File and cancerTypeId are required"}), 400

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({"error": "Only .csv and .xlsx files are supported"}), 400

    safe_name = secure_filename(os.path.splitext(file.filename or "dataset")[0])
    stored_filename = f"{safe_name}_{int(time.time())}.csv"
    stored_path = _safe_path(DATASETS_DIR, os.path.join(DATASETS_DIR, stored_filename))

    df = pd.read_csv(file) if ext == ".csv" else pd.read_excel(file)
    df.to_csv(stored_path, index=False)
    profile = profile_dataframe(df)

    conn = get_connection()
    cur = conn.execute(
        """
        INSERT INTO datasets (
            cancer_type_id, name, filename, file_path, source_name, source_url, license_info,
            row_count, column_count, missing_count, duplicate_count, columns_json, stats_json, is_cleaned
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        """,
        (
            cancer_type_id,
            name or safe_name,
            stored_filename,
            stored_path,
            source_name,
            "https://archive.ics.uci.edu/",
            "Academic / Research Use",
            profile["rowCount"],
            profile["columnCount"],
            profile["totalMissing"],
            profile["duplicateCount"],
            json.dumps(list(df.columns)),
            json.dumps(profile),
        ),
    )
    dataset_id = cur.lastrowid
    conn.commit()
    conn.close()
    return jsonify({"message": "Dataset uploaded and profiled.", "datasetId": dataset_id, "profile": profile}), 201


@api_bp.get("/datasets/<int:dataset_id>/preview")
def preview_dataset(dataset_id: int):
    page = max(1, request.args.get("page", default=1, type=int))
    page_size = min(100, max(5, request.args.get("pageSize", default=20, type=int)))

    conn = get_connection()
    ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
    conn.close()
    if not ds:
        return jsonify({"error": "Dataset not found"}), 404

    df = pd.read_csv(_safe_path(DATASETS_DIR, ds["file_path"]))
    start = (page - 1) * page_size
    subset = df.iloc[start : start + page_size].fillna("?").to_dict(orient="records")
    return jsonify(
        {
            "datasetId": dataset_id,
            "name": ds["name"],
            "headers": list(df.columns),
            "rows": subset,
            "page": page,
            "pageSize": page_size,
            "totalRows": int(len(df)),
            "totalPages": max(1, (len(df) + page_size - 1) // page_size),
        }
    )


@api_bp.get("/datasets/<int:dataset_id>/statistics")
def dataset_statistics(dataset_id: int):
    conn = get_connection()
    ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
    conn.close()
    if not ds:
        return jsonify({"error": "Dataset not found"}), 404
    data = dict(ds)
    data["columns"] = json.loads(data["columns_json"])
    data["stats"] = json.loads(data["stats_json"])
    return jsonify({"dataset": data})


@api_bp.post("/models/train")
def train_model_route():
    body = request.get_json(silent=True) or {}
    dataset_id = body.get("datasetId")
    algorithm = body.get("algorithm")
    target_column = body.get("targetColumn")
    feature_columns = body.get("featureColumns") or []
    test_size = float(body.get("testSize", 0.2))
    random_seed = int(body.get("randomSeed", 42))
    missing_strategy = body.get("missingStrategy", "median")
    scale_features = bool(body.get("scaleFeatures", True))

    conn = get_connection()
    ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
    if not ds:
        conn.close()
        return jsonify({"error": "Dataset not found"}), 404

    df = pd.read_csv(_safe_path(DATASETS_DIR, ds["file_path"]), na_values=["?", "NA", "nan", "null"])
    stamp = int(time.time() * 1000)
    artifact_path = _safe_path(MODELS_DIR, os.path.join(MODELS_DIR, f"model_{dataset_id}_{algorithm}_{stamp}.joblib"))

    metrics = train_and_evaluate(
        df,
        target_col=target_column,
        feature_cols=feature_columns,
        algorithm=algorithm,
        test_size=test_size,
        random_seed=random_seed,
        missing_strategy=missing_strategy,
        scale_features=scale_features,
        artifact_path=artifact_path,
    )

    model_name = body.get("modelName") or f"{algorithm} ({ds['name']})"
    cur = conn.execute(
        """
        INSERT INTO trained_models (
            cancer_type_id, dataset_id, name, algorithm, target_column, feature_columns_json,
            class_labels_json, artifact_path, pipeline_path, test_size, random_seed, scaling_enabled, missing_strategy
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            ds["cancer_type_id"],
            dataset_id,
            model_name,
            algorithm,
            target_column,
            json.dumps(feature_columns),
            json.dumps(metrics["classLabels"]),
            artifact_path,
            artifact_path,
            test_size,
            random_seed,
            1 if scale_features else 0,
            missing_strategy,
        ),
    )
    model_id = cur.lastrowid
    conn.execute(
        """
        INSERT INTO model_evaluation (
            model_id, accuracy, precision_score, recall_score, f1_score, roc_auc,
            confusion_matrix_json, classification_report_json, feature_importances_json,
            training_time_ms, train_samples, test_samples
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            model_id,
            metrics["accuracy"],
            metrics["precision"],
            metrics["recall"],
            metrics["f1Score"],
            metrics["rocAuc"],
            json.dumps(metrics["confusionMatrix"]),
            json.dumps(metrics["classificationReport"]),
            json.dumps(metrics["featureImportances"]),
            metrics["trainingTimeMs"],
            metrics["trainSamples"],
            metrics["testSamples"],
        ),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "Model trained successfully", "modelId": model_id, "name": model_name, "metrics": metrics}), 201


@api_bp.get("/models")
def list_models():
    conn = get_connection()
    rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT tm.*, cc.name as cancer_type_name, d.name as dataset_name,
                   me.accuracy, me.precision_score, me.recall_score, me.f1_score, me.roc_auc, me.training_time_ms
            FROM trained_models tm
            JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
            JOIN datasets d ON d.id = tm.dataset_id
            JOIN model_evaluation me ON me.model_id = tm.id
            ORDER BY tm.created_at DESC
            """
        ).fetchall()
    ]
    conn.close()
    return jsonify({"models": rows})


@api_bp.get("/models/compare")
def compare_models():
    return list_models()


@api_bp.post("/predict")
def predict_route():
    body = request.get_json(silent=True) or {}
    cancer_type_id = body.get("cancerTypeId")
    model_id = body.get("modelId")
    features = body.get("features") or {}

    conn = get_connection()
    row = conn.execute(
        """
        SELECT tm.*, cc.name as cancer_type_name, me.accuracy
        FROM trained_models tm
        JOIN cancer_categories cc ON cc.id = tm.cancer_type_id
        JOIN model_evaluation me ON me.model_id = tm.id
        WHERE tm.id = ? AND tm.cancer_type_id = ?
        """,
        (model_id, cancer_type_id),
    ).fetchone()

    if not row:
        conn.close()
        return (
            jsonify(
                {
                    "error": "Prediction is currently unavailable. Please import a compatible dataset and train the corresponding model."
                }
            ),
            400,
        )

    bundle = joblib.load(_safe_path(MODELS_DIR, row["artifact_path"]))
    clf = bundle["pipeline"]
    le = bundle["label_encoder"]
    cols = bundle["features"]
    sample_df = pd.DataFrame([{c: features[c] for c in cols}])

    pred_idx = int(clf.predict(sample_df)[0])
    predicted_class = str(le.inverse_transform([pred_idx])[0])
    probs = clf.predict_proba(sample_df)[0] if hasattr(clf, "predict_proba") else [1.0 if i == pred_idx else 0.0 for i in range(len(le.classes_))]
    prob_list = [{"label": str(lbl), "probability": round(float(probs[i]) * 100.0, 2)} for i, lbl in enumerate(le.classes_)]

    conn.execute(
        """
        INSERT INTO prediction_history (
            cancer_type_id, model_id, model_name, algorithm, predicted_class,
            probabilities_json, input_summary_json, evaluation_accuracy
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cancer_type_id,
            model_id,
            row["name"],
            row["algorithm"],
            predicted_class,
            json.dumps(prob_list),
            json.dumps(features),
            row["accuracy"],
        ),
    )
    conn.commit()
    conn.close()
    return jsonify(
        {
            "cancerCategory": row["cancer_type_name"],
            "modelName": row["name"],
            "predictedClass": predicted_class,
            "classProbabilities": prob_list,
            "evaluationAccuracy": row["accuracy"],
        }
    )


@api_bp.get("/predictions/history")
def prediction_history():
    conn = get_connection()
    rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT ph.*, cc.name as cancer_type_name
            FROM prediction_history ph
            JOIN cancer_categories cc ON cc.id = ph.cancer_type_id
            ORDER BY ph.created_at DESC
            LIMIT 200
            """
        ).fetchall()
    ]
    conn.close()
    return jsonify({"history": rows})


@api_bp.post("/unsupervised/cluster")
def cluster_route():
    body = request.get_json(silent=True) or {}
    dataset_id = body.get("datasetId")
    feature_cols = body.get("featureColumns") or []
    conn = get_connection()
    ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
    conn.close()
    if not ds:
        return jsonify({"error": "Dataset not found"}), 404
    df = pd.read_csv(_safe_path(DATASETS_DIR, ds["file_path"]), na_values=["?", "NA", "nan"])
    result = run_clustering(
        df,
        feature_cols=feature_cols,
        algorithm=body.get("algorithm", "kmeans"),
        n_clusters=int(body.get("nClusters", 3)),
        eps=float(body.get("eps", 2.4)),
        min_samples=int(body.get("minSamples", 5)),
        scale_features=bool(body.get("scaleFeatures", True)),
    )
    return jsonify({"result": result})


@api_bp.post("/reinforcement/train")
def rl_route():
    body = request.get_json(silent=True) or {}
    result = run_q_learning(
        episodes=int(body.get("episodes", 150)),
        learning_rate=float(body.get("learningRate", 0.15)),
        discount_factor=float(body.get("discountFactor", 0.9)),
        epsilon_decay=float(body.get("epsilonDecay", 0.97)),
    )
    return jsonify({"result": result})


@api_bp.get("/dashboard/statistics")
def dashboard_stats():
    conn = get_connection()
    summary = {
        "totalCancerCategories": conn.execute("SELECT COUNT(*) FROM cancer_categories").fetchone()[0],
        "importedDatasets": conn.execute("SELECT COUNT(*) FROM datasets").fetchone()[0],
        "trainedModels": conn.execute("SELECT COUNT(*) FROM trained_models").fetchone()[0],
        "availablePredictionModules": conn.execute("SELECT COUNT(DISTINCT cancer_type_id) FROM trained_models").fetchone()[0],
        "experimentalPredictions": conn.execute("SELECT COUNT(*) FROM prediction_history").fetchone()[0],
    }
    conn.close()
    return jsonify({"summary": summary})


@api_bp.get("/model/evaluation")
def model_evaluation():
    model_id = request.args.get("modelId", type=int)
    conn = get_connection()
    row = conn.execute("SELECT * FROM model_evaluation WHERE model_id = ?", (model_id,)).fetchone()
    conn.close()
    if not row:
        return jsonify({"error": "Model evaluation not found"}), 404
    return jsonify({"evaluation": dict(row)})
