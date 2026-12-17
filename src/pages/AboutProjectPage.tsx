import React from 'react';

export const AboutProjectPage: React.FC = () => (
  <div className="space-y-6">
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-3">
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">
        B.Tech CSE (AI &amp; ML) Academic Research Platform
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
        MediPredict is designed as a lightweight, reproducible, locally runnable Multi-Cancer AI Detection &amp; Research Platform tailored for CPU-only execution on an ASUS VivoBook S16 (Intel Core Ultra 5 225H, 16 GB DDR5 RAM, Windows 11) without requiring a dedicated NVIDIA GPU, Docker, or paid cloud infrastructure.
      </p>
    </section>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-3">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
          Hardware &amp; Performance Design
        </h3>
        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
          <li>Zero TensorFlow or PyTorch dependencies in the local initial runtime.</li>
          <li>Classical Scikit-learn algorithms (Logistic Regression, Random Forest, Decision Tree, SVM, KNN) plus K-Means, DBSCAN, Hierarchical Clustering, PCA, and tabular Q-Learning.</li>
          <li>On-demand dataset loading: only the selected dataset is loaded into memory.</li>
          <li>Leak-free preprocessing: missing-value imputation, encoding, and StandardScaler fit strictly on training splits.</li>
          <li>Trained model artifacts and SQLite metadata persisted locally to disk.</li>
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-3">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
          Future Image Analysis &amp; Google Colab Extension
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Heavy imaging training is intentionally disabled in the local version. Five ready-to-use Google Colab notebook templates are included in the repository under <span className="font-mono text-xs">colab_notebooks/</span> for optional free-tier GPU training:
        </p>
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
          <li>Brain MRI Classification (OpenCV preprocessing + lightweight CNN)</li>
          <li>Skin Cancer Dermoscopy Classification</li>
          <li>Lung CT Image Classification</li>
          <li>Breast Histopathology Image Analysis</li>
          <li>Large Genomic Data Processing &amp; Feature Reduction</li>
        </ul>
      </section>
    </div>

    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-3">
      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
        Windows 11 Local Execution Commands
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 space-y-1">
          <p className="font-semibold text-slate-900 dark:text-white mb-2">Python Flask + Scikit-learn Backend</p>
          <p>cd backend</p>
          <p>python -m venv venv</p>
          <p>venv\Scripts\activate</p>
          <p>pip install -r requirements.txt</p>
          <p>python app.py</p>
        </div>
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 space-y-1">
          <p className="font-semibold text-slate-900 dark:text-white mb-2">React + TypeScript + Vite Frontend</p>
          <p>npm install</p>
          <p>npm run dev</p>
          <p className="text-slate-500 pt-2">Frontend URL: http://localhost:3000</p>
          <p className="text-slate-500">Flask API URL: http://localhost:5000</p>
        </div>
      </div>
    </section>
  </div>
);
