/**
 * Shared utilities used across every page: toast notifications,
 * theme toggling, auth route guards, and formatting helpers.
 */

// ===== TOAST =====
function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 200ms ease';
    setTimeout(() => toast.remove(), 200);
  }, 3500);
}
window.showToast = showToast;

// ===== THEME =====
function initTheme() {
  const saved = localStorage.getItem('bb_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeToggleIcon(saved);
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('bb_theme', next);
  updateThemeToggleIcon(next);
  // Persist to backend if logged in (best-effort, silent failure)
  if (window.TokenStore && TokenStore.get()) {
    Api.updateProfile({ theme: next }).catch(() => {});
  }
}
function updateThemeToggleIcon(theme) {
  const btn = document.getElementById('theme-toggle-btn');
  if (!btn) return;
  btn.innerHTML = theme === 'light'
    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
    : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>';
}
window.initTheme = initTheme;
window.toggleTheme = toggleTheme;

// ===== AUTH GUARD =====
function requireAuth() {
  if (!TokenStore.get()) {
    window.location.href = '/index.html';
    return false;
  }
  return true;
}
function redirectIfAuthed() {
  if (TokenStore.get()) {
    window.location.href = '/dashboard.html';
  }
}
window.requireAuth = requireAuth;
window.redirectIfAuthed = redirectIfAuthed;

// ===== FORMATTING =====
const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

function formatCurrency(amount, currency = null) {
  const user = TokenStore.getUser();
  const cur = currency || (user && user.currency) || 'INR';
  const symbol = CURRENCY_SYMBOLS[cur] || cur + ' ';
  const num = Number(amount || 0);
  return `${symbol}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
window.formatCurrency = formatCurrency;

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}
window.formatDate = formatDate;

function debounce(fn, delay = 350) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
window.debounce = debounce;

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
window.escapeHtml = escapeHtml;

// ===== SIDEBAR TEMPLATE (injected into pages with .app-shell) =====
const NAV_ITEMS = [
  { href: 'dashboard.html', label: 'Dashboard', icon: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z' },
  { href: 'transactions.html', label: 'Transactions', icon: 'M3 10h18M7 15h1m4 0h5M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' },
  { href: 'budget.html', label: 'Budget Planner', icon: 'M12 2v20M2 12h20' },
  { href: 'analytics.html', label: 'Analytics', icon: 'M18 20V10M12 20V4M6 20v-6' },
  { href: 'ai-coach.html', label: 'AI Finance Coach', icon: 'M12 2a2 2 0 0 1 2 2v1a7 7 0 0 1 5 6.7V15l1.6 2.4a1 1 0 0 1-.8 1.6H4.2a1 1 0 0 1-.8-1.6L5 15v-3.3A7 7 0 0 1 10 5V4a2 2 0 0 1 2-2zM9 21h6' },
  { href: 'profile.html', label: 'Profile & Settings', icon: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm-8 9a8 8 0 0 1 16 0' },
];

function renderSidebar(activePage) {
  const user = TokenStore.getUser();
  const initials = user && user.name ? user.name.slice(0, 2).toUpperCase() : 'BB';

  const navHtml = NAV_ITEMS.map(
    (item) => `
    <a href="${item.href}" class="nav-link ${activePage === item.href ? 'active' : ''}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${item.icon}"/></svg>
      <span>${item.label}</span>
    </a>`
  ).join('');

  return `
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand">
        <span class="logo-mark">₿</span>
        <span>BudgetBuddy AI</span>
      </div>
      <nav class="sidebar-nav">${navHtml}</nav>
      <div class="sidebar-footer">
        <div class="flex-between">
          <div class="flex gap-8" style="align-items:center;">
            <div class="chat-avatar user" style="width:34px;height:34px;">${initials}</div>
            <div>
              <div style="font-size:0.85rem;font-weight:700;">${escapeHtml(user ? user.name : 'Guest')}</div>
              <div class="text-sm text-muted">${escapeHtml(user ? user.email : '')}</div>
            </div>
          </div>
          <button class="icon-btn" id="logout-btn" title="Log out">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          </button>
        </div>
      </div>
    </aside>`;
}

function renderTopbar(title) {
  return `
    <header class="topbar">
      <div class="flex gap-12" style="align-items:center;">
        <button class="menu-toggle" id="menu-toggle-btn">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <h1 class="topbar-title">${title}</h1>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn" id="theme-toggle-btn" title="Toggle theme"></button>
      </div>
    </header>`;
}

function initAppShell(activePage, title) {
  const shellRoot = document.getElementById('app-shell-root');
  if (!shellRoot) return;
  shellRoot.innerHTML = `
    <div class="app-shell">
      ${renderSidebar(activePage)}
      <div class="main-content">
        ${renderTopbar(title)}
        <div class="page-body" id="page-body"></div>
      </div>
    </div>
  `;

  initTheme();

  document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);
  document.getElementById('logout-btn').addEventListener('click', async () => {
    try { await Api.logout(); } catch (e) { /* ignore */ }
    TokenStore.clear();
    window.location.href = '/index.html';
  });
  const menuBtn = document.getElementById('menu-toggle-btn');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });
  }
}
window.initAppShell = initAppShell;
