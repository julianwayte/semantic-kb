import OpenAI from 'openai'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

const MODEL = 'text-embedding-3-large'
const DIMENSIONS = 3072
const BATCH_SIZE = 100

/**
 * Embed a single string. Used for query embedding at search time.
 */
export async function embedText(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: MODEL,
    input: text.slice(0, 8000), // safety truncation
    dimensions: DIMENSIONS,
  })
  return response.data[0].embedding
}

/**
 * Embed an array of strings in batches of BATCH_SIZE.
 * Returns embeddings in the same order as input.
 */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = []

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE).map(t => t.slice(0, 8000))
    const response = await openai.embeddings.create({
      model: MODEL,
      input: batch,
      dimensions: DIMENSIONS,
    })
    // API returns in the same order
    const sorted = response.data.sort((a, b) => a.index - b.index)
    results.push(...sorted.map(d => d.embedding))
  }

  return results
}
