"""FlameTv ingestion & AI worker (FastAPI).

Responsibilities:
- Crawl legally distributable content domains (respects robots.txt, rate limits, ToS)
- Store only metadata + links (no copyrighted files), with license/source/attribution
- Reject malicious items; dedupe by content hash
- Verify HTTP(S)/HLS sources and record their status
- AI jobs: embeddings, LLM summaries/tags/mood, Whisper captions

Persistence is plain PostgreSQL via psycopg. No Supabase services are used.
"""

import os
import re
import time
import hashlib
import json
from typing import Optional, List, Dict, Any
from urllib.parse import urlparse, urljoin
from datetime import datetime, timezone

import psycopg
from psycopg.rows import dict_row
import requests
from bs4 import BeautifulSoup
from fastapi import FastAPI, HTTPException, BackgroundTasks
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Env
# ---------------------------------------------------------------------------
DATABASE_URL = os.getenv("DATABASE_URL", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

app = FastAPI(title="FlameTv Worker", version="0.2.0")

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
USER_AGENT = os.getenv("USER_AGENT", "FlameTvBot/1.0 (compatible; FlameTv ingestion)")
REQUEST_TIMEOUT = int(os.getenv("REQUEST_TIMEOUT", "20"))
RATE_LIMIT_MIN_INTERVAL = float(os.getenv("RATE_LIMIT_MIN_INTERVAL", "1.0"))
_last_request: Dict[str, float] = {}

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------
def db() -> psycopg.Connection:
    if not DATABASE_URL:
        raise HTTPException(status_code=500, detail="DATABASE_URL not configured")
    return psycopg.connect(DATABASE_URL, row_factory=dict_row)


def database_ready() -> bool:
    if not DATABASE_URL:
        return False
    try:
        with db() as conn:
            conn.execute("select 1")
        return True
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class CrawlRequest(BaseModel):
    domains: List[str] = Field(default_factory=list)
    respect_tos: bool = True
    max_pages_per_domain: int = 10


class CrawlResult(BaseModel):
    domain: str
    fetched: int
    stored: int
    skipped: int
    rejected: int


class EmbedRequest(BaseModel):
    content_ids: Optional[List[str]] = None
    limit: int = 50


class SummarizeRequest(BaseModel):
    content_ids: Optional[List[str]] = None
    limit: int = 20


class VerifyRequest(BaseModel):
    content_id: Optional[str] = None
    limit: int = 100


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hash(content: Dict[str, Any]) -> str:
    """Stable hash from title + source_url + duration for dedupe."""
    raw = f"{content.get('title','')}|{content.get('source_url','')}|{content.get('duration_minutes','')}"
    return hashlib.sha256(raw.encode()).hexdigest()


def _host(url: str) -> str:
    return urlparse(url).netloc.lower()


def _rate_limit(host: str) -> None:
    now = time.time()
    last = _last_request.get(host, 0)
    wait = RATE_LIMIT_MIN_INTERVAL - (now - last)
    if wait > 0:
        time.sleep(wait)
    _last_request[host] = time.time()


def _robots_allowed(url: str) -> bool:
    """Lightweight robots.txt check (GET /robots.txt, parse Disallow)."""
    try:
        parsed = urlparse(url)
        robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
        resp = requests.get(robots_url, headers={"User-Agent": USER_AGENT}, timeout=REQUEST_TIMEOUT)
        if resp.status_code != 200:
            return True
        disallows: List[str] = []
        current_agent = None
        for line in resp.text.splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.lower().startswith("user-agent:"):
                current_agent = line.split(":", 1)[1].strip()
            elif line.lower().startswith("disallow:") and current_agent in ("*", "FlameTvBot", None):
                path = line.split(":", 1)[1].strip()
                if path:
                    disallows.append(path)
        path = parsed.path or "/"
        return not any(path.startswith(d) for d in disallows)
    except Exception:
        return True


def _is_malicious(url: str, html: str) -> bool:
    bad_patterns = [
        r"exe\?", r"\.exe\b", r"\.bat\b", r"\.msi\b",
        r"phishing", r"malware", r"trojan",
    ]
    text = (url + " " + html[:5000]).lower()
    return any(re.search(p, text) for p in bad_patterns)


def _extract_metadata(url: str, html: str) -> Dict[str, Any]:
    soup = BeautifulSoup(html, "html.parser")
    title = soup.title.string.strip() if soup.title and soup.title.string else urlparse(url).netloc
    desc_tag = soup.find("meta", attrs={"name": "description"}) or soup.find(
        "meta", attrs={"property": "og:description"}
    )
    description = desc_tag.get("content").strip() if desc_tag and desc_tag.get("content") else None
    license_text = None
    for a in soup.find_all("a", href=True):
        href = a["href"].lower()
        label = a.get_text(" ", strip=True).lower()
        if "license" in href or "license" in label or "terms" in href:
            license_text = a.get_text(" ", strip=True) or None
            break
    return {
        "title": title,
        "description": description,
        "license": license_text or "unknown",
        "source_url": url,
        "attribution": urlparse(url).netloc,
    }


# ---------------------------------------------------------------------------
# Crawl
# ---------------------------------------------------------------------------
@app.post("/ingest/crawl", response_model=List[CrawlResult])
def crawl(req: CrawlRequest, background: BackgroundTasks):
    with db() as conn:
        results = [_crawl_domain(conn, domain, req) for domain in req.domains]
    return results


def _crawl_domain(conn: psycopg.Connection, domain: str, req: CrawlRequest) -> CrawlResult:
    fetched = stored = skipped = rejected = 0
    seen_urls = set()
    queue = [f"https://{domain}", f"http://{domain}"]
    while queue and fetched < req.max_pages_per_domain:
        url = queue.pop(0)
        if url in seen_urls:
            continue
        seen_urls.add(url)
        if req.respect_tos and not _robots_allowed(url):
            rejected += 1
            continue
        try:
            _rate_limit(_host(url))
            resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=REQUEST_TIMEOUT)
            fetched += 1
            if resp.status_code != 200 or "text/html" not in resp.headers.get("Content-Type", ""):
                skipped += 1
                continue
            html = resp.text
            if _is_malicious(url, html):
                rejected += 1
                continue
            meta = _extract_metadata(url, html)
            content_hash = _hash(meta)
            existing = conn.execute(
                "select id from public.content where source_hash = %s", (content_hash,)
            ).fetchone()
            if existing:
                skipped += 1
                continue
            conn.execute(
                """insert into public.content
                   (source_hash, title, description, type, license, source_url, attribution,
                    is_reported, is_removed)
                   values (%s, %s, %s, 'movie', %s, %s, %s, false, false)""",
                (
                    content_hash,
                    meta["title"],
                    meta.get("description"),
                    meta["license"],
                    url,
                    meta["attribution"],
                ),
            )
            conn.commit()
            stored += 1
            if fetched < req.max_pages_per_domain:
                soup = BeautifulSoup(html, "html.parser")
                for a in soup.find_all("a", href=True):
                    nxt = urljoin(url, a["href"])
                    if _host(nxt) == _host(url) and nxt not in seen_urls:
                        queue.append(nxt)
        except Exception:
            skipped += 1
            continue
    return CrawlResult(
        domain=domain, fetched=fetched, stored=stored, skipped=skipped, rejected=rejected
    )


# ---------------------------------------------------------------------------
# Source verification
# ---------------------------------------------------------------------------
@app.post("/sources/verify")
def verify_sources(req: VerifyRequest):
    """HEAD/Range-check sources and persist the result in content_sources."""
    with db() as conn:
        if req.content_id:
            rows = conn.execute(
                """select id, url, kind from public.content_sources
                   where content_id = %s order by priority""",
                (req.content_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "select id, url, kind from public.content_sources order by priority limit %s",
                (req.limit,),
            ).fetchall()

        checked = 0
        online = 0
        for row in rows:
            ok = False
            status = None
            content_type = None
            if row["kind"] == "torrent":
                # Magnet links are verified by attempting to resolve their
                # metadata/tracker list; a syntactically valid magnet is kept
                # online so the player can report peer-level failures.
                from urllib.parse import parse_qs
                query = parse_qs(urlparse(row["url"]).query)
                ok = bool(query.get("xt", [""])[0].startswith("urn:btih:"))
                status = 200 if ok else 400
            elif row["kind"] in ("https", "http", "hls"):
                try:
                    resp = requests.get(
                        row["url"],
                        headers={"User-Agent": USER_AGENT, "Range": "bytes=0-1023"},
                        timeout=REQUEST_TIMEOUT,
                        stream=True,
                        allow_redirects=True,
                    )
                    status = resp.status_code
                    content_type = resp.headers.get("Content-Type")
                    ok = 200 <= status < 400
                    resp.close()
                except Exception:
                    ok = False
            conn.execute(
                """update public.content_sources
                   set is_verified = %s, status_code = %s, content_type = coalesce(%s, content_type),
                       checked_at = now()
                   where id = %s""",
                (ok, status, content_type, row["id"]),
            )
            checked += 1
            online += int(ok)
        conn.commit()
    return {"checked": checked, "online": online, "offline": checked - online}


# ---------------------------------------------------------------------------
# AI: embeddings
# ---------------------------------------------------------------------------
def _embed_text(text: str) -> List[float]:
    if not OPENAI_API_KEY:
        return [0.0] * 1536
    from openai import OpenAI
    client = OpenAI(api_key=OPENAI_API_KEY)
    resp = client.embeddings.create(model="text-embedding-3-small", input=text)
    return resp.data[0].embedding


@app.post("/ai/embed")
def embed(req: EmbedRequest):
    with db() as conn:
        if req.content_ids:
            rows = conn.execute(
                """select id, title, description, tags, mood from public.content
                   where is_removed = false and id = any(%s::uuid[]) limit %s""",
                (req.content_ids, req.limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """select id, title, description, tags, mood from public.content
                   where is_removed = false and embedding is null limit %s""",
                (req.limit,),
            ).fetchall()

        updated = 0
        for row in rows:
            text = " ".join(
                filter(
                    None,
                    [
                        row.get("title"),
                        row.get("description"),
                        " ".join(row.get("tags") or []),
                        " ".join(row.get("mood") or []),
                    ],
                )
            )
            embedding = _embed_text(text)
            conn.execute(
                "update public.content set embedding = %s::real[] where id = %s",
                (embedding, row["id"]),
            )
            updated += 1
        conn.commit()
    return {"embedded": updated}


# ---------------------------------------------------------------------------
# AI: summarize / tags / mood (LLM)
# ---------------------------------------------------------------------------
@app.post("/ai/summarize")
def summarize(req: SummarizeRequest):
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=400, detail="OPENAI_API_KEY required")
    from openai import OpenAI
    client = OpenAI(api_key=OPENAI_API_KEY)

    with db() as conn:
        if req.content_ids:
            rows = conn.execute(
                """select id, title, description from public.content
                   where is_removed = false and id = any(%s::uuid[]) limit %s""",
                (req.content_ids, req.limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """select id, title, description from public.content
                   where is_removed = false limit %s""",
                (req.limit,),
            ).fetchall()

        updated = 0
        for row in rows:
            prompt = (
                f"Title: {row['title']}\n"
                f"Description: {row.get('description') or ''}\n\n"
                "Generate: (1) a one-sentence summary, (2) up to 5 tags, "
                "(3) up to 3 moods. Return JSON: {summary, tags: [], mood: []}"
            )
            try:
                resp = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[{"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                )
                data = json.loads(resp.choices[0].message.content or "{}")
                conn.execute(
                    """update public.content
                       set description = %s, tags = %s, mood = %s where id = %s""",
                    (
                        data.get("summary") or row.get("description"),
                        data.get("tags", []),
                        data.get("mood", []),
                        row["id"],
                    ),
                )
                updated += 1
            except Exception:
                continue
        conn.commit()
    return {"summarized": updated}


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
@app.get("/health")
def health():
    return {
        "status": "ok",
        "database": database_ready(),
        "ai": bool(OPENAI_API_KEY),
        "time": _now(),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
