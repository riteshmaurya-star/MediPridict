# Windows 11 Installation & Troubleshooting Guide

## Prerequisites
- Python 3.10 or 3.11
- Node.js 18+ and npm
- Hardware: Intel Core Ultra 5 225H (or any modern x64 CPU), 16 GB RAM, Windows 11

## Backend Installation
```bat
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

## Frontend Installation
```bat
npm install
npm run dev
```

## Troubleshooting
- **Port 3000 or 5000 already in use**: Close previous terminal processes or update the port in `app.py` / `vite.config.ts`.
- **Excel upload fails**: Ensure `openpyxl` is installed inside `venv`.
- **Prediction disabled**: Import a compatible dataset for that cancer type and train at least one supervised model first.
