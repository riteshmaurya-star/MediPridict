import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, DBSCAN, KMeans
from sklearn.decomposition import PCA
from sklearn.impute import SimpleImputer
from sklearn.metrics import davies_bouldin_score, silhouette_score
from sklearn.preprocessing import StandardScaler


def run_clustering(
    df: pd.DataFrame,
    feature_cols: list[str],
    algorithm: str = "kmeans",
    n_clusters: int = 3,
    eps: float = 2.4,
    min_samples: int = 5,
    scale_features: bool = True,
):
    sub = df[feature_cols].apply(pd.to_numeric, errors="coerce")
    X = SimpleImputer(strategy="median").fit_transform(sub)
    if len(X) > 400:
        X = X[:400]
    if scale_features:
        X = StandardScaler().fit_transform(X)

    pca = PCA(n_components=2, random_state=42)
    coords = pca.fit_transform(X)

    if algorithm == "kmeans":
        labels = KMeans(n_clusters=n_clusters, n_init="auto", random_state=42).fit_predict(X)
    elif algorithm == "dbscan":
        labels = DBSCAN(eps=eps, min_samples=min_samples).fit_predict(X)
    elif algorithm == "hierarchical":
        labels = AgglomerativeClustering(n_clusters=n_clusters).fit_predict(X)
    else:
        labels = KMeans(n_clusters=2, n_init="auto", random_state=42).fit_predict(X)

    valid_mask = labels >= 0
    unique_valid = np.unique(labels[valid_mask])
    sil = round(float(silhouette_score(X[valid_mask], labels[valid_mask])), 4) if len(unique_valid) > 1 else None
    db_score = round(float(davies_bouldin_score(X[valid_mask], labels[valid_mask])), 4) if len(unique_valid) > 1 else None

    return {
        "algorithm": algorithm,
        "nSamples": int(len(X)),
        "nClusters": int(len(unique_valid)),
        "silhouetteScore": sil,
        "daviesBouldinScore": db_score,
        "explainedVarianceRatio": [round(float(v), 4) for v in pca.explained_variance_ratio_],
        "pcaPoints": [
            {"index": i, "pc1": round(float(coords[i, 0]), 4), "pc2": round(float(coords[i, 1]), 4), "cluster": int(labels[i])}
            for i in range(len(X))
        ],
    }
