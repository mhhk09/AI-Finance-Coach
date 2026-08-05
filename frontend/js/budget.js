(async function () {
  if (!requireAuth()) return;
  initAppShell('budget.html', 'Budget Planner');

  const body = document.getElementById('page-body');
  let categories = { income: [], expense: [] };

  body.innerHTML = `
    <div class="flex-between mb-16">
      <p class="text-muted text-sm" style="max-width:560px;">Set spending limits for each period. BudgetBuddy AI tracks your live usage against these limits and warns you before you go over.</p>
      <button class="btn btn-primary" id="add-budget-btn">+ New Budget</button>
    </div>

    <div class="grid-2" id="budget-grid">
      <div class="card"><div class="skeleton" style="height:100px;"></div></div>
      <div class="card"><div class="skeleton" style="height:100px;"></div></div>
    </div>

    <div class="modal-overlay" id="budget-modal">
      <div class="modal-box">
        <div class="modal-header">
          <h3>Set Budget Limit</h3>
          <button class="icon-btn" id="close-budget-modal">✕</button>
        </div>
        <form id="budget-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="budget-period">Period</label>
            <select class="form-control" id="budget-period" required>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly" selected>Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="budget-category">Category</label>
            <select class="form-control" id="budget-category">
              <option value="Overall">Overall (all spending)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="budget-limit">Limit Amount</label>
            <input class="form-control" type="number" id="budget-limit" min="0" step="0.01" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="budget-threshold">Alert threshold (%)</label>
            <input class="form-control" type="number" id="budget-threshold" min="1" max="100" value="80" />
            <p class="form-hint">You'll see a visual warning once spending crosses this percentage of the limit.</p>
          </div>
          <div class="form-error" id="budget-form-error"></div>
          <button type="submit" class="btn btn-primary btn-block">Save Budget</button>
        </form>
      </div>
    </div>
  `;

  try {
    const res = await Api.getCategories();
    categories = res.data;
    const select = document.getElementById('budget-category');
    categories.expense.forEach((c) => select.insertAdjacentHTML('beforeend', `<option value="${c}">${c}</option>`));
  } catch (err) { /* non-fatal */ }

  const modal = document.getElementById('budget-modal');
  document.getElementById('add-budget-btn').addEventListener('click', () => modal.classList.add('open'));
  document.getElementById('close-budget-modal').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

  document.getElementById('budget-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('budget-form-error');
    errorEl.textContent = '';
    const payload = {
      period: document.getElementById('budget-period').value,
      category: document.getElementById('budget-category').value,
      limit: parseFloat(document.getElementById('budget-limit').value),
      alertThresholdPercent: parseInt(document.getElementById('budget-threshold').value, 10),
    };
    try {
      await Api.saveBudget(payload);
      showToast('Budget saved!', 'success');
      modal.classList.remove('open');
      document.getElementById('budget-form').reset();
      loadBudgets();
    } catch (err) {
      errorEl.textContent = err.message;
    }
  });

  function periodLabel(p) {
    return { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' }[p] || p;
  }

  function barClass(pct) {
    if (pct >= 100) return 'danger';
    if (pct >= 80) return 'warning';
    return '';
  }

  async function loadBudgets() {
    const grid = document.getElementById('budget-grid');
    try {
      const res = await Api.getBudgets();
      const budgets = res.data.budgets;
      if (!budgets.length) {
        grid.innerHTML = `<div class="card" style="grid-column:1/-1;"><div class="empty-state">No budgets set yet. Click "New Budget" to create your first spending limit.</div></div>`;
        return;
      }
      grid.innerHTML = budgets
        .map(
          (b) => `
        <div class="card">
          <div class="flex-between mb-8">
            <div>
              <div style="font-weight:800;">${escapeHtml(b.category)}</div>
              <div class="text-sm text-muted">${periodLabel(b.period)} limit</div>
            </div>
            <button class="icon-btn btn-sm delete-budget-btn" data-id="${b._id}" title="Delete">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6m5 0V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
          <div class="flex-between mb-8">
            <span class="text-sm text-muted">${formatCurrency(b.spent)} of ${formatCurrency(b.limit)}</span>
            <span class="text-sm" style="font-weight:700;${b.isOverBudget ? 'color:var(--danger)' : ''}">${b.utilizationPercent}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${barClass(b.utilizationPercent)}" style="width:${Math.min(b.utilizationPercent, 100)}%"></div>
          </div>
          ${b.isOverBudget ? `<p class="text-sm mt-8" style="color:var(--danger);font-weight:600;">⚠ Over budget by ${formatCurrency(b.spent - b.limit)}</p>` : b.isNearLimit ? `<p class="text-sm mt-8" style="color:var(--warning);font-weight:600;">⚠ Approaching limit</p>` : ''}
        </div>`
        )
        .join('');

      grid.querySelectorAll('.delete-budget-btn').forEach((btn) =>
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this budget?')) return;
          await Api.deleteBudget(btn.dataset.id);
          showToast('Budget deleted.', 'success');
          loadBudgets();
        })
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  loadBudgets();
})();
