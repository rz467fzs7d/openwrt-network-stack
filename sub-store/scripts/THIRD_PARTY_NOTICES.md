# Third-party detection code

The `parseYoutubePremium` function and browser User-Agent
in `parser.js` are adapted from:

- Project: lmc999/RegionRestrictionCheck
- Source: https://github.com/lmc999/RegionRestrictionCheck/blob/1a856acc4bf42e27fec3ff64b1e9731892b5c3bb/check.sh
- Function: `MediaUnlockTest_YouTube_Premium`
- License: GNU Affero General Public License v3.0 (included in
  `LICENSE.RegionRestrictionCheck`)
- JavaScript adaptation: 2026-10-26

Changes adapt Bash/curl requests and output to Sub-Store HTTP META, structured
results, scoped execution, request timeouts, caching, and logs.
The upstream's fixed YouTube cookie was removed on 2026-10-28 after live
cookie/no-cookie comparisons showed it suppressed the upstream CN signal.
The cache namespace was changed so cookie-based results are not reused.
The YouTube detector was later compared with [beck-8/subs-check](https://github.com/beck-8/subs-check/blob/910c90d29a1fa7b4e82eb4c23934f5a12548798f/check/platform/youtube.go)
and [sinspired/subs-check-pro](https://github.com/sinspired/subs-check-pro/blob/936444eb948c1be6528c2b85b4c7a7571dbeef63/check/platform/youtube.go).
It supports multiple region fields, distinguishes a visible Google China redirect
from an error, and gates the legacy body markers on Premium evidence. The result
is a YouTube classification heuristic, not a verified country or ad assertion.

The complete corresponding source for this adaptation is `parser.js` in this
repository, with regression tests in `parser.google.test.js`. Retain this notice,
the upstream attribution, and the license when distributing the adaptation.
