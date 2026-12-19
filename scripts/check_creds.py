#!/usr/bin/env python
r"""Kavach V2 credential probe -- masked, read-only status report.

Reads credentials from the project .env and from the sibling Cred directory
(default: ..\..\Cred relative to the repo root, i.e. Hackthone!\Cred) and runs
safe, cheap, read-only checks. It never prints or writes a full secret: every
credential value is shown only as first 6 + "..." + last 4 characters.

Usage:
    .venv\Scripts\python.exe scripts\check_creds.py
    .venv\Scripts\python.exe scripts\check_creds.py --skip-chat
    .venv\Scripts\python.exe scripts\check_creds.py --json
    .venv\Scripts\python.exe scripts\check_creds.py --cred-dir "C:\path\to\Cred"

Environment:
    KAVACH_CRED_DIR   override the Cred directory.
    KAVACH_PG8000     optional directory containing the pure-Python pg8000
                      package; when present, the Neon probe runs "SELECT 1".

Nothing here writes to any remote service. GitHub checks are GET /user only.
Vercel is whoami only. No deploy, no push, no repo mutation.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import socket
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CRED_DIR = ROOT.parent.parent / "Cred"
TIMEOUT_S = 15
SECRETS: list[str] = []  # every known secret value, used to redact any output


def mask(value: str) -> str:
    value = (value or "").strip()
    if not value:
        return "(empty)"
    if len(value) <= 10:
        return value[:2] + "..." + value[-2:]
    return value[:6] + "..." + value[-4:]


def register(secret: str) -> str:
    secret = (secret or "").strip()
    if len(secret) >= 8 and secret not in SECRETS:
        SECRETS.append(secret)
    return secret


def redact(text: str) -> str:
    out = str(text)
    for s in sorted(SECRETS, key=len, reverse=True):
        if s and s in out:
            out = out.replace(s, mask(s))
    # Belt and braces: mask obvious key shapes even if they were not registered.
    out = re.sub(r"\b(nvapi-[A-Za-z0-9_\-]{8,}|sk-[A-Za-z0-9_\-]{8,}|gh[pousr]_[A-Za-z0-9]{10,}|"
                 r"hf_[A-Za-z0-9]{10,}|KGAT_[A-Za-z0-9]{10,}|vcp_[A-Za-z0-9]{10,}|vck_[A-Za-z0-9]{10,}|"
                 r"AQ\.[A-Za-z0-9_\-]{10,}|monid_[A-Za-z0-9]{10,}|npg_[A-Za-z0-9]{6,}|s2k-[A-Za-z0-9\-]{6,})",
                 lambda m: mask(m.group(0)), out)
    out = re.sub(r"(postgres(?:ql)?://[^:\s/]+:)([^@\s]+)(@)", lambda m: m.group(1) + "***" + m.group(3), out)
    return out


def read_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""


def load_env(path: Path) -> dict:
    values: dict[str, str] = {}
    for line in read_text(path).splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        values[key.strip()] = value
    return values


def first_match(pattern: str, text: str, flags: int = 0) -> str:
    m = re.search(pattern, text, flags)
    return m.group(1).strip() if m and m.lastindex else (m.group(0).strip() if m else "")


def http(method: str, url: str, *, headers: dict | None = None, body: dict | None = None,
         timeout: int = TIMEOUT_S) -> tuple[int, str, float]:
    """Return (status, body_snippet, elapsed_ms). status=0 on transport error."""
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(200_000).decode("utf-8", "replace")
            return resp.status, raw, (time.perf_counter() - started) * 1000
    except urllib.error.HTTPError as exc:
        try:
            raw = exc.read(200_000).decode("utf-8", "replace")
        except Exception:
            raw = ""
        return exc.code, raw, (time.perf_counter() - started) * 1000
    except Exception as exc:  # transport error
        return 0, f"{type(exc).__name__}: {exc}", (time.perf_counter() - started) * 1000


def short(text: str, n: int = 140) -> str:
    text = re.sub(r"\s+", " ", redact(text)).strip()
    return text[:n]


class Report:
    def __init__(self) -> None:
        self.rows: list[dict] = []

    def add(self, service: str, source: str, identifier: str, status: str, detail: str, relevance: str) -> None:
        row = {"service": service, "source": source, "identifier": identifier, "status": status,
               "detail": detail, "relevance": relevance}
        self.rows.append(row)
        mark = {"verified": "OK  ", "tcp-only": "TCP ", "not-needed": "--  ", "not-tested": "--  ",
                "invalid": "FAIL", "unreachable": "ERR ", "unverified": "??  "}.get(status, "??  ")
        print(f"[{mark}] {service:<24} {identifier:<34} {detail}")
        if relevance:
            print(f"        source: {source} | use: {relevance}")


# --------------------------------------------------------------------------- probes
def probe_nvidia(env: dict, rep: Report, skip_chat: bool) -> None:
    key = register(env.get("NVIDIA_API_KEY", ""))
    base = env.get("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1").rstrip("/")
    if not key:
        rep.add("NVIDIA NIM", ".env NVIDIA_API_KEY", "(missing)", "not-tested", "no key configured", "primary LLM")
        return
    hdr = {"Authorization": f"Bearer {key}"}
    status, body, ms = http("GET", f"{base}/models", headers=hdr)
    detail = ""
    if status == 200:
        try:
            ids = [m.get("id", "") for m in json.loads(body).get("data", [])]
            detail = f"models={len(ids)} ({round(ms)} ms)"
            if skip_chat:
                rep.add("NVIDIA NIM", "Nvidia.txt + .env", mask(key), "verified", detail + "; chat skipped", "primary LLM (KAVACH_NIM_MODELS)")
                return
            primary = env.get("KAVACH_NIM_MODELS", "nvidia/nemotron-3.5-lightning-30b-a3b").split(",")[0].strip()
            extra = {"chat_template_kwargs": {"enable_thinking": False}} if "nemotron" in primary else {}
            payload = {"model": primary, "messages": [{"role": "user", "content": "Reply with OK."}],
                       "max_tokens": 12, "temperature": 0, **extra}
            cs, cb, cms = http("POST", f"{base}/chat/completions", headers={**hdr, "Content-Type": "application/json"}, body=payload, timeout=40)
            if cs == 200:
                try:
                    content = (json.loads(cb).get("choices") or [{}])[0].get("message", {}).get("content", "")
                except Exception:
                    content = ""
                detail += f"; chat {primary} -> 200 in {round(cms)} ms (content={content[:20]!r})"
                rep.add("NVIDIA NIM", "Nvidia.txt + .env", mask(key), "verified", detail, "primary LLM chain (KAVACH_NIM_MODELS)")
            else:
                detail += f"; chat {primary} -> HTTP {cs}: {short(cb, 80)}"
                rep.add("NVIDIA NIM", "Nvidia.txt + .env", mask(key), "invalid", detail, "primary LLM chain")
        except Exception as exc:
            rep.add("NVIDIA NIM", "Nvidia.txt + .env", mask(key), "unverified", f"models 200 but parse error: {type(exc).__name__}", "primary LLM")
    else:
        rep.add("NVIDIA NIM", "Nvidia.txt + .env", mask(key), "invalid", f"GET /models -> HTTP {status}: {short(body, 100)}", "primary LLM")


def probe_tokenrouter(env: dict, rep: Report, skip_chat: bool) -> None:
    key = register(env.get("FALLBACK_API_KEY", ""))
    base = env.get("FALLBACK_BASE_URL", "https://api.tokenrouter.com/v1").rstrip("/")
    if not key:
        rep.add("TokenRouter", ".env FALLBACK_API_KEY", "(missing)", "not-tested", "no key configured", "fallback LLM")
        return
    hdr = {"Authorization": f"Bearer {key}"}
    status, body, ms = http("GET", f"{base}/models", headers=hdr)
    if status != 200:
        rep.add("TokenRouter", "Nvidia.txt + .env", mask(key), "invalid", f"GET /models -> HTTP {status}: {short(body, 100)}", "fallback LLM")
        return
    try:
        ids = [m.get("id", "") for m in json.loads(body).get("data", [])]
    except Exception:
        ids = []
    models = env.get("FALLBACK_MODELS", "deepseek/deepseek-v4.1-flash-1214-free")
    model = models.split(",")[0].strip()
    detail = f"models={len(ids)} [{', '.join(ids[:4])}]"
    if skip_chat:
        rep.add("TokenRouter", "Nvidia.txt + .env", mask(key), "verified", detail + "; chat skipped", "fallback LLM (FALLBACK_MODELS)")
        return
    payload = {"model": model, "messages": [{"role": "user", "content": "Reply with OK."}], "max_tokens": 16, "temperature": 0}
    cs, cb, cms = http("POST", f"{base}/chat/completions", headers={**hdr, "Content-Type": "application/json"}, body=payload, timeout=50)
    if cs == 200:
        rep.add("TokenRouter", "Nvidia.txt + .env", mask(key), "verified",
                f"{detail}; chat {model} -> 200 in {round(cms)} ms (free model can be slow; allow 20-30 s timeout)",
                "fallback LLM (FALLBACK_MODELS)")
    else:
        rep.add("TokenRouter", "Nvidia.txt + .env", mask(key), "invalid",
                f"{detail}; chat {model} -> HTTP {cs}: {short(cb, 100)}", "fallback LLM")


def probe_hf(env: dict, rep: Report) -> None:
    key = register(env.get("HF_TOKEN", ""))
    source = ".env HF_TOKEN"
    if not key:
        key = register(first_match(r"(hf_[A-Za-z0-9]+)", read_text(CRED_DIR / "hugging face.txt")))
        source = "hugging face.txt"
    if not key:
        rep.add("Hugging Face", "hugging face.txt", "(missing)", "not-tested", "no token found", "optional: Whisper/Piper model downloads")
        return
    status, body, ms = http("GET", "https://huggingface.co/api/whoami-v2", headers={"Authorization": f"Bearer {key}"})
    if status == 200:
        try:
            data = json.loads(body)
            who = data.get("name", "?")
            kind = data.get("type", "?")
            rep.add("Hugging Face", source, mask(key), "verified", f"whoami-v2 -> 200 ({round(ms)} ms); user={who}, type={kind}", "optional: Whisper/Piper model downloads (HF_TOKEN)")
        except Exception:
            rep.add("Hugging Face", source, mask(key), "verified", "whoami-v2 -> 200", "optional: Whisper/Piper model downloads")
    else:
        rep.add("Hugging Face", source, mask(key), "invalid", f"whoami-v2 -> HTTP {status}: {short(body, 90)}", "optional: Whisper/Piper model downloads")


def probe_github(rep: Report, name: str, source: str, key: str, account_hint: str) -> None:
    key = register(key)
    if not key:
        rep.add(name, source, "(missing)", "not-tested", "no token found", "not needed for local demo; deploy/push is lead-only")
        return
    status, body, ms = http("GET", "https://api.github.com/user",
                            headers={"Authorization": f"Bearer {key}", "Accept": "application/vnd.github+json",
                                     "User-Agent": "kavach-check-creds"})
    if status == 200:
        try:
            data = json.loads(body)
            login = data.get("login", "?")
            name_disp = data.get("name") or ""
            detail = f"GET /user -> 200; login={login}"
            if name_disp:
                detail += f" ({name_disp})"
            if account_hint and account_hint.lower() != str(login).lower():
                detail += f"; NOTE file mentions {account_hint}"
            rep.add(name, source, mask(key), "verified", detail, "not needed at runtime; push/deploy is lead-only (read-only check)")
        except Exception:
            rep.add(name, source, mask(key), "verified", "GET /user -> 200", "not needed at runtime")
    elif status == 401:
        rep.add(name, source, mask(key), "invalid", "GET /user -> 401 (token expired or revoked)", "not needed at runtime")
    else:
        rep.add(name, source, mask(key), "unverified", f"GET /user -> HTTP {status}: {short(body, 80)}", "not needed at runtime")


def probe_vercel(env: dict, rep: Report) -> None:
    text = read_text(CRED_DIR / "vercel.txt")
    token = register(first_match(r"(vcp_[A-Za-z0-9]+)", text))
    if not token:
        rep.add("Vercel", "vercel.txt", "(missing)", "not-tested", "no vcp_ token found", "deployment (vercel.json + api/index.py); deploy is lead-only")
        return
    # API whoami first (no CLI dependency)
    status, body, ms = http("GET", "https://api.vercel.com/v2/user", headers={"Authorization": f"Bearer {token}"})
    user = ""
    if status == 200:
        try:
            u = json.loads(body).get("user", {})
            user = u.get("username") or u.get("email") or ""
            uid = u.get("id", "")
            detail = f"GET /v2/user -> 200 ({round(ms)} ms); user={user}" + (f" (id {uid})" if uid else "")
        except Exception:
            detail = "GET /v2/user -> 200"
        cli_note = ""
        cli = shutil.which("vercel")
        if cli:
            try:
                env2 = dict(os.environ)
                env2["VERCEL_TOKEN"] = token
                env2["VERCEL_TELEMETRY_DISABLED"] = "1"
                proc = subprocess.run([cli, "whoami"], capture_output=True, text=True, timeout=60, env=env2)
                out = redact((proc.stdout or "") + " " + (proc.stderr or "")).strip()
                out = re.sub(r"\s+", " ", out)[:120]
                cli_note = f"; vercel whoami -> exit {proc.returncode}: {out}"
            except Exception as exc:
                cli_note = f"; vercel whoami failed: {type(exc).__name__}"
        rep.add("Vercel", "vercel.txt", mask(token), "verified", detail + cli_note, "deployment (vercel.json + api/index.py); do not deploy until lead approves")
    else:
        rep.add("Vercel", "vercel.txt", mask(token), "invalid", f"GET /v2/user -> HTTP {status}: {short(body, 100)}", "deployment")
    aikey = register(first_match(r"(vck_[A-Za-z0-9]+)", text))
    if aikey:
        rep.add("Vercel AI Gateway", "vercel.txt", mask(aikey), "not-needed", "not probed (would spend AI credits); not used by Kavach", "not needed: LLM chain is NVIDIA -> TokenRouter -> offline templates")


def probe_neon(rep: Report) -> None:
    text = read_text(CRED_DIR / "neon.txt")

    def extract(name: str) -> str:
        m = re.search(rf"^{name}\s*=\s*\"?([^\"\r\n]+)\"?\s*$", text, re.M)
        return (m.group(1).strip().strip('"') if m else "")

    url = extract("DATABASE_URL") or extract("DATABASE_URL_POOLED")
    if not url:
        rep.add("Neon Postgres", "neon.txt", "(missing)", "not-tested", "no DATABASE_URL found", "optional production DB; local demo uses SQLite")
        return
    for m in re.finditer(r"postgres(?:ql)?://[^:\s/]+:([^@\s]+)@", text):
        register(m.group(1))
    try:
        parsed = urllib.parse.urlparse(url)
        host = parsed.hostname or ""
        port = parsed.port or 5432
        user = parsed.username or ""
        dbname = (parsed.path or "/").lstrip("/") or "neondb"
        password = urllib.parse.unquote(parsed.password or "")
    except Exception as exc:
        rep.add("Neon Postgres", "neon.txt", "(unparseable)", "unverified", f"could not parse DATABASE_URL: {type(exc).__name__}", "optional production DB")
        return
    register(password)
    ident = f"postgresql://{user}:***@{host}/{dbname}"
    tcp_ok = False
    tcp_ms = 0.0
    tcp_detail = ""
    started = time.perf_counter()
    try:
        with socket.create_connection((host, port), timeout=TIMEOUT_S):
            tcp_ms = (time.perf_counter() - started) * 1000
            tcp_ok = True
            tcp_detail = f"TCP {host}:{port} reachable in {round(tcp_ms)} ms"
    except Exception as exc:
        tcp_detail = f"TCP {host}:{port} failed: {type(exc).__name__}: {short(str(exc), 60)}"

    sql_detail = ""
    sql_ok = False
    # Optional: real SELECT 1 with pure-Python pg8000 if it is importable.
    pg_path = os.environ.get("KAVACH_PG8000", "")
    if pg_path and pg_path not in sys.path:
        sys.path.insert(0, pg_path)
    try:
        import pg8000.dbapi  # type: ignore
        ctx = ssl.create_default_context()
        conn = pg8000.dbapi.connect(user=user, password=password, host=host, port=port,
                                    database=dbname, timeout=TIMEOUT_S, ssl_context=ctx)
        try:
            cur = conn.cursor()
            cur.execute("SELECT 1")
            row = cur.fetchone()
            sql_ok = bool(row and row[0] == 1)
            sql_detail = "; SQL SELECT 1 -> OK"
        finally:
            try:
                conn.close()
            except Exception:
                pass
    except ImportError:
        sql_detail = "; SQL check skipped (pg8000 not available; TCP check only)"
    except Exception as exc:
        sql_detail = f"; SQL SELECT 1 failed: {type(exc).__name__}: {short(str(exc), 90)}"

    # Unauthenticated HTTPS reachability of the Neon Data API endpoint, informational only.
    api_url = extract("NEON_AUTH_BASE_URL")
    https_detail = ""
    if api_url:
        hs, hb, hms = http("GET", api_url, timeout=10)
        https_detail = f"; HTTPS auth endpoint -> HTTP {hs or 'ERR'} ({round(hms)} ms)"
    if sql_ok:
        status = "verified"
    elif tcp_ok:
        status = "tcp-only"
    else:
        status = "unreachable"
    detail = tcp_detail + sql_detail + https_detail
    rep.add("Neon Postgres", "neon.txt", ident, status, detail, "optional production DB; local demo uses SQLite (KAVACH_CASES_DB)")

    # Inventory the rest of neon.txt without calling anything.
    for label, pattern in [("Neon S3 access key", r"AWS_ACCESS_KEY_ID\s*=\s*\"?([^\"\r\n]+)"), ("Neon S3 secret key", r"AWS_SECRET_ACCESS_KEY\s*=\s*\"?([^\"\r\n]+)"), ("Neon Realtime secret", r"NEON_REALTIME_SECRET\s*=\s*\"?([^\"\r\n]+)")]:
        val = register(first_match(pattern, text))
        if val:
            rep.add(label, "neon.txt", mask(val), "not-needed", "not probed; unused by Kavach V2", "not needed")


def probe_exa(rep: Report) -> None:
    text = read_text(CRED_DIR / "Nvidia.txt")
    key = register(first_match(r"Exa _ api key\s*=\s*([A-Za-z0-9_\-]+)", text))
    if not key:
        rep.add("Exa", "Nvidia.txt", "(missing)", "not-tested", "no Exa key found", "optional research/web search; not used at runtime")
        return
    payload = {"query": "UPI digital arrest fraud India", "numResults": 1, "type": "auto"}
    status, body, ms = http("POST", "https://api.exa.ai/search", headers={"x-api-key": key, "Content-Type": "application/json"}, body=payload, timeout=25)
    if status == 200:
        try:
            n = len(json.loads(body).get("results", []))
            rep.add("Exa", "Nvidia.txt", mask(key), "verified", f"POST /search numResults=1 -> 200 ({round(ms)} ms); results={n} (small paid call)", "optional research/web search; not used at runtime")
        except Exception:
            rep.add("Exa", "Nvidia.txt", mask(key), "verified", f"POST /search -> 200 ({round(ms)} ms)", "optional research/web search")
    else:
        rep.add("Exa", "Nvidia.txt", mask(key), "invalid", f"POST /search -> HTTP {status}: {short(body, 90)}", "optional research/web search")


def probe_openalex(rep: Report) -> None:
    text = read_text(CRED_DIR / "apikeysresearch.txt")
    key = register(first_match(r"openalex\s*-\s*([A-Za-z0-9_\-]+)", text))
    if not key:
        rep.add("OpenAlex", "apikeysresearch.txt", "(missing)", "not-tested", "no key found", "research only; not used at runtime")
        return
    q = urllib.parse.quote("digital arrest UPI fraud")
    url = f"https://api.openalex.org/works?search={q}&per-page=1&api_key={urllib.parse.quote(key)}"
    status, body, ms = http("GET", url)
    if status == 200:
        try:
            n = json.loads(body).get("meta", {}).get("count")
            rep.add("OpenAlex", "apikeysresearch.txt", mask(key), "verified", f"GET /works?per-page=1 -> 200 ({round(ms)} ms); count={n} (free tier)", "research only; not used at runtime")
        except Exception:
            rep.add("OpenAlex", "apikeysresearch.txt", mask(key), "verified", f"GET /works -> 200 ({round(ms)} ms)", "research only; not used at runtime")
    else:
        rep.add("OpenAlex", "apikeysresearch.txt", mask(key), "invalid", f"GET /works -> HTTP {status}: {short(body, 80)}", "research only; not used at runtime")


def probe_s2(rep: Report) -> None:
    text = read_text(CRED_DIR / "apikeysresearch.txt")
    key = register(first_match(r"S2 API Key:\s*([A-Za-z0-9\-]+)", text))
    if not key:
        rep.add("Semantic Scholar", "apikeysresearch.txt", "(missing)", "not-tested", "no S2 key found", "research only; not used at runtime")
        return
    q = urllib.parse.quote("digital arrest scam detection")
    url = f"https://api.semanticscholar.org/graph/v1/paper/search?query={q}&limit=1&fields=title,year"
    status, body, ms = http("GET", url, headers={"x-api-key": key})
    if status == 200:
        try:
            total = json.loads(body).get("total")
            rep.add("Semantic Scholar", "apikeysresearch.txt", mask(key), "verified", f"GET /paper/search?limit=1 -> 200 ({round(ms)} ms); total={total}", "research only; not used at runtime")
        except Exception:
            rep.add("Semantic Scholar", "apikeysresearch.txt", mask(key), "verified", f"GET /paper/search -> 200 ({round(ms)} ms)", "research only; not used at runtime")
    else:
        rep.add("Semantic Scholar", "apikeysresearch.txt", mask(key), "invalid", f"GET /paper/search -> HTTP {status}: {short(body, 80)}", "research only; not used at runtime")


def probe_kaggle(rep: Report) -> None:
    text = read_text(CRED_DIR / "kaggle.txt")
    key = register(first_match(r"(KGAT_[A-Za-z0-9]+)", text))
    if not key:
        rep.add("Kaggle", "kaggle.txt", "(missing)", "not-tested", "no KGAT_ token found", "not needed: Kavach uses synthetic data only")
        return
    # Try a read-only public listing endpoint; the token is a KGAT_ API token sent as Bearer.
    last = ""
    for url in ["https://www.kaggle.com/api/v1/datasets/list?user=kaggle&pageSize=1",
                "https://www.kaggle.com/api/v1/kernels/list?pageSize=1"]:
        status, body, ms = http("GET", url, headers={"Authorization": f"Bearer {key}", "User-Agent": "kavach-check-creds"})
        last = f"{url.split('/api/v1/')[1].split('?')[0]} -> HTTP {status} ({round(ms)} ms): {short(body, 80)}"
        if status in (200, 401, 403):
            break
    status_code = int(re.search(r"HTTP (\d{3})", last).group(1)) if re.search(r"HTTP (\d{3})", last) else 0
    if status_code == 200:
        rep.add("Kaggle", "kaggle.txt", mask(key), "verified", last, "not needed: Kavach uses synthetic data only")
    else:
        rep.add("Kaggle", "kaggle.txt", mask(key), "unverified", last + " (check endpoint/auth scheme; not required for Kavach)", "not needed: Kavach uses synthetic data only")


def probe_other_files(rep: Report) -> None:
    # Stitch (Google) -- classify only, never call.
    text = read_text(CRED_DIR / "Stich_apikey.txt")
    key = register(first_match(r"(AQ\.[A-Za-z0-9_\-]+)", text))
    rep.add("Google Stitch", "Stich_apikey.txt", mask(key) if key else "(missing)", "not-needed",
            "not probed (design/MCP tool, no Kavach runtime use)", "not needed: UI is hand-written static web/")

    # Terminal 3 testnet key -- classify only, never spend.
    text = read_text(CRED_DIR / "T3.txt")
    key = register(first_match(r"api key\s*-\s*(0x[0-9a-fA-F]+)", text))
    rep.add("Terminal 3 (T3N)", "T3.txt", mask(key) if key else "(missing)", "not-needed",
            "not probed (testnet agent/TEE platform; no Kavach runtime use)", "not needed")

    # Planet.com + PlantNet -- classify only, never call.
    text = read_text(CRED_DIR / "planet.txt") + "\n" + read_text(CRED_DIR / "neon.txt")
    client_id = register(first_match(r"PLANET_CLIENT_ID\s*=\s*\"?([^\"\r\n]+)", text))
    client_secret = register(first_match(r"PLANET_CLIENT_SECRET\s*=\s*\"?([^\"\r\n]+)", text))
    planet_key = register(first_match(r"api key\s*-\s*(PLAK[A-Za-z0-9]+)", text))
    plantnet = re.findall(r"api key(?:\s*2)?\s*(?:for\s+https://my\.plantnet\.org/settings/api-key)?\s*(?:is\s+)?api key\s*-\s*([A-Za-z0-9]{20,})", text)
    if planet_key or client_id:
        rep.add("Planet.com", "planet.txt + neon.txt", ", ".join(x for x in [mask(planet_key) if planet_key else "", mask(client_id) if client_id else ""] if x), "not-needed",
                "not probed (satellite imagery account; no Kavach runtime use)", "not needed")
    if client_secret:
        rep.add("Planet.com OAuth secret", "planet.txt + neon.txt", mask(client_secret), "not-needed", "not probed; unused", "not needed")
    if plantnet:
        rep.add("PlantNet", "planet.txt", ", ".join(mask(k) for k in plantnet[:2]), "not-needed",
                "not probed (plant identification API; no Kavach runtime use)", "not needed")

    # Monid -- classify only.
    text = read_text(CRED_DIR / "monid.txt")
    key = register(first_match(r"api key\s*=\s*([A-Za-z0-9_\-]+)", text))
    rep.add("Monid", "monid.txt", mask(key) if key else "(missing)", "not-needed",
            "not probed (monid.ai assistant; no Kavach runtime use)", "not needed")

    # meta-files that are not credentials
    rep.add("(not a credential)", "masterallwaysuse.txt", "-", "not-needed",
            "autonomous-agent prompt/directive notes; contains no API keys", "not needed")
    rep.add("(empty placeholder)", "Nvidia.txt", "-", "not-needed",
            "DEEPSEEK_API_KEY= is empty in the file; DeepSeek direct API not configured", "not needed")
    rep.add("Google OAuth client", "vercel.txt", mask(first_match(r"Client ID\s*-\s*([A-Za-z0-9_\-]+)", read_text(CRED_DIR / "vercel.txt"))) or "-", "not-needed",
            "OAuth desktop client + secret in vercel.txt; not probed; unused by Kavach", "not needed")


def main() -> int:
    global CRED_DIR
    parser = argparse.ArgumentParser(description="Masked credential status report for Kavach V2")
    parser.add_argument("--cred-dir", default=os.environ.get("KAVACH_CRED_DIR", str(DEFAULT_CRED_DIR)))
    parser.add_argument("--skip-chat", action="store_true", help="skip tiny LLM inference calls (models/whoami checks only)")
    parser.add_argument("--json", action="store_true", help="emit JSON instead of the table")
    args = parser.parse_args()
    CRED_DIR = Path(args.cred_dir)
    if not CRED_DIR.is_dir():
        print(f"Cred directory not found: {CRED_DIR}")
        return 2
    env = load_env(ROOT / ".env")
    REP = Report()
    print(f"Kavach credential probe -- read-only, masked. Cred dir: {CRED_DIR}")
    print("Running checks (NVIDIA, TokenRouter, Hugging Face, GitHub x2, Vercel, Neon, Exa, OpenAlex, Semantic Scholar, Kaggle)...")
    print("")
    probe_nvidia(env, REP, args.skip_chat)
    probe_tokenrouter(env, REP, args.skip_chat)
    probe_hf(env, REP)
    text_personal = read_text(CRED_DIR / "github_cred_hitansh_persional.txt")
    probe_github(REP, "GitHub (personal)", "github_cred_hitansh_persional.txt",
                 first_match(r"(ghp_[A-Za-z0-9]+)", text_personal),
                 first_match(r"github\.com/([A-Za-z0-9\-]+)", text_personal))
    text_terra = read_text(CRED_DIR / "Terracon_Github.txt")
    probe_github(REP, "GitHub (Terracon)", "Terracon_Github.txt",
                 first_match(r"(ghp_[A-Za-z0-9]+)", text_terra),
                 first_match(r"github\.com/([A-Za-z0-9\-]+)", text_terra))
    probe_vercel(env, REP)
    probe_neon(REP)
    probe_exa(REP)
    probe_openalex(REP)
    probe_s2(REP)
    probe_kaggle(REP)
    probe_other_files(REP)
    print("")
    counts: dict[str, int] = {}
    for row in REP.rows:
        counts[row["status"]] = counts.get(row["status"], 0) + 1
    print("Summary: " + ", ".join(f"{k}={v}" for k, v in sorted(counts.items())))
    if args.json:
        print(json.dumps(REP.rows, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
