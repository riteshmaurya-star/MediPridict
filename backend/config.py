import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.path.join(BASE_DIR, "database", "oncoresearch.db")
DATASETS_DIR = os.path.join(BASE_DIR, "datasets")
MODELS_DIR = os.path.join(BASE_DIR, "trained_models")

MAX_CONTENT_LENGTH = 15 * 1024 * 1024  # 15 MB upload cap for 16 GB RAM safety
ALLOWED_EXTENSIONS = {".csv", ".xlsx"}
DEFAULT_TEST_SIZE = 0.2
DEFAULT_RANDOM_SEED = 42

for directory in [os.path.dirname(DATABASE_PATH), DATASETS_DIR, MODELS_DIR]:
    os.makedirs(directory, exist_ok=True)
