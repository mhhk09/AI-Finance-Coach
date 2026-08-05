const Groq = require('groq-sdk');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const { catchAsync, AppError } = require('../middleware/errorHandler');
const { getRangeForPeriod, summarize, round2 } = require('../utils/financeCalculations');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

/**
 * Builds a compact financial context string for the current user so the AI
 * can give grounded, personalized advice without us sending raw DB records.
 */
async function buildUserFinancialContext(userId) {
  const { start, end } = getRangeForPeriod('monthly');
  const transactions = await Transaction.find({ user: userId, date: { $gte: start, $lte: end } });
  const { income, expense, savings, budgetUtilization } = summarize(transactions);

  const categoryAgg = {};
  transactions
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      categoryAgg[t.category] = (categoryAgg[t.category] || 0) + t.amount;
    });
  const topCategories = Object.entries(categoryAgg)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, total]) => `${category}: ${round2(total)}`);

  const budgets = await Budget.find({ user: userId });
  const budgetSummary = budgets.map((b) => `${b.period}/${b.category}: limit ${b.limit}`).join(', ') || 'No budgets set';

  return `
User's current month financial snapshot:
- Income: ${income}
- Expenses: ${expense}
- Savings: ${savings}
- Budget Utilization: ${budgetUtilization}%
- Top spending categories: ${topCategories.join(', ') || 'No expense data yet'}
- Configured budgets: ${budgetSummary}
`.trim();
}

const SYSTEM_PROMPT = `You are "BudgetBuddy AI Coach", a friendly, knowledgeable personal finance assistant embedded in a budgeting app.
Rules:
- Give practical, specific, actionable financial advice grounded in the user's real data provided to you.
- Never give regulated investment/tax/legal advice as if licensed; add a brief neutral disclaimer only when giving investment-specific suggestions.
- Be concise but warm. Use short paragraphs, bullet points, and bold key numbers when helpful.
- If data is missing/insufficient, say so and ask a clarifying question instead of guessing.
- Currency values should be presented with the user's currency symbol when known, otherwise just numbers.`;

// @route POST /api/ai/chat  (streaming, Server-Sent Events)
exports.chatStream = catchAsync(async (req, res, next) => {
  const { message, history = [] } = req.body;
  if (!message || !message.trim()) {
    return next(new AppError('Message is required.', 400));
  }
  if (!process.env.GROQ_API_KEY) {
    return next(new AppError('AI service is not configured on the server.', 503));
  }

  const context = await buildUserFinancialContext(req.user.id);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const messages = [
    { role: 'system', content: `${SYSTEM_PROMPT}\n\n${context}` },
    ...history.slice(-10).map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.content })),
    { role: 'user', content: message },
  ];

  try {
    const stream = await groq.chat.completions.create({
      model: MODEL,
      messages,
      temperature: 0.6,
      max_tokens: 1024,
      stream: true,
    });

    for await (const chunk of stream) {
      const token = chunk.choices?.[0]?.delta?.content || '';
      if (token) {
        res.write(`data: ${JSON.stringify({ token })}\n\n`);
      }
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    console.error('[AI] Groq streaming error:', err.message);
    res.write(`data: ${JSON.stringify({ error: 'AI service error. Please try again.' })}\n\n`);
    res.end();
  }
});

// @route POST /api/ai/insights  (non-streaming, structured JSON insights for dashboard widget)
exports.generateInsights = catchAsync(async (req, res, next) => {
  if (!process.env.GROQ_API_KEY) {
    return next(new AppError('AI service is not configured on the server.', 503));
  }

  const context = await buildUserFinancialContext(req.user.id);

  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: 0.4,
    max_tokens: 700,
    messages: [
      {
        role: 'system',
        content:
          'You are a financial insight generator. Respond ONLY with valid JSON (no markdown fences, no prose outside JSON) matching this shape: ' +
          '{"insights": [{"title": string, "detail": string, "type": "tip"|"warning"|"positive"}], "recommendedMonthlyBudget": number}',
      },
      { role: 'user', content: context },
    ],
  });

  let raw = completion.choices[0]?.message?.content || '{}';
  raw = raw.replace(/```json|```/g, '').trim();

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    parsed = { insights: [], recommendedMonthlyBudget: null, note: 'AI response could not be parsed.' };
  }

  res.status(200).json({ success: true, data: parsed });
});
