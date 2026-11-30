#!/usr/bin/env python3
"""Verify skill symbols against a real ESP-IDF checkout.

`check_recipe_symbols.py` answers "is this symbol mentioned in the skill's own
files" — which proves nothing about whether the API exists. This script answers
the stronger question: does the identifier exist in an actual ESP-IDF tree?

Indexes built from the checkout:

  identifiers   every token in every header under components/
  components    component directory names under components/
  configs       CONFIG_* symbols declared in any Kconfig file
  headers       header paths, both repo-relative and include/-relative
  cmake         identifiers from tools/cmake/ (REQUIRES, idf_component_register, ...)
  examples      identifiers from examples/ (recipes legitimately use app-level helpers)

A backticked token is reported only when none of these match. Shorthand such as
`SEARCH_RES_EVT` for `ESP_GATTC_SEARCH_RES_EVT` matches by suffix and is counted
separately as shorthand rather than as a finding, because flagging every
abbreviation buries the real errors.

Usage:
  python scripts/verify_against_idf.py --idf D:/path/to/esp-idf
  python scripts/verify_against_idf.py --idf ... --glob "repos/esp-idf/**/*.md"
  python scripts/verify_against_idf.py --idf ... --json > report.json

Exit code 1 only with --strict.
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

IDENTIFIER = re.compile(r"\b[A-Za-z_][A-Za-z0-9_]{2,}\b")
BACKTICK = re.compile(r"`([^`\n]{1,90})`")
CONFIG_SYMBOL = re.compile(r"^\s*(?:menu)?config\s+([A-Za-z0-9_]+)\s*$")
HEADER_PATH = re.compile(r"^[A-Za-z0-9_./-]+\.(?:h|hpp|hh)$")
FENCE = re.compile(r"^\s*```")
MAX_BYTES = 2 * 1024 * 1024

# Prose words and CMake/Doc terms that are never APIs on their own.
PROSE = {
    "and", "the", "for", "with", "from", "use", "see", "not", "all", "one",
    "api", "sdk", "idf", "app", "main", "task", "void", "int", "bool", "char",
    "true", "false", "null", "none", "auto", "static", "const", "struct",
    "draft", "source", "value", "level", "mode", "note", "step", "path", "file",
}
# Files whose backticks are navigation lists rather than API claims.
SKIP_FILES = {"CHANGELOG.md"}


def read_text(path: Path, limit: int | None = MAX_BYTES) -> str:
    try:
        if limit is not None and path.stat().st_size > limit:
            return ""
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return


def collect(root: Path, patterns: tuple[str, ...], suffixes: tuple[str, ...], limit: int | None) -> set[str]:
    """Identifiers from every matching file under root."""
    found: set[str] = set()
    if not root.is_dir():
        return found
    for pattern in patterns:
        for path in root.glob(pattern):
            if not path.is_file() or path.suffix.lower() not in suffixes:
                continue
            text = read_text(path, limit)
            if text:
                found.update(IDENTIFIER.findall(text))
    return found


def build_index(idf: Path, with_examples: bool) -> dict[str, set[str]]:
    components = idf / "components"
    if not components.is_dir():
        raise SystemExit(f"not an ESP-IDF tree (no components/): {idf}")

    identifiers: set[str] = set()
    configs: set[str] = set()
    headers: set[str] = set()
    names: set[str] = set()
    labels: set[str] = set()

    def scan_kconfig(path: Path) -> None:
        for line in read_text(path).splitlines():
            match = CONFIG_SYMBOL.match(line)
            if match:
                configs.add(f"CONFIG_{match.group(1)}")

    # Root-level Kconfig files hold the compiler, target, and log options.
    for path in idf.glob("Kconfig*"):
        if path.is_file():
            scan_kconfig(path)
    # tools/ carries esptool_py, openocd, and similar project-level Kconfigs.
    for path in (idf / "tools").rglob("Kconfig*"):
        if path.is_file():
            scan_kconfig(path)

    for component in components.iterdir():
        if not component.is_dir():
            continue
        names.add(component.name)
        for path in component.rglob("*"):
            if not path.is_file():
                continue
            suffix = path.suffix.lower()
            if suffix in {".h", ".hpp", ".hh"}:
                text = read_text(path)
                if text:
                    identifiers.update(IDENTIFIER.findall(text))
                parts = path.parts
                try:
                    index = len(parts) - 1 - parts[::-1].index("include")
                except ValueError:
                    index = -1
                if index >= 0:
                    headers.add("/".join(parts[index + 1:]))
                headers.add(path.relative_to(idf).as_posix())
            elif path.name == "Kconfig" or path.name.startswith("Kconfig."):
                scan_kconfig(path)

    cmake = collect(idf / "tools" / "cmake", ("**/*.cmake",), (".cmake",), MAX_BYTES)
    cmake |= collect(idf / "tools", ("idf_py_actions/*.py", "*.py"), (".py",), MAX_BYTES)

    examples: set[str] = set()
    if with_examples:
        examples = collect(idf / "examples", ("**/*",), (".c", ".h", ".cpp", ".hpp"), MAX_BYTES)
        # Example projects are named after the feature they demonstrate, and
        # recipes legitimately cite them by name (hello_world, a2dp_sink_stream).
        for directory in (idf / "examples").rglob("*"):
            if directory.is_dir():
                examples.add(directory.name)
                examples.update(directory.name.split("_"))
        for path in (idf / "examples").rglob("Kconfig*"):
            if path.is_file():
                scan_kconfig(path)
        # Partition labels (ota_0, ota_1, factory) come from CSV descriptions.
        for path in (idf / "examples").rglob("partitions*.csv"):
            for line in read_text(path, 64 * 1024).splitlines():
                if line.strip() and not line.startswith("#") and "," in line:
                    label = line.split(",", 1)[0].strip()
                    if label:
                        labels.add(label)

    return {
        "identifiers": identifiers | cmake | examples | labels,
        "components": names,
        "configs": configs,
        "headers": headers,
        "examples": examples,
        "cmake": cmake,
        "labels": labels,
    }


def classify(token: str) -> tuple[str, str] | None:
    """Return (kind, value) for a backticked token worth checking, else None."""
    token = token.strip()
    token = re.sub(r"\(\s*\)$", "", token).strip()
    token = re.sub(r"=[01yn]$", "", token)  # CONFIG_FOO=y
    token = token.rstrip("()[],;:")
    if not token or " " in token or token.startswith(("http", "-", "#", "$", "!")):
        return None
    if "..." in token or re.fullmatch(r"COM\d+", token, re.I):
        return None
    if token.endswith((".md", ".c", ".cpp", ".txt", ".yml", ".yaml", ".csv", ".py", ".rst", ".json")):
        return None
    if token.startswith("CONFIG_"):
        return ("config", token)
    if HEADER_PATH.match(token) and "/" in token:
        return ("header", token)
    if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", token):
        if token.lower() in PROSE or len(token) < 4:
            return None
        return ("symbol", token)
    return None


def build_tail_index(index: dict[str, set[str]]) -> dict[str, list[str]]:
    """Bucket candidates by their last three characters for cheap suffix probes."""
    pool: set[str] = set(index["configs"]) | set(index["components"])
    for candidate in index["identifiers"]:
        if len(candidate) >= 6 and "_" in candidate:
            pool.add(candidate)
    buckets: dict[str, list[str]] = {}
    for candidate in pool:
        buckets.setdefault(candidate[-3:], []).append(candidate)
    return buckets


def ends_with_any(token: str, tail_index: dict[str, list[str]]) -> bool:
    """True when the token abbreviates a real symbol (create_default_wifi_sta)."""
    if len(token) < 5:
        return False
    upper = token.upper()
    return any(candidate.upper().endswith(upper) for candidate in tail_index.get(token[-3:], ()))


def check_file(path: Path, index: dict[str, set[str]], ignored: set[str], suffix_pool: list[str], shorthand_cache: dict[str, bool]) -> tuple[list[dict[str, object]], int]:
    findings: list[dict[str, object]] = []
    shorthand = 0
    text = read_text(path)
    if not text:
        return findings, shorthand
    in_fence = False
    for lineno, line in enumerate(text.splitlines(), start=1):
        if FENCE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        for raw in BACKTICK.findall(line):
            classified = classify(raw)
            if classified is None:
                continue
            kind, value = classified
            if kind == "config":
                if value.endswith("*"):
                    prefix = value[:-1]
                    found = any(config.startswith(prefix) for config in index["configs"])
                else:
                    found = value in index["configs"] or value in index["identifiers"]
            elif kind == "header":
                found = (
                    value in index["headers"]
                    or any(h.endswith("/" + value) for h in index["headers"])
                )
            else:
                found = value in index["identifiers"] or value in index["components"] or value in index["configs"]
            if found:
                continue
            if kind == "symbol":
                if value not in shorthand_cache:
                    shorthand_cache[value] = ends_with_any(value, suffix_pool)
                if shorthand_cache[value]:
                    shorthand += 1
                    continue
            if value in ignored:
                continue
            findings.append({"file": str(path), "line": lineno, "kind": kind, "token": value})
    return findings, shorthand


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("root", nargs="?", default=".", help="Skill root directory")
    parser.add_argument("--idf", required=True, help="Path to an ESP-IDF checkout")
    parser.add_argument("--glob", default="repos/esp-idf/**/*.md", help="Markdown glob relative to the skill root")
    parser.add_argument("--json", action="store_true", help="Emit JSON instead of text")
    parser.add_argument("--strict", action="store_true", help="Exit 1 when anything is unverified")
    parser.add_argument("--no-examples", action="store_true", help="Do not index examples/ (fewer false positives, more findings)")
    parser.add_argument("--config-only", action="store_true", help="Only check CONFIG_* tokens (safe across non-IDF modules)")
    parser.add_argument("--ignore", default="resources/.verify-ignore", help="File listing known-benign tokens, one per line")
    parser.add_argument("--max-findings", type=int, default=200)
    args = parser.parse_args()

    root = Path(args.root).resolve()
    idf = Path(args.idf).resolve()
    ignored: set[str] = set()
    ignore_path = root / args.ignore
    if ignore_path.is_file():
        for line in ignore_path.read_text(encoding="utf-8").splitlines():
            token = line.split("#", 1)[0].strip()
            if token:
                ignored.add(token)
    index = build_index(idf, not args.no_examples)
    if not args.json:
        print(
            f"indexed {idf.name}: {len(index['identifiers'])} identifiers "
            f"({len(index['cmake'])} cmake, {len(index['examples'])} examples), "
            f"{len(index['components'])} components, {len(index['configs'])} configs, "
            f"{len(index['headers'])} header paths"
        )

    findings: list[dict[str, object]] = []
    shorthand = 0
    suffix_pool = build_tail_index(index)
    shorthand_cache: dict[str, bool] = {}
    files = [path for path in sorted(root.glob(args.glob)) if path.name not in SKIP_FILES]
    for path in files:
        results, count = check_file(path, index, ignored, suffix_pool, shorthand_cache)
        if args.config_only:
            results = [item for item in results if item["kind"] == "config"]
        findings.extend(results)
        shorthand += count

    if args.json:
        print(json.dumps({
            "idf": str(idf), "glob": args.glob, "files": len(files),
            "shorthand": shorthand, "findings": findings,
        }, indent=2, ensure_ascii=False))
    else:
        for finding in findings[: max(args.max_findings, 0)]:
            relative = Path(str(finding["file"])).relative_to(root)
            print(f"UNVERIFIED: {relative}:{finding['line']} [{finding['kind']}] {finding['token']}")
        if len(findings) > args.max_findings:
            print(f"UNVERIFIED: ... {len(findings) - args.max_findings} more")
        status = "FAILED" if findings and args.strict else "OK"
        print(f"{status}: {len(files)} files, {len(findings)} unverified, {shorthand} shorthand")

    return 1 if findings and args.strict else 0


if __name__ == "__main__":
    raise SystemExit(main())