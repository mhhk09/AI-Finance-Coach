/**
 * Utility helpers for computing date range boundaries and aggregating
 * income/expense figures across daily, weekly, monthly, and yearly periods.
 */

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

const startOfWeek = (d = new Date()) => {
  const date = new Date(d);
  const day = date.getDay(); // 0 = Sunday
  const diff = date.getDate() - day;
  return startOfDay(new Date(date.setDate(diff)));
};
const endOfWeek = (d = new Date()) => {
  const start = startOfWeek(d);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return endOfDay(end);
};

const startOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);

const startOfYear = (d = new Date()) => new Date(d.getFullYear(), 0, 1);
const endOfYear = (d = new Date()) => new Date(d.getFullYear(), 11, 31, 23, 59, 59, 999);

/**
 * Returns { start, end } Date range for a given period keyword.
 */
const getRangeForPeriod = (period, referenceDate = new Date()) => {
  switch (period) {
    case 'daily':
      return { start: startOfDay(referenceDate), end: endOfDay(referenceDate) };
    case 'weekly':
      return { start: startOfWeek(referenceDate), end: endOfWeek(referenceDate) };
    case 'monthly':
      return { start: startOfMonth(referenceDate), end: endOfMonth(referenceDate) };
    case 'yearly':
      return { start: startOfYear(referenceDate), end: endOfYear(referenceDate) };
    default:
      throw new Error(`Unknown period: ${period}`);
  }
};

/**
 * Aggregates income & expense totals for a list of transactions.
 */
const summarize = (transactions) => {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  const savings = income - expense;
  const budgetUtilization = income > 0 ? Math.round((expense / income) * 10000) / 100 : 0;
  return {
    income: round2(income),
    expense: round2(expense),
    savings: round2(savings),
    cashFlow: round2(income - expense),
    budgetUtilization, // % of income spent
  };
};

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;

module.exports = {
  startOfDay, endOfDay,
  startOfWeek, endOfWeek,
  startOfMonth, endOfMonth,
  startOfYear, endOfYear,
  getRangeForPeriod,
  summarize,
  round2,
};
