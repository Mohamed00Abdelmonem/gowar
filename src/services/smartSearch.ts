const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;

const EASTERN_ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['لبن', 'حليب'],
  ['عيش', 'خبز'],
  ['سوبرماركت', 'سوبر ماركت'],
];

/**
 * Normalizes Arabic and English text for forgiving search matching:
 * - strips Arabic diacritics/tatweel
 * - unifies alef variants, teh marbuta/heh, alef maksura/yeh, and hamza forms
 * - converts Eastern Arabic digits to Western digits
 * - lowercases and collapses punctuation/whitespace
 */
export function normalizeSearchText(input: string): string {
  if (!input) return '';

  let out = input
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => EASTERN_ARABIC_DIGITS[d] ?? d)
    .toLowerCase();

  out = out
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

function tokenizeNormalized(normalized: string): string[] {
  return normalized ? normalized.split(' ').filter(Boolean) : [];
}

function stripArabicDefiniteArticle(token: string): string {
  if (token.startsWith('ال') && token.length >= 4) {
    return token.slice(2);
  }
  return token;
}

/**
 * Optimal string alignment (restricted Damerau-Levenshtein) distance
 * supporting single-character substitutions, insertions, deletions, and adjacent transpositions.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[m][n];
}

function maxFuzzyDistance(tokenLength: number): number {
  if (tokenLength < 3) return 0;
  if (tokenLength <= 5) return 1;
  return 2;
}

function getSynonyms(normalizedToken: string): string[] {
  const bare = stripArabicDefiniteArticle(normalizedToken);
  const matches: string[] = [];
  for (const group of SYNONYM_GROUPS) {
    const normalizedGroup = group.map(normalizeSearchText);
    if (normalizedGroup.includes(normalizedToken) || normalizedGroup.includes(bare)) {
      for (const item of normalizedGroup) {
        if (item !== normalizedToken && !matches.includes(item)) {
          matches.push(item);
        }
      }
    }
  }
  return matches;
}

function scoreTokenAgainstTarget(
  queryToken: string,
  targetNormalized: string,
  targetTokens: string[]
): number {
  const bareQuery = stripArabicDefiniteArticle(queryToken);

  if (targetTokens.includes(queryToken) || targetTokens.includes(bareQuery)) {
    return 35;
  }

  for (const targetToken of targetTokens) {
    const bareTarget = stripArabicDefiniteArticle(targetToken);
    if (
      targetToken.startsWith(queryToken) ||
      bareTarget.startsWith(queryToken) ||
      (bareQuery.length >= 2 && bareTarget.startsWith(bareQuery))
    ) {
      return 28;
    }
  }

  if (
    targetNormalized.includes(queryToken) ||
    (bareQuery.length >= 3 && targetNormalized.includes(bareQuery))
  ) {
    return 22;
  }

  for (const syn of getSynonyms(queryToken)) {
    if (targetNormalized.includes(syn)) {
      return 20;
    }
  }

  const maxDist = maxFuzzyDistance(queryToken.length);
  if (maxDist === 0) return 0;

  let bestDist = Infinity;
  for (const targetToken of targetTokens) {
    const candidates = [targetToken];
    const bareTarget = stripArabicDefiniteArticle(targetToken);
    if (bareTarget !== targetToken) candidates.push(bareTarget);

    for (const candidate of candidates) {
      if (Math.abs(candidate.length - queryToken.length) > maxDist) continue;
      const dist = damerauLevenshtein(queryToken, candidate);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
      }
      if (bareQuery !== queryToken) {
        const bareDist = damerauLevenshtein(bareQuery, candidate);
        if (bareDist <= maxDist && bareDist < bestDist) {
          bestDist = bareDist;
        }
      }
    }
  }

  if (bestDist === 1) return 14;
  if (bestDist === 2) return 8;
  return 0;
}

/**
 * Scores how well a query matches one or more candidate text fields.
 * Returns 0 if there is no match; otherwise returns a positive relevance score.
 */
export function scoreSmartMatch(query: string, fields: readonly (string | undefined | null)[]): number {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return 1;

  const queryTokens = tokenizeNormalized(normalizedQuery);
  if (queryTokens.length === 0) return 1;

  let bestScore = 0;

  for (const rawField of fields) {
    if (!rawField) continue;
    const normalizedField = normalizeSearchText(rawField);
    if (!normalizedField) continue;

    if (normalizedField === normalizedQuery) {
      bestScore = Math.max(bestScore, 120);
      continue;
    }

    if (normalizedField.startsWith(normalizedQuery)) {
      bestScore = Math.max(bestScore, 95);
      continue;
    }

    if (normalizedField.includes(normalizedQuery)) {
      bestScore = Math.max(bestScore, 75);
      continue;
    }

    const fieldTokens = tokenizeNormalized(normalizedField);
    let tokenScoreSum = 0;
    let allTokensMatched = true;

    for (const qToken of queryTokens) {
      const s = scoreTokenAgainstTarget(qToken, normalizedField, fieldTokens);
      if (s === 0) {
        allTokensMatched = false;
        break;
      }
      tokenScoreSum += s;
    }

    if (allTokensMatched) {
      bestScore = Math.max(bestScore, 20 + tokenScoreSum);
    }
  }

  return bestScore;
}

export function isSmartMatch(query: string, fields: readonly (string | undefined | null)[]): boolean {
  return scoreSmartMatch(query, fields) > 0;
}
