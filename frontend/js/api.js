/**
 * BudgetBuddy AI — API client
 * Thin wrapper around fetch() that injects the JWT, handles JSON parsing,
 * and normalizes error handling across the app.
 */
const API_BASE = 'https://ai-finance-coach-cdk3.onrender.com/api';
const TokenStore = {
  get() {
    return localStorage.getItem('bb_token');
  },
  set(token) {
    localStorage.setItem('bb_token', token);
  },
  clear() {
    localStorage.removeItem('bb_token');
    localStorage.removeItem('bb_user');
  },
  getUser() {
    const raw = localStorage.getItem('bb_user');
    return raw ? JSON.parse(raw) : null;
  },
  setUser(user) {
    localStorage.setItem('bb_user', JSON.stringify(user));
  },
};

async function apiRequest(path, { method = 'GET', body, headers = {}, isForm = false } = {}) {
  const token = TokenStore.get();

  const opts = {
    method,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    credentials: 'include',
  };

  if (body !== undefined) {
    opts.body = isForm ? body : JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, opts);
  } catch (networkErr) {
    throw new Error('Network error. Please check your connection and try again.');
  }

  // Handle non-JSON responses (file downloads) by returning the raw response
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
    return res;
  }

  const data = await res.json();

  if (!res.ok || data.success === false) {
    // A 401 here means "your session/JWT is invalid" and should log the user
    // out. But endpoints where the user re-confirms their password for a
    // sensitive in-session action (change password, delete account) should
    // never trigger that — a wrong confirmation password there is a
    // validation failure, not a session failure, and the backend correctly
    // returns 400 for it (not 401). This exclusion list is defense-in-depth
    // in case that ever changes.
    const SESSION_SAFE_PATHS = ['/auth/update-password', '/auth/delete-account'];
    const isSessionSafePath = SESSION_SAFE_PATHS.some((p) => path.includes(p));

    if (res.status === 401 && !isSessionSafePath && !path.includes('/auth/login') && !path.includes('/auth/signup')) {
      TokenStore.clear();
      if (!window.location.pathname.includes('index.html') && window.location.pathname !== '/') {
        window.location.href = '/index.html';
      }
    }
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }

  return data;
}

const Api = {
  // ---- Auth ----
  signup: (payload) => apiRequest('/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  me: () => apiRequest('/auth/me'),
  forgotPassword: (email) => apiRequest('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token, password) =>
    apiRequest(`/auth/reset-password/${token}`, { method: 'PATCH', body: { password } }),
  updatePassword: (payload) => apiRequest('/auth/update-password', { method: 'PATCH', body: payload }),
  updateProfile: (payload) => apiRequest('/auth/update-profile', { method: 'PATCH', body: payload }),
  deleteAccount: (password) => apiRequest('/auth/delete-account', { method: 'DELETE', body: { password } }),

  // ---- Transactions ----
  getTransactions: (query = '') => apiRequest(`/transactions${query}`),
  getTransaction: (id) => apiRequest(`/transactions/${id}`),
  createTransaction: (payload) => apiRequest('/transactions', { method: 'POST', body: payload }),
  updateTransaction: (id, payload) => apiRequest(`/transactions/${id}`, { method: 'PATCH', body: payload }),
  deleteTransaction: (id) => apiRequest(`/transactions/${id}`, { method: 'DELETE' }),
  bulkDeleteTransactions: (ids) => apiRequest('/transactions/bulk', { method: 'DELETE', body: { ids } }),
  getCategories: () => apiRequest('/transactions/meta/categories'),

  // ---- Budgets ----
  getBudgets: () => apiRequest('/budgets'),
  saveBudget: (payload) => apiRequest('/budgets', { method: 'POST', body: payload }),
  deleteBudget: (id) => apiRequest(`/budgets/${id}`, { method: 'DELETE' }),

  // ---- Dashboard / Analytics ----
  getSummary: (period = 'monthly') => apiRequest(`/dashboard/summary?period=${period}`),
  getIncomeVsExpense: (period = 'monthly', count = 6) =>
    apiRequest(`/dashboard/analytics/income-vs-expense?period=${period}&count=${count}`),
  getCategoryBreakdown: (type = 'expense', period = 'monthly') =>
    apiRequest(`/dashboard/analytics/category-breakdown?type=${type}&period=${period}`),
  getSavingsTrend: (count = 6) => apiRequest(`/dashboard/analytics/savings-trend?count=${count}`),
  getBudgetUtilization: () => apiRequest('/dashboard/analytics/budget-utilization'),

  // ---- AI ----
  getAIInsights: () => apiRequest('/ai/insights', { method: 'POST' }),

  // ---- Export ----
  exportUrl: (type, params = '') => `${API_BASE}/export/${type}${params}`,
};

window.Api = Api;
window.TokenStore = TokenStore;
