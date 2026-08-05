const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const { Parser } = require('json2csv');
const Transaction = require('../models/Transaction');
const { catchAsync } = require('../middleware/errorHandler');
const { summarize, round2 } = require('../utils/financeCalculations');

async function getFilteredTransactions(req) {
  const { from, to, type } = req.query;
  const filter = { user: req.user.id };
  if (type) filter.type = type;
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from);
    if (to) filter.date.$lte = new Date(to);
  }
  return Transaction.find(filter).sort('-date');
}

// @route GET /api/export/csv
exports.exportCSV = catchAsync(async (req, res) => {
  const transactions = await getFilteredTransactions(req);
  const rows = transactions.map((t) => ({
    Date: t.date.toISOString().split('T')[0],
    Type: t.type,
    Category: t.category,
    Amount: t.amount,
    Description: t.description,
    PaymentMethod: t.paymentMethod,
  }));

  const parser = new Parser({ fields: ['Date', 'Type', 'Category', 'Amount', 'Description', 'PaymentMethod'] });
  const csv = parser.parse(rows);

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="budgetbuddy-report.csv"');
  res.status(200).send(csv);
});

// @route GET /api/export/excel
exports.exportExcel = catchAsync(async (req, res) => {
  const transactions = await getFilteredTransactions(req);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BudgetBuddy AI';
  const sheet = workbook.addWorksheet('Transactions');

  sheet.columns = [
    { header: 'Date', key: 'date', width: 15 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Amount', key: 'amount', width: 14 },
    { header: 'Description', key: 'description', width: 30 },
    { header: 'Payment Method', key: 'paymentMethod', width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

  transactions.forEach((t) => {
    sheet.addRow({
      date: t.date.toISOString().split('T')[0],
      type: t.type,
      category: t.category,
      amount: t.amount,
      description: t.description,
      paymentMethod: t.paymentMethod,
    });
  });

  const { income, expense, savings } = summarize(transactions);
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.addRows([
    ['Metric', 'Value'],
    ['Total Income', income],
    ['Total Expense', expense],
    ['Net Savings', savings],
    ['Generated On', new Date().toISOString()],
  ]);
  summarySheet.getRow(1).font = { bold: true };

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="budgetbuddy-report.xlsx"');
  await workbook.xlsx.write(res);
  res.end();
});

// @route GET /api/export/pdf
exports.exportPDF = catchAsync(async (req, res) => {
  const transactions = await getFilteredTransactions(req);
  const { income, expense, savings, cashFlow } = summarize(transactions);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="budgetbuddy-report.pdf"');

  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.pipe(res);

  doc.fontSize(20).fillColor('#4F46E5').text('BudgetBuddy AI — Financial Report', { align: 'left' });
  doc.moveDown(0.3);
  doc.fontSize(10).fillColor('#666').text(`Generated: ${new Date().toLocaleString()}`);
  doc.moveDown(1);

  doc.fontSize(13).fillColor('#111').text('Summary', { underline: true });
  doc.moveDown(0.4);
  doc.fontSize(11).fillColor('#333');
  doc.text(`Total Income: ${income}`);
  doc.text(`Total Expense: ${expense}`);
  doc.text(`Net Savings: ${savings}`);
  doc.text(`Cash Flow: ${cashFlow}`);
  doc.moveDown(1);

  doc.fontSize(13).fillColor('#111').text('Transactions', { underline: true });
  doc.moveDown(0.5);

  const tableTop = doc.y;
  const colX = { date: 40, type: 120, category: 190, amount: 340, desc: 410 };
  doc.fontSize(9).fillColor('#fff');
  doc.rect(40, tableTop, 515, 18).fill('#4F46E5');
  doc.fillColor('#fff').text('Date', colX.date, tableTop + 5);
  doc.text('Type', colX.type, tableTop + 5);
  doc.text('Category', colX.category, tableTop + 5);
  doc.text('Amount', colX.amount, tableTop + 5);
  doc.text('Description', colX.desc, tableTop + 5);

  let y = tableTop + 22;
  doc.fontSize(9).fillColor('#333');

  transactions.slice(0, 200).forEach((t, idx) => {
    if (y > 760) {
      doc.addPage();
      y = 40;
    }
    if (idx % 2 === 0) {
      doc.rect(40, y - 3, 515, 16).fill('#F3F4F6');
      doc.fillColor('#333');
    }
    doc.text(t.date.toISOString().split('T')[0], colX.date, y);
    doc.text(t.type, colX.type, y);
    doc.text(t.category, colX.category, y, { width: 140 });
    doc.text(String(round2(t.amount)), colX.amount, y);
    doc.text(t.description || '-', colX.desc, y, { width: 140 });
    y += 16;
  });

  doc.end();
});
