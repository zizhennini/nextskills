#!/usr/bin/env python3
"""Report the local Espressif toolchain versions and compare them with the
skill's version baseline.

`SKILL.md` requires establishing the toolchain version before choosing an API;
this script does that step instead of leaving it to guesswork. It never changes
anything and works without a project, so it is safe to run first.

Usage:
  python scripts/check_env.py
  python scripts/check_env.py --idf D:/esp/esp-idf
  python scripts/check_env.py --json
"""

from __future__ import annotations

import argparse
import json
import os
import re
from pathlib import Path

BASELINE_IDF = "5.5.5"
BASELINE_ARDUINO_CORE = "3.x"
BASELINE_ESP8266_SDK = "3.x"
VERSION_FILE_LIMIT = 64 * 1024


def read(path: Path, limit: int = VERSION_FILE_LIMIT) -> str:
    try:
        if path.stat().st_size > limit:
            return ""
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def idf_version(idf: Path) -> tuple[str | None, str]:
    """Read the version from version.txt or esp_idf_version.h."""
    text = read(idf / "version.txt").strip()
    if text:
        return text.splitlines()[0].strip(), "version.txt"
    header = read(idf / "components" / "esp_common" / "include" / "esp_idf_version.h")
    parts = {}
    for key in ("MAJOR", "MINOR", "PATCH"):
        match = re.search(rf"#define\s+ESP_IDF_VERSION_{key}\s+(\d+)", header)
        if match:
            parts[key] = match.group(1)
    if len(parts) == 3:
        return f"{parts['MAJOR']}.{parts['MINOR']}.{parts['PATCH']}", "esp_idf_version.h"
    return None, "not found"


def candidate_idf_paths(explicit: str | None) -> list[Path]:
    candidates: list[Path] = []
    if explicit:
        candidates.append(Path(explicit))
    if os.environ.get("IDF_PATH"):
        candidates.append(Path(os.environ["IDF_PATH"]))
    for base in (
        Path("D:/Backup/Espressif/Espressif/frameworks"),
        Path("C:/Espressif/frameworks"),
        Path.home() / "esp",
        Path.home() / ".espressif" / "frameworks",
    ):
        if base.is_dir():
            candidates.extend(sorted(base.glob("esp-idf*")))
    return [path for path in candidates if path.is_dir()]


def compare(actual: str | None, baseline: str) -> str:
    if actual is None:
        return "unknown"
    try:
        major = int(actual.split(".", 1)[0])
        base_major = int(baseline.split(".", 1)[0])
    except ValueError:
        return "unknown"
    if major == base_major:
        return "same-major"
    return "older-major" if major < base_major else "newer-major"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--idf", help="Explicit ESP-IDF path")
    parser.add_argument("--json", action="store_true", help="Emit JSON")
    args = parser.parse_args()

    found = []
    seen: set[str] = set()
    for path in candidate_idf_paths(args.idf):
        key = str(path.resolve()).lower()
        if key in seen:
            continue
        seen.add(key)
        version, source = idf_version(path)
        if version:
            found.append({"path": str(path), "version": version, "source": source,
                          "relative_to_baseline": compare(version, BASELINE_IDF)})

    report = {
        "baseline": {
            "esp_idf": BASELINE_IDF,
            "arduino_core": BASELINE_ARDUINO_CORE,
            "esp8266_rtos_sdk": BASELINE_ESP8266_SDK,
        },
        "esp_idf": found,
        "notes": [
            "Skill content is verified against the baseline; a different checkout may rename or remove APIs.",
            "Arduino core and ESP8266 RTOS SDK versions live in the project (platformio.ini / core package), not here.",
            "Run scripts/verify_against_idf.py --idf <path> to re-check symbols against a specific checkout.",
        ],
    }

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0

    print(f"baseline: ESP-IDF {BASELINE_IDF}, Arduino core {BASELINE_ARDUINO_CORE}, ESP8266 RTOS SDK {BASELINE_ESP8266_SDK}")
    if not found:
        print("ESP-IDF: not found (pass --idf or set IDF_PATH)")
        return 0
    for item in found:
        print(f"ESP-IDF: {item['version']}  [{item['path']}]  vs baseline: {item['relative_to_baseline']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())