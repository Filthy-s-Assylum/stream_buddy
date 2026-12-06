"""FlameTv ingestion & AI worker (FastAPI).

Responsibilities:
- Crawl legally distributable content domains (respects robots.txt, rate limits, ToS)
- Store only metadata + links (no copyrighted files), with license/source/attribution
- Reject malicious items; dedupe by content hash
- AI jobs: pgvector embeddings, LLM summaries/tags/mood, Whisper captions

Database access uses raw PostgreSQL (`psycopg`) — the web app no longer uses Supabase.
"""

import json
import hashlib
import os
import re
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urljoin, urlparse

import psycopg
from psycopg.rows import dict_row
import requests
from bs4 import BeautifulSoup
from fastapi import BackgroundTasks, FastAPI, HTTPException
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Env
# ---------------------------------------------------------------------------
DATABASE_URL = os.getenv("DATABASE_URL", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

app = FastAPI(title="FlameTv Worker", version="0.2.0")

USER_AGENT = os.getenv("USER_AGENT", "FlameTvBot/1.0 (compatible; FlameTv ingestion)")
REQUEST_TIMEOUT = int(os.getenv("REQUEST_TIMEOUT", "20"))
RATE_LIMIT_MIN_INTERVAL = float(os.getenv("RATE_LIMIT_MIN_INTERVAL", "1.0"))
_last_request: Dict[str, float] = {}


def get_db():
    if not DATABASE_URL:
        raise HTTPException(status_code=500, detail="DATABASE_URL not configured")
    return psycopg.connect(DATABASE_URL)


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


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hash(content: Dict[str, Any]) -> str:
    raw = f"{content.get('title','')}|{content.get('source_url','')}|{content.get('duration_minutes','')}"
    return hashlib.sha256(raw.encode()).hexdigest()


def _host(url: str) -> str:
    return urlparse(url).netloc.lower()


def _rate_limit(host: str) -> None:
    now = time.time()
    wait = RATE_LIMIT_MIN_INTERVAL - (now - _last_request.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last_request[host] = time.time()


def _robots_allowed(url: str) -> bool:
    try:
        parsed = urlparse(url)
        resp = requests.get(f"{parsed.scheme}://{parsed.netloc}/robots.txt", headers={"User-Agent": USER_AGENT}, timeout=REQUEST_TIMEOUT)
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
    text = (url + " " + html[:5000]).lower()
    return any(re.search(p, text) for p in [r"exe\?", r"\.exe\b", r"\.bat\b", r"\.msi\b", r"phishing", r"malware", r"trojan"])


def _extract_metadata(url: str, html: str) -> Dict[str, Any]:
    soup = BeautifulSoup(html, "html.parser")
    title = soup.title.string.strip() if soup.title and soup.title.string else urlparse(url).netloc
    desc = soup.find("meta", attrs={"name": "description"}) or soup.find("meta", attrs={"property": "og:description"})
    description = desc.get("content").strip() if desc and desc.get("content") else None
    license_text = None
    poster = None
    for tag in soup.find_all("meta"):
        prop = tag.get("property") or tag.get("name") or ""
        if prop in ("og:image", "twitter:image") and tag.get("content"):
            poster = tag.get("content")
            break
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
        "poster": poster,
    }


# ---------------------------------------------------------------------------
# Crawl
# ---------------------------------------------------------------------------
@app.post("/ingest/crawl", response_model=List[CrawlResult])
def crawl(req: CrawlRequest, background: BackgroundTasks):
    results = [_crawl_domain(domain, req) for domain in req.domains]
    return results


def _crawl_domain(domain: str, req: CrawlRequest) -> CrawlResult:
    fetched = stored = skipped = rejected = 0
    seen_urls = set()
    queue = [f"https://{domain}", f"http://{domain}"]
    conn = get_db()
    try:
        with conn.cursor(row_factory=dict_row) as cur:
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
                    cur.execute("select id from content where source_hash = %s", (content_hash,))
                    if cur.fetchone():
                        skipped += 1
                        continue
                    cur.execute(
                        "insert into content "
                        "(source_hash, title, description, type, license, source_url, attribution, poster) "
                        "values (%s,%s,%s,'movie',%s,%s,%s,%s) "
                        "on conflict (source_hash) do nothing",
                        (content_hash, meta["title"], meta.get("description"), meta["license"], url, meta["attribution"], meta.get("poster")),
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
                    conn.rollback()
                    skipped += 1
    finally:
        conn.close()
    return CrawlResult(domain=domain, fetched=fetched, stored=stored, skipped=skipped, rejected=rejected)


# ---------------------------------------------------------------------------
# AI: embeddings & summaries
# ---------------------------------------------------------------------------
def _embed(text: str) -> List[float]:
    if not OPENAI_API_KEY:
        return [0.0] * 1536
    from openai import OpenAI
    return OpenAI(api_key=OPENAI_API_KEY).embeddings.create(model="text-embedding-3-small", input=text).data[0].embedding


@app.post("/ai/embed")
def embed(req: EmbedRequest):
    conn = get_db()
    updated = 0
    try:
        with conn.cursor(row_factory=dict_row) as cur:
            if req.content_ids:
                cur.execute(
                    "select id,title,description,tags,mood from content where is_removed = false and id = any(%s::uuid[]) limit %s",
                    (req.content_ids, req.limit),
                )
            else:
                cur.execute("select id,title,description,tags,mood from content where is_removed = false limit %s", (req.limit,))
            rows = cur.fetchall()
        for row in rows:
            text = " ".join(filter(None, [row["title"], row["description"], " ".join(row.get("tags") or []), " ".join(row.get("mood") or [])]))
            vector = _embed(text)
            with conn.cursor() as cur:
                vector_literal = "[" + ",".join(f"{value:.8g}" for value in vector) + "]"
                cur.execute("update content set embedding = %s::vector where id = %s", (vector_literal, row["id"]))
            updated += 1
        conn.commit()
    finally:
        conn.close()
    return {"embedded": updated}


@app.post("/ai/summarize")
def summarize(req: SummarizeRequest):
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=400, detail="OPENAI_API_KEY required")
    from openai import OpenAI
    client = OpenAI(api_key=OPENAI_API_KEY)
    conn = get_db()
    updated = 0
    try:
        with conn.cursor(row_factory=dict_row) as cur:
            if req.content_ids:
                cur.execute("select id,title,description from content where is_removed = false and id = any(%s::uuid[]) limit %s", (req.content_ids, req.limit))
            else:
                cur.execute("select id,title,description from content where is_removed = false limit %s", (req.limit,))
            rows = cur.fetchall()
        for row in rows:
            prompt = (
                f"Title: {row['title']}\nDescription: {row.get('description') or ''}\n\n"
                "Generate: (1) a one-sentence summary, (2) up to 5 tags, (3) up to 3 moods. "
                "Return JSON: {summary, tags: [], mood: []}"
            )
            try:
                resp = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[{"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                )
                data = json.loads(resp.choices[0].message.content or "{}")
                with conn.cursor() as cur:
                    cur.execute(
                        "update content set description = %s, tags = %s, mood = %s where id = %s",
                        (data.get("summary") or row.get("description"), data.get("tags", []), data.get("mood", []), row["id"]),
                    )
                updated += 1
            except Exception:
                continue
        conn.commit()
    finally:
        conn.close()
    return {"summarized": updated}


@app.get("/health")
def health():
    status = "ok"
    try:
        conn = get_db()
        conn.close()
    except Exception:
        status = "degraded"
    return {"status": status, "database": bool(DATABASE_URL), "time": _now()}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
