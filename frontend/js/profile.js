(async function () {
  if (!requireAuth()) return;
  initAppShell('profile.html', 'Profile & Settings');

  const user = TokenStore.getUser();
  const body = document.getElementById('page-body');

  body.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <span class="card-title">Profile Information</span>
        <form id="profile-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="name">Full Name</label>
            <input class="form-control" type="text" id="name" value="${escapeHtml(user?.name || '')}" required minlength="2" />
          </div>
          <div class="form-group">
            <label class="form-label" for="email">Email</label>
            <input class="form-control" type="email" id="email" value="${escapeHtml(user?.email || '')}" disabled />
            <p class="form-hint">Email cannot be changed.</p>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="currency">Currency</label>
              <select class="form-control" id="currency">
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="monthlyIncomeGoal">Monthly Income Goal</label>
              <input class="form-control" type="number" id="monthlyIncomeGoal" min="0" step="0.01" value="${user?.monthlyIncomeGoal || 0}" />
            </div>
          </div>
          <div class="form-error" id="profile-error"></div>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </form>
      </div>

      <div class="card">
        <span class="card-title">Change Password</span>
        <form id="password-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="currentPassword">Current Password</label>
            <input class="form-control" type="password" id="currentPassword" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="newPassword">New Password</label>
            <input class="form-control" type="password" id="newPassword" required minlength="8" />
            <p class="form-hint">At least 8 characters.</p>
          </div>
          <div class="form-error" id="password-error"></div>
          <button type="submit" class="btn btn-secondary">Update Password</button>
        </form>

        <div class="mt-24">
          <span class="card-title">Appearance</span>
          <div class="flex-between">
            <span class="text-sm">Dark Mode</span>
            <button class="btn btn-secondary btn-sm" id="theme-toggle-inline">Toggle Theme</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card mt-24" style="border-color:var(--danger);">
      <span class="card-title" style="color:var(--danger);">Danger Zone</span>
      <div class="flex-between" style="flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-weight:700;">Delete Account</div>
          <p class="text-sm text-muted" style="max-width:480px;">
            Permanently deletes your account and <strong>all</strong> associated data — every transaction and budget you've created. This action cannot be undone.
          </p>
        </div>
        <button class="btn btn-danger" id="open-delete-modal-btn">Delete My Account</button>
      </div>
    </div>

    <div class="modal-overlay" id="delete-account-modal">
      <div class="modal-box">
        <div class="modal-header">
          <h3 style="color:var(--danger);">Delete Account</h3>
          <button class="icon-btn" id="close-delete-modal">✕</button>
        </div>
        <p class="text-sm mb-16">
          This will permanently delete your BudgetBuddy AI account, including every income and expense record and all budgets. <strong>This cannot be undone.</strong>
        </p>
        <form id="delete-account-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="delete-confirm-password">Enter your password to confirm</label>
            <div class="input-group">
              <input class="form-control" type="password" id="delete-confirm-password" required />
              <button type="button" class="toggle-visibility" data-target="delete-confirm-password">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>
          </div>
          <div class="form-error" id="delete-account-error"></div>
          <div class="flex gap-12">
            <button type="button" class="btn btn-secondary btn-block" id="cancel-delete-btn">Cancel</button>
            <button type="submit" class="btn btn-danger btn-block" id="confirm-delete-btn">Permanently Delete</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('currency').value = user?.currency || 'INR';

  document.getElementById('theme-toggle-inline').addEventListener('click', toggleTheme);

  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('profile-error');
    errorEl.textContent = '';
    try {
      const res = await Api.updateProfile({
        name: document.getElementById('name').value.trim(),
        currency: document.getElementById('currency').value,
        monthlyIncomeGoal: parseFloat(document.getElementById('monthlyIncomeGoal').value) || 0,
      });
      TokenStore.setUser(res.data.user);
      showToast('Profile updated!', 'success');
    } catch (err) {
      errorEl.textContent = err.message;
    }
  });

  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('password-error');
    errorEl.textContent = '';
    try {
      const res = await Api.updatePassword({
        currentPassword: document.getElementById('currentPassword').value,
        newPassword: document.getElementById('newPassword').value,
      });
      TokenStore.set(res.token);
      showToast('Password updated!', 'success');
      document.getElementById('password-form').reset();
    } catch (err) {
      errorEl.textContent = err.message;
    }
  });

  // ===== Delete Account (Danger Zone) =====
  const deleteModal = document.getElementById('delete-account-modal');
  const deleteForm = document.getElementById('delete-account-form');
  const deleteError = document.getElementById('delete-account-error');
  const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

  function openDeleteModal() {
    deleteError.textContent = '';
    deleteForm.reset();
    deleteModal.classList.add('open');
  }
  function closeDeleteModal() {
    deleteModal.classList.remove('open');
  }

  document.getElementById('open-delete-modal-btn').addEventListener('click', openDeleteModal);
  document.getElementById('close-delete-modal').addEventListener('click', closeDeleteModal);
  document.getElementById('cancel-delete-btn').addEventListener('click', closeDeleteModal);
  deleteModal.addEventListener('click', (e) => { if (e.target === deleteModal) closeDeleteModal(); });

  deleteModal.querySelectorAll('.toggle-visibility').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  });

  deleteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    deleteError.textContent = '';
    const password = document.getElementById('delete-confirm-password').value;

    if (!password) {
      deleteError.textContent = 'Please enter your password to confirm.';
      return;
    }

    confirmDeleteBtn.disabled = true;
    confirmDeleteBtn.textContent = 'Deleting...';

    try {
      await Api.deleteAccount(password);
      TokenStore.clear();
      showToast('Your account has been deleted.', 'success');
      window.location.href = '/index.html';
    } catch (err) {
      deleteError.textContent = err.message;
      confirmDeleteBtn.disabled = false;
      confirmDeleteBtn.textContent = 'Permanently Delete';
    }
  });
})();
