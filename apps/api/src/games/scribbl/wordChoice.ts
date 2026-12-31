export const WORD_OPTION_COUNT = 3;
export const WORD_CHOICE_SECONDS = 15;

// Picks distinct words for the drawer to choose from. Words already played in
// this room are only offered again once the unused ones run out.
export function pickWordOptions(
  words: string[],
  usedWords: ReadonlySet<string>,
  count = WORD_OPTION_COUNT,
  random: () => number = Math.random,
): string[] {
  const unused = words.filter((word) => !usedWords.has(word));
  const used = words.filter((word) => usedWords.has(word));
  const options: string[] = [];
  for (const pool of [unused, used]) {
    while (pool.length > 0 && options.length < count) {
      const [word] = pool.splice(Math.floor(random() * pool.length), 1);
      options.push(word);
    }
  }
  return options;
}

// Guessers see the shape of the word: letters are hidden, spaces and hyphens stay.
export function maskWord(word: string): string {
  return word.replace(/[^\s-]/g, '_');
}
