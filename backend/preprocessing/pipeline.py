import pandas as pd
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.pipeline import Pipeline


def profile_dataframe(df: pd.DataFrame) -> dict:
    duplicate_count = int(df.duplicated().sum())
    total_missing = int(df.isna().sum().sum())
    columns = []

    for col in df.columns:
        series = df[col]
        missing_count = int(series.isna().sum())
        unique_count = int(series.nunique(dropna=True))
        if pd.api.types.is_numeric_dtype(series):
            clean = series.dropna()
            columns.append(
                {
                    "name": col,
                    "dtype": "numeric",
                    "missingCount": missing_count,
                    "uniqueCount": unique_count,
                    "mean": round(float(clean.mean()), 4) if len(clean) else None,
                    "std": round(float(clean.std(ddof=0)), 4) if len(clean) else None,
                    "min": round(float(clean.min()), 4) if len(clean) else None,
                    "max": round(float(clean.max()), 4) if len(clean) else None,
                    "median": round(float(clean.median()), 4) if len(clean) else None,
                }
            )
        else:
            top = series.dropna().astype(str).value_counts().head(8)
            columns.append(
                {
                    "name": col,
                    "dtype": "categorical",
                    "missingCount": missing_count,
                    "uniqueCount": unique_count,
                    "topCategories": [{"value": k, "count": int(v)} for k, v in top.items()],
                }
            )

    return {
        "rowCount": int(len(df)),
        "columnCount": int(len(df.columns)),
        "duplicateCount": duplicate_count,
        "totalMissing": total_missing,
        "columns": columns,
    }


def build_preprocessor(X_train: pd.DataFrame, missing_strategy: str = "median", scale_features: bool = True):
    numeric_cols = [c for c in X_train.columns if pd.api.types.is_numeric_dtype(X_train[c])]
    categorical_cols = [c for c in X_train.columns if c not in numeric_cols]

    num_steps = [("imputer", SimpleImputer(strategy="mean" if missing_strategy == "mean" else "median"))]
    if scale_features:
        num_steps.append(("scaler", StandardScaler()))

    cat_steps = [
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
    ]

    return ColumnTransformer(
        transformers=[
            ("num", Pipeline(num_steps), numeric_cols),
            ("cat", Pipeline(cat_steps), categorical_cols),
        ]
    )
