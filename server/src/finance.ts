import { db, getProfile, Tx, Goal, Budget } from './db';

export const EXPENSE_CATEGORIES = ['Food', 'Groceries', 'Transport', 'Rent', 'Bills', 'Shopping', 'Subscriptions', 'Entertainment', 'Health', 'Education', 'EMI', 'Investments', 'Transfers', 'Other'];
export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Refund', 'Interest', 'Gift', 'Other Income'];

const KEYWORDS: [RegExp, string][] = [
  [/swiggy|zomato|domino|pizza|mcdonald|kfc|burger|cafe|restaurant|starbucks|eatsure|dunzo food|chai|biryani/i, 'Food'],
  [/bigbasket|blinkit|zepto|grofers|dmart|grocery|jiomart|instamart|more retail|reliance fresh|nature'?s basket/i, 'Groceries'],
  [/uber|ola|rapido|metro|irctc|petrol|fuel|hpcl|bpcl|indian oil|fastag|redbus|indigo|air india|vistara|parking|auto/i, 'Transport'],
  [/netflix|spotify|prime video|amazon prime|hotstar|jiocinema|youtube premium|apple\.com|icloud|google one|sonyliv|zee5|gaana|subscription/i, 'Subscriptions'],
  [/rent|landlord|nobroker|housing/i, 'Rent'],
  [/electricity|bescom|tneb|msedcl|tata power|adani elec|water bill|gas bill|broadband|airtel|jio|vodafone|vi postpaid|bsnl|recharge|dth|tata play|act fibernet|bill ?pay/i, 'Bills'],
  [/amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|ikea|croma|reliance digital|lifestyle|shoppers stop|zara|h&m/i, 'Shopping'],
  [/bookmyshow|pvr|inox|steam|playstation|movie|concert|game/i, 'Entertainment'],
  [/apollo|pharmeasy|1mg|netmeds|hospital|clinic|medplus|pharmacy|doctor|practo|gym|cult\.?fit/i, 'Health'],
  [/udemy|coursera|byju|unacademy|school|college|tuition|fees|book/i, 'Education'],
  [/emi|loan|bajaj fin|home credit|credit card payment|cc payment/i, 'EMI'],
  [/zerodha|groww|upstox|mutual fund|sip|ppf|nps|lic|insurance|policy/i, 'Investments'],
];
const INCOME_KEYWORDS: [RegExp, string][] = [
  [/salary|sal |payroll|stipend/i, 'Salary'],
  [/refund|reversal|cashback/i, 'Refund'],
  [/interest|int\.? ?pd|int credit/i, 'Interest'],
  [/freelance|upwork|fiverr|invoice|consult/i, 'Freelance'],
];

export function categorize(description: string, type: 'income' | 'expense'): string {
  const list = type === 'income' ? INCOME_KEYWORDS : KEYWORDS;
  for (const [re, cat] of list) if (re.test(description)) return cat;
  if (type === 'expense' && /upi|neft|imps|transfer|trf/i.test(description)) return 'Transfers';
  return type === 'income' ? 'Other Income' : 'Other';
}

export function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function prevMonth(m: string) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return monthKey(d);
}
function daysInMonth(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
}
const r = (n: number) => Math.round(n);
export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export function txForMonth(userId: number, month: string): Tx[] {
  return db.prepare("SELECT * FROM transactions WHERE user_id = ? AND substr(date,1,7) = ? ORDER BY date DESC, id DESC").all(userId, month) as Tx[];
}

export function computeSummary(userId: number, month = monthKey()) {
  const { data: profile } = getProfile(userId);
  const txs = txForMonth(userId, month);
  const incomeActual = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expenseActual = txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const estIncome = Number(profile.incomeMonthly) || 0;
  const estExpenses = profile.expenses ? Object.values(profile.expenses as Record<string, number>).reduce((s: number, v) => s + (Number(v) || 0), 0) : 0;

  const byCatMap: Record<string, number> = {};
  for (const t of txs) if (t.type === 'expense') byCatMap[t.category] = (byCatMap[t.category] || 0) + t.amount;
  let byCategory = Object.entries(byCatMap).map(([category, amount]) => ({ category, amount: r(amount), share: expenseActual ? amount / expenseActual : 0, estimated: false }));
  if (!byCategory.length && profile.expenses) {
    byCategory = Object.entries(profile.expenses as Record<string, number>).filter(([, v]) => Number(v) > 0)
      .map(([category, amount]) => ({ category, amount: r(Number(amount)), share: estExpenses ? Number(amount) / estExpenses : 0, estimated: true }));
  }
  byCategory.sort((a, b) => b.amount - a.amount);

  const incomeIsEstimate = incomeActual === 0 && estIncome > 0;
  const income = incomeIsEstimate ? estIncome : incomeActual;
  const expenseIsEstimate = expenseActual === 0 && estExpenses > 0;
  const expense = expenseIsEstimate ? estExpenses : expenseActual;

  const budgets = (db.prepare("SELECT * FROM budgets WHERE user_id = ? ORDER BY category = 'overall' DESC, category").all(userId) as Budget[]).map(b => {
    const spent = b.category === 'overall' ? expenseActual : (byCatMap[b.category] || 0);
    return { ...b, spent: r(spent), percent: b.amount ? spent / b.amount : 0, remaining: r(b.amount - spent) };
  });
  const goals = (db.prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at').all(userId) as Goal[]).map(g => ({ ...g, percent: Math.min(1, g.saved / g.target) }));

  const now = new Date();
  const isCurrent = month === monthKey(now);
  const dim = daysInMonth(month);
  const dayOfMonth = isCurrent ? now.getDate() : dim;
  const daysLeft = isCurrent ? dim - now.getDate() + 1 : 0;
  const left = income - expense;
  const overall = budgets.find(b => b.category === 'overall');
  const spendable = overall ? Math.min(overall.remaining, left) : left;

  const trend = [] as { month: string; income: number; expense: number }[];
  let m = month;
  for (let i = 0; i < 6; i++) {
    const row = db.prepare("SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount END),0) inc, COALESCE(SUM(CASE WHEN type='expense' THEN amount END),0) exp FROM transactions WHERE user_id=? AND substr(date,1,7)=?").get(userId, m) as any;
    trend.unshift({ month: m, income: r(row.inc), expense: r(row.exp) });
    m = prevMonth(m);
  }
  const recent = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, id DESC LIMIT 8').all(userId) as Tx[];
  const lastMonthExpense = trend[trend.length - 2]?.expense || 0;

  return {
    month,
    income: r(income), incomeIsEstimate,
    expense: r(expense), expenseIsEstimate,
    incomeActual: r(incomeActual), expenseActual: r(expenseActual),
    estimatedIncome: r(estIncome), estimatedExpenses: r(estExpenses),
    left: r(left),
    savingsRate: income > 0 ? (income - expense) / income : null,
    daysLeft, dayOfMonth, daysInMonth: dim,
    dailyAllowance: daysLeft > 0 && spendable > 0 ? r(spendable / daysLeft) : 0,
    byCategory, budgets, goals, recent, trend, lastMonthExpense,
    totalSaved: r(goals.reduce((s, g) => s + g.saved, 0)),
    hasTransactions: txs.length > 0,
    profileComplete: !!profile.incomeMonthly,
    savingsBalance: Number(profile.savings) || 0,
    debt: Number(profile.debt) || 0,
  };
}

export type Insight = { id: string; mood: 'happy' | 'worried' | 'celebrate' | 'thinking' | 'wave'; title: string; body: string; action?: { label: string; route: string } };

export function computeInsights(userId: number): Insight[] {
  const s = computeSummary(userId);
  const out: Insight[] = [];
  if (!s.profileComplete && !s.hasTransactions) {
    return [{ id: 'start', mood: 'wave', title: "Let's get to know your money", body: 'Tell me your monthly income or add a few transactions, and I will start spotting patterns for you.', action: { label: 'Add a transaction', route: '/money' } }];
  }
  for (const b of s.budgets) {
    if (b.percent >= 1) out.push({ id: `over-${b.category}`, mood: 'worried', title: `${b.category === 'overall' ? 'Monthly' : b.category} budget crossed`, body: `You've spent ${inr(b.spent)} of ${inr(b.amount)} — ${inr(-b.remaining)} over. Let's slow down for the rest of the month.`, action: { label: 'See budgets', route: '/budgets' } });
    else if (b.percent >= 0.8) out.push({ id: `near-${b.category}`, mood: 'worried', title: `${Math.round(b.percent * 100)}% of ${b.category === 'overall' ? 'your monthly' : b.category} budget used`, body: `Only ${inr(b.remaining)} left with ${s.daysLeft} days to go.`, action: { label: 'See budgets', route: '/budgets' } });
  }
  const top = s.byCategory.find(c => !['Rent', 'EMI', 'Investments', 'Bills'].includes(c.category));
  if (top && top.share > 0.08 && !top.estimated) out.push({ id: 'top-cat', mood: 'thinking', title: `${top.category} is your top flexible spend`, body: `${inr(top.amount)} this month — ${Math.round(top.share * 100)}% of everything you spent.`, action: { label: 'Ask Nemo why', route: '/chat?q=Where am I spending most?' } });
  const subs = s.byCategory.find(c => c.category === 'Subscriptions');
  if (subs && subs.amount > 0 && !subs.estimated) out.push({ id: 'subs', mood: 'thinking', title: 'Subscription check', body: `${inr(subs.amount)} went to subscriptions this month. That's ${inr(subs.amount * 12)} a year — worth a quick review?` });
  if (s.savingsRate !== null && (s.hasTransactions || s.expenseIsEstimate)) {
    if (s.savingsRate >= 0.3) out.push({ id: 'save-good', mood: 'celebrate', title: `Saving ${Math.round(s.savingsRate * 100)}% so far`, body: `You're keeping ${inr(s.left)} of ${inr(s.income)}${s.incomeIsEstimate ? ' (estimated income)' : ''}. That's a great rhythm!` });
    else if (s.savingsRate < 0.1 && s.hasTransactions) out.push({ id: 'save-low', mood: 'worried', title: 'Savings are running thin', body: s.left < 0 ? `You've spent ${inr(-s.left)} more than you earned this month.` : `Only ${inr(s.left)} left from this month's income. Aim for at least 20%.` });
  }
  if (s.lastMonthExpense > 0 && s.expenseActual > 0 && s.dayOfMonth < s.daysInMonth) {
    const pace = (s.expenseActual / s.dayOfMonth) * s.daysInMonth;
    const diff = pace - s.lastMonthExpense;
    if (Math.abs(diff) / s.lastMonthExpense > 0.1) out.push({ id: 'pace', mood: diff > 0 ? 'worried' : 'happy', title: diff > 0 ? 'Spending faster than last month' : 'Spending slower than last month', body: `At this pace you'll spend about ${inr(pace)} this month vs ${inr(s.lastMonthExpense)} last month.` });
  }
  for (const g of s.goals) {
    if (g.saved >= g.target) out.push({ id: `goal-${g.id}`, mood: 'celebrate', title: `${g.emoji} ${g.name} reached!`, body: `You saved ${inr(g.target)}. Time to celebrate — and set the next one?`, action: { label: 'View goals', route: '/goals' } });
    else if (g.deadline) {
      const months = Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / (30.4 * 864e5)));
      const need = (g.target - g.saved) / months;
      out.push({ id: `goal-${g.id}`, mood: 'happy', title: `${g.emoji} ${g.name}: ${Math.round((g.saved / g.target) * 100)}% there`, body: `Put aside ${inr(need)}/month to hit ${inr(g.target)} by ${new Date(g.deadline).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}.`, action: { label: 'View goals', route: '/goals' } });
    }
  }
  if (s.dailyAllowance > 0) out.push({ id: 'daily', mood: 'happy', title: `${inr(s.dailyAllowance)} a day`, body: `That's what you can spend each day for the next ${s.daysLeft} days and still stay on track.` });
  return out.slice(0, 6);
}
