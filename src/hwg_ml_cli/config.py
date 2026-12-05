"""
Configuration constants for the CLI.
"""

import json
import os
from pathlib import Path

# API Configuration
BASE_URL = "https://cms.h4hn.de"
API_COURSES = f"{BASE_URL}/api/courses"
API_LECTURES = f"{BASE_URL}/api/lectures"
DEFAULT_COURSE = "C29331 Machine Learning"
DEFAULT_SUBMISSION_SERVER = "https://submissions.h4hn.de"


def _config_path() -> Path:
    config_home = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
    return config_home / "hwg-ml" / "config.json"


def _load_config() -> dict:
    config_path = _config_path()
    if not config_path.exists():
        return {}
    with config_path.open(encoding="utf-8") as config_file:
        return json.load(config_file)


def _save_config(config: dict) -> None:
    config_path = _config_path()
    config_path.parent.mkdir(parents=True, exist_ok=True)
    with config_path.open("w", encoding="utf-8") as config_file:
        json.dump(config, config_file)
    config_path.chmod(0o600)


def get_submission_token() -> str | None:
    return _load_config().get("submission_token")


def set_submission_token(token: str) -> None:
    config = _load_config()
    config["submission_token"] = token
    _save_config(config)


def get_submission_server() -> str:
    return _load_config().get("submission_server", DEFAULT_SUBMISSION_SERVER)


def set_submission_server(server: str) -> None:
    config = _load_config()
    config["submission_server"] = server
    _save_config(config)
