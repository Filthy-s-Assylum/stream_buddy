import { Pool, type PoolClient } from "pg"

const connectionString =
  process.env.DATABASE_URL ||
  `postgresql://postgres:postgres@localhost:5432/postgres`

export const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 60000,
  connectionTimeoutMillis: 15000, // VPN tunnels add latency; allow more time to connect
  application_name: "flametv-web",
  ...(process.env.DATABASE_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {}),
})

pool.on("error", (err) => {
  // Log pool-level errors but never crash the app — VPN tunnels can drop
  // and reconnect; the query helpers degrade gracefully per-request.
  console.warn("[db] Pool error (non-fatal):", err?.message || err)
})

const CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
])

function isConnectionError(err: any): boolean {
  if (!err) return false
  if (CONNECTION_ERROR_CODES.has(err.code)) return true
  if (err.message && /connect ECONNREFUSED/i.test(err.message)) return true
  return false
}

/**
 * Run a parameterized query. Returns rows.
 * Degrades gracefully (returns []) when PostgreSQL is unreachable so the
 * app can render empty states instead of crashing during dev/offline.
 */
export async function query<T = any>(
  sql: string,
  params: any[] = []
): Promise<T[]> {
  try {
    const result = await pool.query(sql, params)
    return result.rows as unknown as T[]
  } catch (err: any) {
    if (isConnectionError(err)) {
      console.warn("[db] PostgreSQL unreachable, returning empty results")
      return []
    }
    throw err
  }
}

/**
 * Run a parameterized query returning the first row or null.
 * Degrades gracefully (returns null) when PostgreSQL is unreachable.
 */
export async function queryOne<T = any>(
  sql: string,
  params: any[] = []
): Promise<T | null> {
  try {
    const rows = await query<T>(sql, params)
    return rows.length ? rows[0] : null
  } catch (err: any) {
    if (isConnectionError(err)) {
      console.warn("[db] PostgreSQL unreachable, returning null")
      return null
    }
    throw err
  }
}

/**
 * Acquire a client from the pool for transactions.
 * Returns null when PostgreSQL is unreachable.
 */
export async function getClient(): Promise<PoolClient | null> {
  try {
    return await pool.connect()
  } catch (err: any) {
    if (isConnectionError(err)) {
      console.warn("[db] PostgreSQL unreachable, no client available")
      return null
    }
    throw err
  }
}

/**
 * Set the current user ID as a PostgreSQL session variable for RLS.
 * Call this after acquiring a client when serving an authenticated request.
 */
export async function setUserContext(client: PoolClient, userId: string) {
  // SET does not accept bind parameters, so use set_config().
  await client.query("select set_config('app.current_user_id', $1, false)", [userId])
}

/**
 * Run a parameterized query with RLS user context set on a dedicated client.
 * Use this for user-scoped reads/writes so row-level security policies
 * keyed on app.current_user_id are correctly applied.
 */
export async function queryWithUser<T = any>(
  sql: string,
  params: any[] = [],
  userId: string
): Promise<T[]> {
  let client: PoolClient | null = null
  try {
    client = await getClient()
    if (!client) return []
    await setUserContext(client, userId)
    const result = await client.query(sql, params)
    return result.rows as unknown as T[]
  } catch (err: any) {
    if (isConnectionError(err)) {
      console.warn("[db] PostgreSQL unreachable, returning empty results")
      return []
    }
    throw err
  } finally {
    if (client) client.release()
  }
}

/**
 * Run a parameterized query with RLS user context, returning the first row or null.
 */
export async function queryOneWithUser<T = any>(
  sql: string,
  params: any[] = [],
  userId: string
): Promise<T | null> {
  try {
    const rows = await queryWithUser<T>(sql, params, userId)
    return rows.length ? rows[0] : null
  } catch (err: any) {
    if (isConnectionError(err)) {
      console.warn("[db] PostgreSQL unreachable, returning null")
      return null
    }
    throw err
  }
}

/**
 * Close the pool (useful for tests / teardown).
 */
export async function closePool() {
  await pool.end()
}
