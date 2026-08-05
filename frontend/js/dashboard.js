(async function () {
  if (!requireAuth()) return;
  initAppShell('dashboard.html', 'Dashboard');

  const body = document.getElementById('page-body');
  body.innerHTML = `
    <div class="filter-bar">
      <button class="chip active" data-period="daily">Daily</button>
      <button class="chip" data-period="weekly">Weekly</button>
      <button class="chip active" data-period="monthly" id="chip-monthly">Monthly</button>
      <button class="chip" data-period="yearly">Yearly</button>
    </div>

    <div class="stat-grid mb-24" id="stat-grid">
      ${statSkeleton()}${statSkeleton()}${statSkeleton()}${statSkeleton()}
    </div>

    <div class="grid-2 mb-24">
      <div class="card">
        <div class="flex-between mb-16">
          <span class="card-title" style="margin-bottom:0;">Financial Health Score</span>
        </div>
        <div class="health-ring-wrap">
          <div class="health-ring" id="health-ring"></div>
          <div>
            <div id="health-label" style="font-size:1.1rem;font-weight:800;"></div>
            <p class="text-sm text-muted mt-8" id="health-desc">Based on savings rate, budget adherence, and spending consistency.</p>
          </div>
        </div>
      </div>
      <div class="card">
        <span class="card-title">Income vs Expense (6 months)</span>
        <div class="chart-box sm"><canvas id="chart-income-expense"></canvas></div>
      </div>
    </div>

    <div class="card">
      <div class="flex-between mb-16">
        <span class="card-title" style="margin-bottom:0;">Recent Transactions</span>
        <a href="transactions.html" class="btn btn-secondary btn-sm">View All</a>
      </div>
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Type</th><th style="text-align:right;">Amount</th></tr></thead>
          <tbody id="recent-tx-body"><tr><td colspan="5"><div class="skeleton" style="height:20px;"></div></td></tr></tbody>
        </table>
      </div>
    </div>
  `;

  let currentPeriod = 'monthly';

  document.querySelectorAll('.chip[data-period]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip[data-period]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      currentPeriod = chip.dataset.period;
      loadSummary(currentPeriod);
    });
  });

  function statSkeleton() {
    return `<div class="stat-card"><div class="skeleton" style="height:40px;width:40px;border-radius:10px;margin-bottom:12px;"></div><div class="skeleton" style="height:14px;width:60%;margin-bottom:8px;"></div><div class="skeleton" style="height:22px;width:80%;"></div></div>`;
  }

  function renderStats(totals, remainingBudget) {
    const statGrid = document.getElementById('stat-grid');
    const stats = [
      { label: 'Total Income', value: totals.income, icon: 'icon-income', svg: 'M12 2v20M17 7l-5-5-5 5M17 17l-5 5-5-5' },
      { label: 'Total Expenses', value: totals.expense, icon: 'icon-expense', svg: 'M12 2v20M7 7l5 5 5-5M7 17l5 5 5-5' },
      { label: 'Savings', value: totals.savings, icon: 'icon-savings', svg: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z' },
      { label: 'Remaining Budget', value: remainingBudget ?? 'No budget set', icon: 'icon-budget', svg: 'M3 3h18v18H3z' },
    ];
    statGrid.innerHTML = stats
      .map(
        (s) => `
      <div class="stat-card">
        <div class="stat-icon ${s.icon}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${s.svg}"/></svg>
        </div>
        <div class="stat-label">${s.label}</div>
        <div class="stat-value">${typeof s.value === 'number' ? formatCurrency(s.value) : s.value}</div>
      </div>`
      )
      .join('');
  }

  function renderRecentTx(transactions) {
    const tbody = document.getElementById('recent-tx-body');
    if (!transactions.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-muted" style="text-align:center;padding:30px;">No transactions yet. Add your first one on the Transactions page.</td></tr>`;
      return;
    }
    tbody.innerHTML = transactions
      .map(
        (t) => `
      <tr>
        <td>${formatDate(t.date)}</td>
        <td>${escapeHtml(t.category)}</td>
        <td>${escapeHtml(t.description) || '-'}</td>
        <td><span class="badge badge-${t.type}">${t.type}</span></td>
        <td style="text-align:right;font-weight:700;">${t.type === 'expense' ? '-' : '+'}${formatCurrency(t.amount)}</td>
      </tr>`
      )
      .join('');
  }

  async function loadSummary(period) {
    try {
      const res = await Api.getSummary(period);
      const { totals, remainingBudget, financialHealth, recentTransactions } = res.data;
      renderStats(totals, remainingBudget);
      renderRecentTx(recentTransactions);
      renderHealthRing('health-ring', financialHealth.score);
      document.getElementById('health-label').textContent = `${financialHealth.label} (${financialHealth.score}/100)`;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadIncomeVsExpense() {
    try {
      const ready = await ensureChartsReady();
      if (!ready) {
        showToast('Charts could not load (network/CDN issue). Data is still available in Transactions.', 'error');
        return;
      }
      const res = await Api.getIncomeVsExpense('monthly', 6);
      const labels = res.data.series.map((s) => s.label);
      renderLineChart('chart-income-expense', labels, [
        { label: 'Income', data: res.data.series.map((s) => s.income), color: '#16a34a' },
        { label: 'Expense', data: res.data.series.map((s) => s.expense), color: '#dc2626' },
      ]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  loadSummary(currentPeriod);
  loadIncomeVsExpense();
})();
