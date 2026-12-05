#!/usr/bin/env python3
"""Validation des contrats CT-01 a CT-04.

Outil reel : jsonschema 4.25.1 (Draft 2020-12) et PyYAML 6.0.3, deja presents
sur le poste. Aucune dependance n'est ajoutee au depot.

Deux jeux de cas :
  - instances reelles du referentiel : doivent passer ;
  - fixtures negatives : doivent etre refusees. Un schema qui accepte tout
    n'est pas un contrat ; le test prouve le rejet.

Code de sortie : 0 si tout passe, 1 sinon.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parents[2]

SCHEMAS = {
    "settings": ROOT / "core/settings/schema/settings-fragment.schema.json",
    "agent": ROOT / "core/agents/schema/agent.schema.json",
    "registry": ROOT / "core/mcp/schema/registry.schema.json",
    "catalog": ROOT / "core/models/catalog.schema.json",
    "memory": ROOT / "core/memory/record.schema.json",
}


def load_json(path: Path):
    # utf-8-sig : tolere un BOM UTF-8 (fichier reenregistre par PowerShell 5.1).
    with path.open(encoding="utf-8-sig") as handle:
        return json.load(handle)


def read_frontmatter(path: Path) -> dict:
    text = path.read_text(encoding="utf-8-sig")
    if not text.startswith("---"):
        raise ValueError(f"frontmatter absent: {path}")
    end = text.find("\n---", 3)
    if end == -1:
        raise ValueError(f"frontmatter non termine: {path}")
    data = yaml.safe_load(text[3:end])
    if not isinstance(data, dict):
        raise ValueError(f"frontmatter non objet: {path}")
    return data


def main() -> int:
    failures = 0
    checks = 0
    validators = {}

    for name, path in SCHEMAS.items():
        schema = load_json(path)
        Draft202012Validator.check_schema(schema)
        validators[name] = Draft202012Validator(schema, format_checker=FormatChecker())
        print(f"schema {name}: meta-valide ({path.name})")

    def check(kind: str, instance, label: str) -> None:
        nonlocal failures, checks
        checks += 1
        errors = sorted(validators[kind].iter_errors(instance), key=lambda e: list(e.path))
        if errors:
            failures += 1
            print(f"FAIL {label}")
            for error in errors[:5]:
                where = "/".join(str(part) for part in error.path) or "(racine)"
                print(f"  - {where}: {error.message}")
        else:
            print(f"ok   {label}")

    def expect_reject(kind: str, instance, label: str) -> None:
        nonlocal failures, checks
        checks += 1
        errors = list(validators[kind].iter_errors(instance))
        if errors:
            print(f"ok   rejet attendu: {label}")
        else:
            failures += 1
            print(f"FAIL rejet attendu mais instance acceptee: {label}")

    # Instances reelles
    check("settings", load_json(ROOT / "core/settings/base.json"), "core/settings/base.json")
    for path in sorted((ROOT / "core/settings/profiles").glob("*.json")):
        check("settings", load_json(path), path.relative_to(ROOT).as_posix())
    for path in sorted((ROOT / "os").glob("*/settings.fragment.json")):
        check("settings", load_json(path), path.relative_to(ROOT).as_posix())
    for path in sorted((ROOT / "machines").glob("*.json")):
        if path.name.endswith(".local.json"):
            continue
        check("settings", load_json(path), path.relative_to(ROOT).as_posix())
    for path in sorted((ROOT / "core/agents").glob("*.md")):
        if path.name == "README.md":
            continue
        try:
            instance = read_frontmatter(path)
        except Exception as error:
            checks += 1
            failures += 1
            print(f"FAIL {path.relative_to(ROOT).as_posix()}: {error}")
            continue
        check("agent", instance, path.relative_to(ROOT).as_posix())
    check("registry", load_json(ROOT / "core/mcp/registry.json"), "core/mcp/registry.json")
    catalog = ROOT / "core/models/catalog.json"
    if catalog.exists():
        check("catalog", load_json(catalog), "core/models/catalog.json")
    else:
        print("note catalogue absent: core/models/catalog.json (produit par P4-01)")

    # Fixtures negatives
    fixtures = ROOT / "tests/schemas/fixtures"
    check("memory", load_json(fixtures / "good-memory.json"), "fixtures/good-memory.json")
    expect_reject("settings", load_json(fixtures / "bad-settings.json"), "fixtures/bad-settings.json")
    expect_reject("agent", read_frontmatter(fixtures / "bad-agent.md"), "fixtures/bad-agent.md")
    expect_reject("registry", load_json(fixtures / "bad-registry.json"), "fixtures/bad-registry.json")
    expect_reject("catalog", load_json(fixtures / "bad-catalog.json"), "fixtures/bad-catalog.json")
    expect_reject("memory", load_json(fixtures / "bad-memory.json"), "fixtures/bad-memory.json")

    print(f"\nchecks={checks} failures={failures}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
