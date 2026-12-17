# Multi-Cancer AI Detection & Research Platform (MediPredict)

An academic B.Tech CSE (Artificial Intelligence & Machine Learning) research platform engineered for CPU-only execution on **Windows 11 (ASUS VivoBook S16, Intel Core Ultra 5 225H, 16 GB DDR5 RAM)** without requiring NVIDIA GPUs, TensorFlow/PyTorch, Docker, or paid cloud services.

## Medical Safety Disclaimer

> This application is an educational and research prototype. It is not a clinically validated diagnostic system. Its predictions must not be used to diagnose cancer or make treatment decisions. Consult qualified healthcare professionals for medical evaluation.

## Architecture

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React
- **Backend**: Python Flask REST API (`backend/`) + Node/Express preview runtime (`server.ts`), Scikit-learn, Pandas, NumPy, Joblib
- **Database**: SQLite (`backend/database/oncoresearch.db`) with 6 relational tables (`cancer_categories`, `datasets`, `trained_models`, `model_evaluation`, `prediction_history`, `application_settings`)
- **Colab Extension**: 5 optional notebook templates in `colab_notebooks/` for GPU-offloaded imaging and genomics

## Windows 11 Setup & Execution

### 1. Backend (Python Flask + Scikit-learn)

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Flask API runs at: `http://127.0.0.1:5000`

### 2. Frontend (React + Vite)

```bash
npm install
npm run dev
```

Frontend runs at: `http://localhost:3000`

## Included Starter Datasets (Loaded On Demand)

1. Breast Cancer Wisconsin (Diagnostic) — UCI Repository
2. Lung Cancer Survey Dataset — Kaggle
3. Cervical Cancer Risk Factors Dataset — UCI Repository
4. UCI Primary Tumor Dataset — UCI Repository

For full documentation, see `documentation/`.
