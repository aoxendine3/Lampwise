"""Weekly upkeep for the Sophia Labs website and setup facts. Prints one line per problem; exits 1 if any.

Checks, against the live sources:
  1. Every model in site/models.json still exists in the Ollama library, is within 15% of its listed size,
     and its licence file still reads as the licence we list.
  2. The pinned Ollama runtime files still match the SHA-256 checksums we publish (GitHub asset digests).
  3. The GED facts the app shows (test times, pass mark) still appear on ged.com, and state policy pages
     still have the layout the app reads.
  4. Every link on the website still loads.
Standard library only.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"
UA = {"User-Agent": "sophia-labs-upkeep (+https://github.com/aoxendine3/sophia-labs)"}
LICENCE_TEXT = {"Apache-2.0": r"Apache License", "MIT": r"\bMIT\b|Permission is hereby granted"}
problems: list[str] = []


def get(url: str, headers: dict | None = None, limit: int = 3_000_000) -> tuple[int, bytes]:
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read(limit)
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:  # network trouble is reported, not fatal to the other checks
        return 0, str(e).encode()


def check_models(facts: dict) -> None:
    acc = {"Accept": "application/vnd.docker.distribution.manifest.v2+json"}
    for name, m in facts["models"].items():
        base, _, tag = name.partition(":")
        code, body = get(f"https://registry.ollama.ai/v2/library/{base}/manifests/{tag or 'latest'}", acc)
        if code != 200:
            problems.append(f"model {name}: not found in the Ollama library (HTTP {code})")
            continue
        layers = json.loads(body)["layers"]
        size = sum(x["size"] for x in layers) / 1e9
        if abs(size - m["size_gb"]) > 0.15 * m["size_gb"]:
            problems.append(f"model {name}: now {size:.1f} GB, the app and website say {m['size_gb']} GB")
        lic = [x for x in layers if x["mediaType"].endswith(".license")]
        if not lic:
            problems.append(f"model {name}: no licence file in the library any more")
            continue
        code, text = get(f"https://registry.ollama.ai/v2/library/{base}/blobs/{lic[0]['digest']}", limit=400_000)
        if code != 200 or not re.search(LICENCE_TEXT.get(m["licence"], re.escape(m["licence"])), text.decode("utf-8", "replace")):
            problems.append(f"model {name}: licence file no longer reads as {m['licence']} - check before recommending it")


def check_runtime(facts: dict) -> None:
    rt = facts["runtime"]
    code, body = get(f"https://api.github.com/repos/ollama/ollama/releases/tags/{rt['version']}",
                     {"Authorization": f"Bearer {os.environ['GH_TOKEN']}"} if os.environ.get("GH_TOKEN") else {})
    if code != 200:
        problems.append(f"runtime: Ollama release {rt['version']} not found (HTTP {code})")
        return
    assets = {a["name"]: a for a in json.loads(body)["assets"]}
    for f in rt["files"].values():
        a = assets.get(f["asset"])
        if not a:
            problems.append(f"runtime: {f['asset']} missing from Ollama {rt['version']}")
        elif a.get("digest") and a["digest"] != "sha256:" + f["sha256"]:
            problems.append(f"runtime: {f['asset']} checksum changed on GitHub - do not ship until explained")
        elif a.get("size") != f["bytes"]:
            problems.append(f"runtime: {f['asset']} size changed ({a.get('size')} bytes, expected {f['bytes']})")


def check_ged() -> None:
    def text(url):
        code, body = get(url, {"Accept": "text/html"})
        return code, re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", body.decode("utf-8", "replace")))
    code, t = text("https://www.ged.com/about_test/test_subjects/")
    for need in ("115 minutes", "150 minutes", "90 minutes", "70 minutes"):
        if need not in t:
            problems.append(f"GED: '{need}' no longer on the official test subjects page - update the app's test guide")
    code, t = text("https://www.ged.com/about_test/scores/")
    if "145" not in t:
        problems.append("GED: pass mark 145 no longer on the official scores page")
    for state in ("texas", "california", "indiana"):
        code, t = text(f"https://www.ged.com/policies/{state}/")
        if code != 200 or "Price & Payment" not in t.replace("&amp;", "&"):
            problems.append(f"GED: the {state} policy page changed layout or failed (HTTP {code}) - the app's guide may not read it")


def check_links() -> None:
    seen = set()
    for page in sorted(SITE.glob("*.html")):
        for url in re.findall(r'href="(https?://[^"#]+)', page.read_text()):
            if url in seen or "buy.stripe.com" in url:  # the daily health check covers checkout
                continue
            seen.add(url)
            code, _ = get(url, limit=1)
            if code == 0 or code >= 400 and code not in (403, 429):  # some sites refuse robots; that isn't a dead link
                problems.append(f"link: {url} on {page.name} returned {code or 'no answer'}")


if __name__ == "__main__":
    facts = json.loads((SITE / "models.json").read_text())
    for check in (check_models, check_runtime):
        check(facts)
    check_ged()
    check_links()
    for p in problems:
        print(p)
    print(f"{len(problems)} problem(s)")
    sys.exit(1 if problems else 0)
