/**
 * Computes a 0-100 "Financial Health Score" based on a weighted blend of:
 *  - Savings rate (income vs expense over the trailing month)
 *  - Budget adherence (actual spend vs configured budget limit)
 *  - Spending consistency (variance of monthly expenses over trailing 3 months)
 *
 * This is a heuristic score intended to give users a quick, intuitive signal —
 * not a formal financial/credit assessment.
 */
function computeFinancialHealthScore({ income, expense, budgetLimit, monthlyExpenseHistory = [] }) {
  // 1) Savings rate score (0-50 pts): reward saving >= 20% of income
  const savingsRate = income > 0 ? (income - expense) / income : 0;
  const savingsScore = clamp((savingsRate / 0.2) * 50, 0, 50);

  // 2) Budget adherence score (0-30 pts): reward staying under budget
  let adherenceScore = 30;
  if (budgetLimit && budgetLimit > 0) {
    const utilization = expense / budgetLimit;
    if (utilization <= 1) {
      adherenceScore = 30;
    } else {
      const overBy = utilization - 1;
      adherenceScore = clamp(30 - overBy * 60, 0, 30);
    }
  } else if (income > 0) {
    // No explicit budget set — fall back to using expense/income ratio as proxy
    const ratio = expense / income;
    adherenceScore = clamp(30 - Math.max(0, ratio - 0.7) * 100, 0, 30);
  }

  // 3) Consistency score (0-20 pts): reward stable, predictable spending
  let consistencyScore = 20;
  if (monthlyExpenseHistory.length >= 2) {
    const mean = average(monthlyExpenseHistory);
    const variance = average(monthlyExpenseHistory.map((v) => (v - mean) ** 2));
    const stdDev = Math.sqrt(variance);
    const coeffOfVariation = mean > 0 ? stdDev / mean : 0;
    consistencyScore = clamp(20 - coeffOfVariation * 40, 0, 20);
  }

  const total = Math.round(savingsScore + adherenceScore + consistencyScore);

  return {
    score: clamp(total, 0, 100),
    breakdown: {
      savingsScore: Math.round(savingsScore),
      adherenceScore: Math.round(adherenceScore),
      consistencyScore: Math.round(consistencyScore),
    },
    label: scoreLabel(total),
  };
}

function scoreLabel(score) {
  if (score >= 85) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 50) return 'Fair';
  if (score >= 30) return 'Needs Attention';
  return 'Critical';
}

function clamp(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

function average(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

module.exports = { computeFinancialHealthScore };
