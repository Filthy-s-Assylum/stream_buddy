import { Pool } from "pg";
import fetch from "node-fetch";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Set DATABASE_URL before running verify:sources.");
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });

async function head(url, timeout = 10000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { method: "HEAD", signal: controller.signal });
    return res.ok ? res.status : null;
  } catch {
    return null;
  } finally {
    clearTimeout(id);
  }
}

(async () => {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      "select id, title, stream_url, hls_url, magnet_url from public.content where is_removed = false"
    );
    let ok = 0,
      fail = 0;
    for (const row of rows) {
      const urls = [row.stream_url, row.hls_url, row.magnet_url].filter(Boolean);
      let hasWorking = false;
      for (const url of urls) {
        const status = await head(url);
        if (status) {
          hasWorking = true;
          break;
        }
      }
      if (hasWorking) ok++;
      else {
        fail++;
        console.log(`no verified source: ${row.id} ${row.title}`);
      }
    }
    console.log(`verified: ${ok}, unverified: ${fail}`);
  } finally {
    client.release();
    await pool.end();
  }
})();
