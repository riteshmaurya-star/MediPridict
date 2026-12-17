# Dataset Sources & Manual Download Instructions

Datasets are never bulk-downloaded automatically to conserve SSD space and respect repository licenses.

## Public Repositories
- **Kaggle**: https://www.kaggle.com/datasets?search=cancer
- **UCI Machine Learning Repository**: https://archive.ics.uci.edu/
- **TCGA Genomic Data Commons**: https://portal.gdc.cancer.gov/
- **The Cancer Imaging Archive (TCIA)**: https://www.cancerimagingarchive.net/
- **cBioPortal**: https://www.cbioportal.org/
- **NCBI GEO**: https://www.ncbi.nlm.nih.gov/geo/

## Integrated Starter Datasets
1. **Breast Cancer Wisconsin (Diagnostic)**: 569 rows, 30 continuous cell-nuclei morphometry features, `diagnosis` (`M` / `B`).
2. **Lung Cancer Survey Dataset**: 309 rows, 15 demographic & symptom features, `LUNG_CANCER` (`YES` / `NO`).
3. **Cervical Cancer Risk Factors**: 400 rows, clinical history with intentional missing values (`?`) for imputation workflows, `Biopsy` (`0` / `1`).
4. **UCI Primary Tumor**: 339 rows, 17 categorical tumor-site indicators, `class`.

## Uploading Custom Datasets
1. Download a de-identified `.csv` or `.xlsx` dataset from one of the repositories above.
2. Open **Dataset Management** in the web interface.
3. Choose the matching cancer category and upload the file.
4. Inspect missing values and duplicates in **Dataset Explorer** before training.
