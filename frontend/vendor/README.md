# Local Chart.js (optional)

By default, BudgetBuddy AI loads Chart.js from a public CDN at runtime, trying
several CDNs in order (jsDelivr → cdnjs → unpkg) so a single blocked/down CDN
doesn't break the Analytics or Dashboard pages. See `frontend/js/charts.js` →
`CHART_JS_CDN_URLS`.

If your deployment environment has **no outbound internet access** (fully
offline intranet, strict corporate firewall, etc.), download the UMD build
once and drop it here so it's served by your own backend instead:

```bash
curl -o frontend/vendor/chart.umd.min.js \
  https://cdn.jsdelivr.net/npm/chart.js@4.4.9/dist/chart.umd.min.js
```

`charts.js` checks `vendor/chart.umd.min.js` first, before falling back to
any CDN — **but only once you flip the switch**. By default, deployments
without a local copy don't attempt this request at all (no console noise).
To enable it: add the file as shown above, then set
`USE_LOCAL_CHART_JS_VENDOR = true` near the top of `frontend/js/charts.js`.
