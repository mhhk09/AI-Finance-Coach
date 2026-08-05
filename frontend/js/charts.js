/**
 * Chart.js helpers — centralizes color theming so all charts across the app
 * look consistent and automatically adapt to light/dark mode.
 *
 * Also includes a resilient loader: rather than relying on a single
 * hardcoded <script> tag in the page <head> (which silently leaves
 * `Chart` undefined if that one CDN is blocked, offline, or the pinned
 * version 404s), we dynamically load Chart.js from a list of CDNs and
 * fall through to the next one on failure. Pages should `await
 * ensureChartsReady()` before calling any render*Chart function.
 */
// Set to true only after you've added frontend/vendor/chart.umd.min.js
// (see frontend/vendor/README.md). Left off by default so pages don't log
// a 404 for a file most deployments intentionally don't have.
const USE_LOCAL_CHART_JS_VENDOR = false;

const CHART_JS_CDN_URLS = [
  ...(USE_LOCAL_CHART_JS_VENDOR ? ['vendor/chart.umd.min.js'] : []),
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.9/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://unpkg.com/chart.js@4.4.9/dist/chart.umd.min.js',
];

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)));
      return;
    }

    // Fetch the resource ourselves and execute it via a Blob URL instead of
    // pointing a <script src> directly at it. This avoids two failure modes:
    //  1) A missing local file resolving to a server's HTML fallback page
    //     (200, text/html) makes the browser log "Refused to execute
    //     script... MIME type is not executable" instead of a clean, catchable
    //     failure.
    //  2) It also means we only download the bytes once (a plain <script src>
    //     fallback would otherwise be fetched twice: once to content-type-check,
    //     once by the browser to execute).
    fetch(src, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`${src} responded with ${res.status}`);
        const contentType = res.headers.get('content-type') || '';
        if (contentType && !contentType.includes('javascript')) {
          throw new Error(`${src} is not JavaScript (got ${contentType})`);
        }
        return res.text();
      })
      .then((code) => {
        const blob = new Blob([code], { type: 'application/javascript' });
        const blobUrl = URL.createObjectURL(blob);
        const script = document.createElement('script');
        script.src = blobUrl;
        script.dataset.src = src;
        script.onload = () => {
          URL.revokeObjectURL(blobUrl);
          resolve();
        };
        script.onerror = () => {
          URL.revokeObjectURL(blobUrl);
          reject(new Error(`Failed to execute ${src}`));
        };
        document.head.appendChild(script);
      })
      .catch(reject);
  });
}

let chartJsReadyPromise = null;

/**
 * Resolves once window.Chart is available, trying each CDN in turn.
 * Safe to call multiple times/from multiple pages — the underlying
 * load only happens once per page load.
 */
function ensureChartsReady() {
  if (typeof Chart !== 'undefined') return Promise.resolve(true);
  if (chartJsReadyPromise) return chartJsReadyPromise;

  chartJsReadyPromise = (async () => {
    for (const url of CHART_JS_CDN_URLS) {
      try {
        await loadScriptOnce(url);
        if (typeof Chart !== 'undefined') {
          console.info(`[BudgetBuddy] Chart.js loaded from ${url}`);
          return true;
        }
      } catch (err) {
        console.info(`[BudgetBuddy] ${err.message}, trying next CDN...`);
      }
    }
    console.error('[BudgetBuddy] Chart.js could not be loaded from any CDN. Check your network/firewall, or vendor the library locally (see README).');
    return false;
  })();

  return chartJsReadyPromise;
}
window.ensureChartsReady = ensureChartsReady;

function chartColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    primary: '#4f46e5',
    accent: '#06b6d4',
    success: '#16a34a',
    danger: '#dc2626',
    warning: '#d97706',
    grid: isDark ? '#2a2f3a' : '#e5e7eb',
    text: isDark ? '#9ca3af' : '#6b7280',
    palette: ['#4f46e5', '#06b6d4', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#0284c7'],
  };
}

const chartRegistry = {};

function destroyChart(id) {
  if (chartRegistry[id]) {
    chartRegistry[id].destroy();
    delete chartRegistry[id];
  }
}

function showEmptyState(canvasId, message = 'No data available yet') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const wrapper = canvas.parentElement;
  let overlay = wrapper.querySelector('.chart-empty-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'chart-empty-overlay';
    overlay.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:0.85rem;text-align:center;padding:20px;';
    wrapper.appendChild(overlay);
  }
  overlay.textContent = message;
  overlay.style.display = 'flex';
  canvas.style.visibility = 'hidden';
}

function hideEmptyState(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  canvas.style.visibility = 'visible';
  const overlay = canvas.parentElement.querySelector('.chart-empty-overlay');
  if (overlay) overlay.style.display = 'none';
}

function hasAnyData(datasets) {
  return datasets.some((d) => (d.data || []).some((v) => Number(v) !== 0));
}

function ensureChartJsLoaded() {
  if (typeof Chart === 'undefined') {
    console.error('[BudgetBuddy] Chart.js is not loaded yet. Call and await ensureChartsReady() before rendering charts.');
    return false;
  }
  return true;
}

function renderLineChart(canvasId, labels, datasets) {
  if (!ensureChartJsLoaded()) return;
  destroyChart(canvasId);
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  const c = chartColors();

  if (!labels.length || !hasAnyData(datasets)) {
    showEmptyState(canvasId, 'No transactions in this period yet');
    return;
  }
  hideEmptyState(canvasId);

  chartRegistry[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: datasets.map((d, i) => ({
        label: d.label,
        data: d.data,
        borderColor: d.color || c.palette[i % c.palette.length],
        backgroundColor: (d.color || c.palette[i % c.palette.length]) + '22',
        fill: d.fill !== false,
        tension: 0.35,
        pointRadius: 3,
        pointHoverRadius: 5,
        borderWidth: 2,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: datasets.length > 1, labels: { color: c.text, usePointStyle: true } },
      },
      scales: {
        x: { grid: { color: c.grid }, ticks: { color: c.text } },
        y: { grid: { color: c.grid }, ticks: { color: c.text } },
      },
    },
  });
}

function renderBarChart(canvasId, labels, datasets, stacked = false) {
  if (!ensureChartJsLoaded()) return;
  destroyChart(canvasId);
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  const c = chartColors();

  if (!labels.length || !hasAnyData(datasets)) {
    showEmptyState(canvasId, 'No data available yet');
    return;
  }
  hideEmptyState(canvasId);

  chartRegistry[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: datasets.map((d, i) => ({
        label: d.label,
        data: d.data,
        backgroundColor: d.color || c.palette[i % c.palette.length],
        borderRadius: 6,
        maxBarThickness: 36,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: datasets.length > 1, labels: { color: c.text, usePointStyle: true } } },
      scales: {
        x: { stacked, grid: { display: false }, ticks: { color: c.text } },
        y: { stacked, grid: { color: c.grid }, ticks: { color: c.text } },
      },
    },
  });
}

function renderDoughnutChart(canvasId, labels, data) {
  if (!ensureChartJsLoaded()) return;
  destroyChart(canvasId);
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  const c = chartColors();

  if (!labels.length || data.every((v) => Number(v) === 0)) {
    showEmptyState(canvasId, 'No category data for this period yet');
    return;
  }
  hideEmptyState(canvasId);

  const surfaceColor = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff';

  chartRegistry[canvasId] = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: c.palette, borderWidth: 2, borderColor: surfaceColor }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: { legend: { position: 'right', labels: { color: c.text, usePointStyle: true, boxWidth: 8, padding: 14 } } },
    },
  });
}

function renderHealthRing(containerId, score) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const c = chartColors();
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 70 ? c.success : score >= 40 ? c.warning : c.danger;

  el.innerHTML = `
    <svg width="110" height="110" viewBox="0 0 110 110">
      <circle cx="55" cy="55" r="${radius}" fill="none" stroke="${c.grid}" stroke-width="10" />
      <circle cx="55" cy="55" r="${radius}" fill="none" stroke="${color}" stroke-width="10"
        stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="round"
        style="transition: stroke-dashoffset 700ms ease;" />
    </svg>
    <div class="health-ring-value">
      <span class="num">${score}</span>
      <span class="label">/ 100</span>
    </div>
  `;
}

window.renderLineChart = renderLineChart;
window.renderBarChart = renderBarChart;
window.renderDoughnutChart = renderDoughnutChart;
window.renderHealthRing = renderHealthRing;
