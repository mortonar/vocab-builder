let wordsPromise: Promise<string[]> | null = null;

function loadWords(): Promise<string[]> {
  if (!wordsPromise) {
    wordsPromise = import('@/data/englishWords.json').then((mod) => mod.default as string[]);
  }
  return wordsPromise;
}

export function preloadWordList(): void {
  void loadWords();
}

export async function getSuggestions(prefix: string, limit = 8): Promise<string[]> {
  const normalized = prefix.trim().toLowerCase();
  if (!normalized) return [];

  const words = await loadWords();
  const results: string[] = [];
  for (const word of words) {
    if (word.startsWith(normalized)) {
      results.push(word);
      if (results.length >= limit) break;
    }
  }
  return results;
}
