# Project Overview

## Academic Objective
This platform supports experimental machine learning research across **20 cancer categories** using classical tabular algorithms, unsupervised clustering, and an educational reinforcement learning simulation.

## Hardware Design Principles (ASUS VivoBook S16 · 16 GB DDR5)
- Zero local deep-learning training (no TensorFlow/PyTorch required locally).
- Datasets are loaded into memory **only when selected** by the user.
- Models and preprocessing pipelines are persisted to disk (`backend/trained_models/`).
- Stratified splitting and training-only fit of imputers/scalers eliminate data leakage.
- Predictions are strictly disabled for any cancer category lacking both a compatible dataset and a trained model.
