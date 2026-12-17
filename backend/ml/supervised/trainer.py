import time
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

from preprocessing.pipeline import build_preprocessor


def get_estimator(algorithm: str, random_seed: int = 42):
    if algorithm == "logistic_regression":
        return LogisticRegression(max_iter=1000, random_state=random_seed)
    if algorithm == "random_forest":
        return RandomForestClassifier(n_estimators=100, max_depth=10, random_state=random_seed, n_jobs=2)
    if algorithm == "decision_tree":
        return DecisionTreeClassifier(max_depth=8, random_state=random_seed)
    if algorithm == "svm":
        return SVC(kernel="rbf", probability=True, random_state=random_seed)
    if algorithm == "knn":
        return KNeighborsClassifier(n_neighbors=5)
    raise ValueError(f"Unsupported algorithm: {algorithm}")


def train_and_evaluate(
    df: pd.DataFrame,
    target_col: str,
    feature_cols: list[str],
    algorithm: str,
    test_size: float = 0.2,
    random_seed: int = 42,
    missing_strategy: str = "median",
    scale_features: bool = True,
    artifact_path: str = "",
):
    working = df[feature_cols + [target_col]].dropna(subset=[target_col]).copy()
    if missing_strategy == "drop":
        working = working.dropna()

    X = working[feature_cols]
    le = LabelEncoder()
    y = le.fit_transform(working[target_col].astype(str))
    class_labels = [str(c) for c in le.classes_]

    stratify = y if len(np.unique(y)) > 1 and np.min(np.bincount(y)) >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_seed, stratify=stratify
    )

    preprocessor = build_preprocessor(X_train, missing_strategy=missing_strategy, scale_features=scale_features)
    estimator = get_estimator(algorithm, random_seed=random_seed)
    clf = Pipeline([("preprocessor", preprocessor), ("model", estimator)])

    t0 = time.perf_counter()
    clf.fit(X_train, y_train)
    train_ms = (time.perf_counter() - t0) * 1000.0

    y_pred = clf.predict(X_test)
    probs = clf.predict_proba(X_test) if hasattr(clf, "predict_proba") else None

    avg = "binary" if len(class_labels) == 2 else "weighted"
    roc_auc = None
    if len(class_labels) == 2 and probs is not None:
        roc_auc = round(float(roc_auc_score(y_test, probs[:, 1])), 4)

    cm = confusion_matrix(y_test, y_pred).tolist()
    report_dict = classification_report(y_test, y_pred, target_names=class_labels, output_dict=True, zero_division=0)
    report_rows = [
        {
            "label": lbl,
            "precision": round(float(report_dict[lbl]["precision"]), 4),
            "recall": round(float(report_dict[lbl]["recall"]), 4),
            "f1Score": round(float(report_dict[lbl]["f1-score"]), 4),
            "support": int(report_dict[lbl]["support"]),
        }
        for lbl in class_labels
    ]

    perm = permutation_importance(clf, X_test, y_test, n_repeats=5, random_state=random_seed)
    importances = sorted(
        [
            {
                "feature": feat,
                "permutationImportance": round(max(0.0, float(perm.importances_mean[idx])), 4),
                "modelImportance": 0.0,
            }
            for idx, feat in enumerate(feature_cols)
        ],
        key=lambda x: x["permutationImportance"],
        reverse=True,
    )

    if artifact_path:
        joblib.dump({"pipeline": clf, "label_encoder": le, "features": feature_cols}, artifact_path)

    return {
        "classLabels": class_labels,
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "precision": round(float(precision_score(y_test, y_pred, average=avg, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, y_pred, average=avg, zero_division=0)), 4),
        "f1Score": round(float(f1_score(y_test, y_pred, average=avg, zero_division=0)), 4),
        "rocAuc": roc_auc,
        "confusionMatrix": cm,
        "classificationReport": report_rows,
        "featureImportances": importances,
        "trainingTimeMs": round(train_ms, 2),
        "trainSamples": int(len(X_train)),
        "testSamples": int(len(X_test)),
    }
