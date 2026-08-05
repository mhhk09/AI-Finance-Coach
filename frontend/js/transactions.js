(async function () {
  if (!requireAuth()) return;
  initAppShell('transactions.html', 'Transactions');

  const body = document.getElementById('page-body');
  let categories = { income: [], expense: [] };
  let state = { type: '', category: '', search: '', page: 1, limit: 15 };
  let editingId = null;

  body.innerHTML = `
    <div class="flex-between mb-16" style="flex-wrap:wrap;gap:12px;">
      <div class="filter-bar mb-0" style="margin-bottom:0;">
        <button class="chip active" data-type="">All</button>
        <button class="chip" data-type="income">Income</button>
        <button class="chip" data-type="expense">Expense</button>
        <select class="form-control" id="category-filter" style="width:auto;padding:8px 12px;"><option value="">All Categories</option></select>
        <input class="form-control" id="search-input" placeholder="Search description, category..." style="width:220px;padding:8px 12px;" />
      </div>
      <button class="btn btn-primary" id="add-tx-btn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        Add Transaction
      </button>
    </div>

    <div class="card">
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th><input type="checkbox" id="select-all" /></th><th>Date</th><th>Category</th><th>Description</th><th>Payment</th><th>Type</th><th style="text-align:right;">Amount</th><th></th></tr></thead>
          <tbody id="tx-body"><tr><td colspan="8"><div class="skeleton" style="height:20px;"></div></td></tr></tbody>
        </table>
      </div>
      <div class="flex-between mt-16" id="pagination-bar"></div>
    </div>

    <!-- Modal -->
    <div class="modal-overlay" id="tx-modal">
      <div class="modal-box">
        <div class="modal-header">
          <h3 id="modal-title">Add Transaction</h3>
          <button class="icon-btn" id="close-modal-btn">✕</button>
        </div>
        <form id="tx-form" novalidate>
          <div class="form-group">
            <label class="form-label">Type</label>
            <div class="flex gap-8">
              <button type="button" class="chip active" data-form-type="expense" style="flex:1;">Expense</button>
              <button type="button" class="chip" data-form-type="income" style="flex:1;">Income</button>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="tx-amount">Amount</label>
              <input class="form-control" type="number" id="tx-amount" step="0.01" min="0.01" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="tx-date">Date</label>
              <input class="form-control" type="date" id="tx-date" required />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="tx-category">Category</label>
            <select class="form-control" id="tx-category" required></select>
          </div>
          <div class="form-group">
            <label class="form-label" for="tx-description">Description</label>
            <input class="form-control" type="text" id="tx-description" maxlength="200" placeholder="Optional note" />
          </div>
          <div class="form-group">
            <label class="form-label" for="tx-payment">Payment Method</label>
            <select class="form-control" id="tx-payment">
              <option>Cash</option><option>Card</option><option>Bank Transfer</option><option>UPI</option><option>Wallet</option><option>Other</option>
            </select>
          </div>
          <div class="form-error" id="tx-form-error"></div>
          <button type="submit" class="btn btn-primary btn-block" id="tx-submit-btn">Save Transaction</button>
        </form>
      </div>
    </div>
  `;

  let formType = 'expense';

  // ===== Load categories =====
  try {
    const res = await Api.getCategories();
    categories = res.data;
    const catFilter = document.getElementById('category-filter');
    [...categories.income, ...categories.expense].forEach((c) => {
      if (![...catFilter.options].some((o) => o.value === c)) {
        catFilter.insertAdjacentHTML('beforeend', `<option value="${c}">${c}</option>`);
      }
    });
    populateFormCategories();
  } catch (err) {
    showToast(err.message, 'error');
  }

  function populateFormCategories() {
    const select = document.getElementById('tx-category');
    const list = formType === 'income' ? categories.income : categories.expense;
    select.innerHTML = list.map((c) => `<option value="${c}">${c}</option>`).join('');
  }

  document.querySelectorAll('[data-form-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-form-type]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      formType = btn.dataset.formType;
      populateFormCategories();
    });
  });

  // ===== Filters =====
  document.querySelectorAll('.chip[data-type]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip[data-type]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.type = chip.dataset.type;
      state.page = 1;
      loadTransactions();
    });
  });
  document.getElementById('category-filter').addEventListener('change', (e) => {
    state.category = e.target.value;
    state.page = 1;
    loadTransactions();
  });
  document.getElementById('search-input').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value;
      state.page = 1;
      loadTransactions();
    }, 400)
  );

  // ===== Modal open/close =====
  const modal = document.getElementById('tx-modal');
  document.getElementById('add-tx-btn').addEventListener('click', () => openModal());
  document.getElementById('close-modal-btn').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  function openModal(tx = null) {
    editingId = tx ? tx._id : null;
    document.getElementById('modal-title').textContent = tx ? 'Edit Transaction' : 'Add Transaction';
    document.getElementById('tx-form-error').textContent = '';
    formType = tx ? tx.type : 'expense';
    document.querySelectorAll('[data-form-type]').forEach((b) => b.classList.toggle('active', b.dataset.formType === formType));
    populateFormCategories();

    document.getElementById('tx-amount').value = tx ? tx.amount : '';
    document.getElementById('tx-date').value = tx ? tx.date.split('T')[0] : new Date().toISOString().split('T')[0];
    document.getElementById('tx-description').value = tx ? tx.description : '';
    document.getElementById('tx-payment').value = tx ? tx.paymentMethod : 'Cash';
    setTimeout(() => { document.getElementById('tx-category').value = tx ? tx.category : categories.expense[0]; }, 0);

    modal.classList.add('open');
  }
  function closeModal() {
    modal.classList.remove('open');
    document.getElementById('tx-form').reset();
    editingId = null;
  }

  document.getElementById('tx-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('tx-form-error');
    errorEl.textContent = '';
    const submitBtn = document.getElementById('tx-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    const payload = {
      type: formType,
      amount: parseFloat(document.getElementById('tx-amount').value),
      category: document.getElementById('tx-category').value,
      description: document.getElementById('tx-description').value.trim(),
      paymentMethod: document.getElementById('tx-payment').value,
      date: document.getElementById('tx-date').value,
    };

    try {
      if (editingId) {
        await Api.updateTransaction(editingId, payload);
        showToast('Transaction updated!', 'success');
      } else {
        await Api.createTransaction(payload);
        showToast('Transaction added!', 'success');
      }
      closeModal();
      loadTransactions();
    } catch (err) {
      errorEl.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Save Transaction';
    }
  });

  // ===== Load & render table =====
  async function loadTransactions() {
    const tbody = document.getElementById('tx-body');
    tbody.innerHTML = `<tr><td colspan="8"><div class="skeleton" style="height:20px;"></div></td></tr>`;

    const params = new URLSearchParams();
    if (state.type) params.set('type', state.type);
    if (state.category) params.set('category', state.category);
    if (state.search) params.set('search', state.search);
    params.set('page', state.page);
    params.set('limit', state.limit);

    try {
      const res = await Api.getTransactions(`?${params.toString()}`);
      const transactions = res.data.transactions;
      renderTable(transactions);
      renderPagination(res.page, res.totalPages, res.total);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderTable(transactions) {
    const tbody = document.getElementById('tx-body');
    if (!transactions.length) {
      tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state">No transactions found. Try adjusting filters or add a new one.</div></td></tr>`;
      return;
    }
    tbody.innerHTML = transactions
      .map(
        (t) => `
      <tr>
        <td><input type="checkbox" class="row-check" data-id="${t._id}" /></td>
        <td>${formatDate(t.date)}</td>
        <td>${escapeHtml(t.category)}</td>
        <td>${escapeHtml(t.description) || '-'}</td>
        <td>${escapeHtml(t.paymentMethod)}</td>
        <td><span class="badge badge-${t.type}">${t.type}</span></td>
        <td style="text-align:right;font-weight:700;">${t.type === 'expense' ? '-' : '+'}${formatCurrency(t.amount)}</td>
        <td>
          <div class="row-actions">
            <button class="icon-btn btn-sm edit-btn" data-id="${t._id}" title="Edit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="icon-btn btn-sm delete-btn" data-id="${t._id}" title="Delete">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6m5 0V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.edit-btn').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const res = await Api.getTransaction(btn.dataset.id);
        openModal(res.data.transaction);
      })
    );
    tbody.querySelectorAll('.delete-btn').forEach((btn) =>
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this transaction? This cannot be undone.')) return;
        try {
          await Api.deleteTransaction(btn.dataset.id);
          showToast('Transaction deleted.', 'success');
          loadTransactions();
        } catch (err) {
          showToast(err.message, 'error');
        }
      })
    );
  }

  function renderPagination(page, totalPages, total) {
    const bar = document.getElementById('pagination-bar');
    if (!total) { bar.innerHTML = ''; return; }
    bar.innerHTML = `
      <span class="text-sm text-muted">Showing page ${page} of ${totalPages || 1} (${total} total)</span>
      <div class="flex gap-8">
        <button class="btn btn-secondary btn-sm" id="prev-page" ${page <= 1 ? 'disabled' : ''}>Previous</button>
        <button class="btn btn-secondary btn-sm" id="next-page" ${page >= totalPages ? 'disabled' : ''}>Next</button>
      </div>`;
    const prev = document.getElementById('prev-page');
    const next = document.getElementById('next-page');
    if (prev) prev.addEventListener('click', () => { state.page--; loadTransactions(); });
    if (next) next.addEventListener('click', () => { state.page++; loadTransactions(); });
  }

  loadTransactions();
})();
