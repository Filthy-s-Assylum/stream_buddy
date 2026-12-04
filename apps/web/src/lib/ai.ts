/**
 * AI helpers shared by search and recommendations.
 *
 * Embeddings are stored in a plain `real[]` column. Cosine similarity is
 * computed in the app so PostgreSQL does not need the pgvector extension —
 * important when the whole stack runs on a phone. With no OPENAI_API_KEY the
 * helpers return null and callers fall back to the text queries.
 */

const EMBEDDING_MODEL = process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small"
const EMBEDDING_DIMS = Number(process.env.OPENAI_EMBEDDING_DIMS || 1536)

export function aiEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY)
}

export async function embedText(text: string): Promise<number[] | null> {
  const key = process.env.OPENAI_API_KEY
  if (!key || !text.trim()) return null

  try {
    const res = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input: text.slice(0, 8000) }),
      // embeddings are small; keep the UI responsive if the API is slow
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    })
    if (!res.ok) return null
    const json = (await res.json()) as { data?: { embedding?: number[] }[] }
    const embedding = json.data?.[0]?.embedding
    if (!embedding || embedding.length < 8) return null
    return embedding
  } catch {
    return null
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length)
  if (!length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < length; i += 1) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  if (!normA || !normB) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export function embeddingDimensions(): number {
  return EMBEDDING_DIMS
}
