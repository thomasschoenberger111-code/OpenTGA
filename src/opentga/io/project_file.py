"""Native project file: human-readable JSON (diff-able in git)."""

from __future__ import annotations

import json

from ..core import Project


def save_project(project: Project, path: str) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(project.to_dict(), fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def load_project(path: str) -> Project:
    with open(path, encoding="utf-8") as fh:
        return Project.from_dict(json.load(fh))
