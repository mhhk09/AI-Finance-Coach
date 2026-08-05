(async function () {
  if (!requireAuth()) return;
  initAppShell('analytics.html', 'Analytics');

  const body = document.getElementById('page-body');
  body.innerHTML = `
    <div class="flex-between mb-16" style="flex-wrap:wrap;gap:12px;">
      <div class="filter-bar mb-0" style="margin-bottom:0;">
        <button class="chip active" data-months="6">6M</button>
        <button class="chip" data-months="12">12M</button>
      </div>
      <div class="flex gap-8">
        <a class="btn btn-secondary btn-sm" href="#" id="export-pdf">Export PDF</a>
        <a class="btn btn-secondary btn-sm" href="#" id="export-excel">Export Excel</a>
        <a class="btn btn-secondary btn-sm" href="#" id="export-csv">Export CSV</a>
      </div>
    </div>

    <div class="grid-2 mb-24">
      <div class="card">
        <span class="card-title">Income vs Expense Trend</span>
        <div class="chart-box"><canvas id="chart-trend"></canvas></div>
      </div>
      <div class="card">
        <span class="card-title">Savings Trend</span>
        <div class="chart-box"><canvas id="chart-savings"></canvas></div>
      </div>
    </div>

    <div class="grid-2 mb-24">
      <div class="card">
        <span class="card-title">Expense Category Breakdown</span>
        <div class="chart-box"><canvas id="chart-expense-cat"></canvas></div>
      </div>
      <div class="card">
        <span class="card-title">Income Category Breakdown</span>
        <div class="chart-box"><canvas id="chart-income-cat"></canvas></div>
      </div>
    </div>

    <div class="card mb-24">
      <span class="card-title">Cash Flow (Monthly)</span>
      <div class="chart-box"><canvas id="chart-cashflow"></canvas></div>
    </div>

    <div class="card">
      <span class="card-title">Budget Utilization</span>
      <div class="chart-box"><canvas id="chart-budget-util"></canvas></div>
    </div>
  `;

  document.getElementById('export-pdf').addEventListener('click', (e) => downloadExport(e, 'pdf'));
  document.getElementById('export-excel').addEventListener('click', (e) => downloadExport(e, 'excel'));
  document.getElementById('export-csv').addEventListener('click', (e) => downloadExport(e, 'csv'));

  function downloadExport(e, type) {
    e.preventDefault();
    const url = Api.exportUrl(type);
    const token = TokenStore.get();
    // Use fetch + blob since export requires Authorization header
    fetch(url, { headers: { Authorization: `Bearer ${token}` }, credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error('Export failed. Please try again.');
        return res.blob();
      })
      .then((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `budgetbuddy-report.${type === 'excel' ? 'xlsx' : type}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      })
      .catch((err) => showToast(err.message, 'error'));
  }

  let months = 6;
  document.querySelectorAll('.chip[data-months]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip[data-months]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      months = parseInt(chip.dataset.months, 10);
      loadTrendCharts();
    });
  });

  async function loadTrendCharts() {
    try {
      const ready = await ensureChartsReady();
      if (!ready) {
        showToast('Charts could not load (network/CDN issue).', 'error');
        return;
      }
      const [ive, savings] = await Promise.all([
        Api.getIncomeVsExpense('monthly', months),
        Api.getSavingsTrend(months),
      ]);
      const labels = ive.data.series.map((s) => s.label);
      renderLineChart('chart-trend', labels, [
        { label: 'Income', data: ive.data.series.map((s) => s.income), color: '#16a34a' },
        { label: 'Expense', data: ive.data.series.map((s) => s.expense), color: '#dc2626' },
      ]);
      renderBarChart('chart-cashflow', labels, [
        { label: 'Cash Flow', data: ive.data.series.map((s) => s.savings), color: '#4f46e5' },
      ]);
      const savingsLabels = savings.data.series.map((s) => s.label);
      renderLineChart('chart-savings', savingsLabels, [
        { label: 'Savings', data: savings.data.series.map((s) => s.savings), color: '#06b6d4' },
      ]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadCategoryCharts() {
    try {
      const ready = await ensureChartsReady();
      if (!ready) return; // error already surfaced by loadTrendCharts
      const [expenseCat, incomeCat] = await Promise.all([
        Api.getCategoryBreakdown('expense', 'monthly'),
        Api.getCategoryBreakdown('income', 'monthly'),
      ]);
      renderDoughnutChart(
        'chart-expense-cat',
        expenseCat.data.breakdown.map((b) => b.category),
        expenseCat.data.breakdown.map((b) => b.total)
      );
      renderDoughnutChart(
        'chart-income-cat',
        incomeCat.data.breakdown.map((b) => b.category),
        incomeCat.data.breakdown.map((b) => b.total)
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadBudgetUtilChart() {
    try {
      const ready = await ensureChartsReady();
      if (!ready) return; // error already surfaced by loadTrendCharts
      const res = await Api.getBudgetUtilization();
      const util = res.data.utilization;
      renderBarChart(
        'chart-budget-util',
        util.map((u) => `${u.category} (${u.period})`),
        [{ label: 'Utilization %', data: util.map((u) => u.utilizationPercent), color: '#d97706' }]
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  loadTrendCharts();
  loadCategoryCharts();
  loadBudgetUtilChart();
})();
