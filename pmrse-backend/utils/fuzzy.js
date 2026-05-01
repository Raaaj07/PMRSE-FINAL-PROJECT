/**
 * Levenshtein distance between two strings (classic DP)
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

/**
 * Given a query keyword and an array of shadow entries [{keyword_shadow, trapdoor}],
 * return trapdoors whose keyword_shadow is within Levenshtein distance ≤ 2
 * of the query keyword.
 */
function fuzzyMatch(queryKeyword, shadowEntries, maxDistance = 2) {
  const query = queryKeyword.toLowerCase().trim();
  const matched = [];

  for (const entry of shadowEntries) {
    const shadow = entry.keyword_shadow.toLowerCase().trim();
    // Quick length pre-filter: if lengths differ by more than maxDistance, skip
    if (Math.abs(shadow.length - query.length) > maxDistance) continue;
    const dist = levenshtein(query, shadow);
    if (dist <= maxDistance) {
      matched.push({ trapdoor: entry.trapdoor, keyword_shadow: entry.keyword_shadow, distance: dist });
    }
  }

  return matched;
}

module.exports = { levenshtein, fuzzyMatch };
