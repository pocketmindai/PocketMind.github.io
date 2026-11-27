import type {AttachedDocument, DocumentChunk} from '../types/chat';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'for', 'from',
  'how', 'i', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'please', 'tell',
  'that', 'the', 'this', 'to', 'what', 'when', 'where', 'which', 'who', 'why',
  'will', 'with', 'you', 'your',
]);

/**
 * Normalizes and splits text into searchable keyword tokens.
 */
export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

/**
 * Splits extracted document text into overlapping chunks for local Q&A.
 */
export function chunkText(
  docId: string,
  docName: string,
  rawText: string,
  chunkSize = 550,
  overlap = 100,
): DocumentChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!normalized) return [];

  const chunks: DocumentChunk[] = [];
  let start = 0;
  let index = 0;
  const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 2));

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    // Try to break cleanly at a sentence or word boundary
    if (end < normalized.length) {
      const slice = normalized.slice(start, end);
      const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('\n'));
      const lastSpace = slice.lastIndexOf(' ');
      if (lastPeriod > chunkSize * 0.55) {
        end = start + lastPeriod + 1;
      } else if (lastSpace > chunkSize * 0.55) {
        end = start + lastSpace;
      }
    }

    const text = normalized.slice(start, end).trim();
    if (text) {
      chunks.push({
        id: `${docId}-chunk-${index}`,
        docId,
        docName,
        index,
        text,
      });
      index++;
    }

    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - safeOverlap);
  }

  return chunks;
}

export interface ScoredChunk {
  chunk: DocumentChunk;
  score: number;
}

/**
 * Scores chunks locally using keyword frequency + exact phrase bonus.
 * Falls back to the leading chunks if a user asks a broad summary question
 * with zero keyword overlap.
 */
export function retrieveRelevantChunks(
  query: string,
  documents: AttachedDocument[],
  topK = 3,
): ScoredChunk[] {
  const allChunks = documents.flatMap((d) => d.chunks);
  if (allChunks.length === 0) return [];

  const queryTokens = tokenizeForSearch(query);
  const normalizedQuery = query.trim().toLowerCase();

  if (queryTokens.length === 0) {
    return allChunks.slice(0, topK).map((chunk) => ({chunk, score: 1}));
  }

  const uniqueTokens = Array.from(new Set(queryTokens));
  const scored: ScoredChunk[] = [];

  for (const chunk of allChunks) {
    const lowerChunk = chunk.text.toLowerCase();
    const chunkTokens = tokenizeForSearch(chunk.text);
    const freqMap = new Map<string, number>();
    for (const tok of chunkTokens) {
      freqMap.set(tok, (freqMap.get(tok) ?? 0) + 1);
    }

    let score = 0;
    let matchedDistinct = 0;
    for (const qt of uniqueTokens) {
      const exactCount = freqMap.get(qt) ?? 0;
      if (exactCount > 0) {
        matchedDistinct++;
        score += 2 + Math.min(exactCount, 4) * 0.5;
      } else if (lowerChunk.includes(qt)) {
        matchedDistinct++;
        score += 1;
      }
    }

    // Coverage bonus when multiple distinct query words appear in the same chunk
    if (matchedDistinct > 1) {
      score += matchedDistinct * 1.5;
    }

    // Phrase bonus
    if (normalizedQuery.length >= 6 && lowerChunk.includes(normalizedQuery)) {
      score += 5;
    }

    if (score > 0) {
      scored.push({chunk, score: Number(score.toFixed(2))});
    }
  }

  if (scored.length === 0) {
    return allChunks.slice(0, Math.min(2, topK)).map((chunk) => ({chunk, score: 0.1}));
  }

  scored.sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index);
  return scored.slice(0, topK);
}

/**
 * Formats retrieved document excerpts cleanly into the user prompt so
 * small quantized LLMs answer accurately using local file context.
 */
export function buildAugmentedPrompt(
  userQuery: string,
  matched: ScoredChunk[],
): string {
  if (matched.length === 0) return userQuery;

  const contextBlocks = matched
    .map(
      ({chunk}, idx) =>
        `[Excerpt ${idx + 1} from "${chunk.docName}"]\n${chunk.text}`,
    )
    .join('\n\n');

  return [
    'Use the following local document excerpts to answer the question. If the answer is not in the excerpts, say so clearly.',
    '',
    contextBlocks,
    '',
    `Question: ${userQuery}`,
  ].join('\n');
}
