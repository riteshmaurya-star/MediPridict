# Machine Learning Algorithms

## Supervised Learning (Scikit-learn)
1. **Logistic Regression**: L2-regularized linear classifier producing calibrated class probabilities.
2. **Random Forest**: Bootstrap ensemble of decision trees reducing variance and computing Gini feature importance.
3. **Decision Tree**: Interpretable CART splitting rules along feature thresholds.
4. **Support Vector Machine (SVM)**: Maximum-margin separator with probability calibration.
5. **K-Nearest Neighbors (KNN)**: Distance-weighted neighborhood classifier (`k=5`).

### Leakage Prevention
Stratified train/test splitting runs **before** missing-value imputation, categorical encoding, and `StandardScaler` normalization. All preprocessing transformers are fit strictly on `X_train`.

## Unsupervised Learning
- **K-Means**, **DBSCAN**, **Hierarchical Clustering**, and **PCA** (2D projection) with **Silhouette** and **Davies-Bouldin** metrics.

## Reinforcement Learning (Educational)
- Tabular **Q-Learning** over simulated states and actions demonstrating epsilon-greedy exploration and Bellman updates. Strictly educational; never for clinical decisions.

## Explainable AI
- **Permutation Importance** (accuracy drop on held-out test set when shuffling each feature) and intrinsic model weights. Importance reflects statistical association, not medical causation.
