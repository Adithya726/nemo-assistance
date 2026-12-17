import { getProfile } from './db';
import { computeSummary, computeInsights, inr, txForMonth, monthKey } from './finance';

const FIXED = ['Rent', 'EMI', 'Investments', 'Bills'];
export type Mood = 'happy' | 'wave' | 'thinking' | 'celebrate' | 'worried';
export type Reply = { content: string; mood: Mood; engine: 'gemini' | 'rules' };

const GEMINI_URL = (model: string, key: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

export function buildContext(userId: number) {
  const { data: profile } = getProfile(userId);
  const s = computeSummary(userId);
  const prev = new Date(); prev.setMonth(prev.getMonth() - 1);
  const lastMonth = computeSummary(userId, monthKey(prev));
  return {
    today: new Date().toISOString().slice(0, 10),
    profile,
    thisMonth: {
      income: s.income, incomeIsEstimate: s.incomeIsEstimate, expense: s.expense, expenseIsEstimate: s.expenseIsEstimate,
      left: s.left, daysLeft: s.daysLeft, dailyAllowance: s.dailyAllowance,
      byCategory: s.byCategory.map(c => ({ category: c.category, amount: c.amount, estimated: c.estimated })),
    },
    lastMonth: { income: lastMonth.incomeActual, expense: lastMonth.expenseActual, byCategory: lastMonth.byCategory.filter(c => !c.estimated).map(c => ({ category: c.category, amount: c.amount })) },
    budgets: s.budgets.map(b => ({ category: b.category, limit: b.amount, spent: b.spent })),
    goals: s.goals.map(g => ({ name: g.name, target: g.target, saved: g.saved, deadline: g.deadline })),
    recentTransactions: txForMonth(userId, s.month).slice(0, 25).map(t => ({ date: t.date, type: t.type, amount: t.amount, category: t.category, description: t.description })),
    trend: s.trend,
  };
}

function moodFor(text: string): Mood {
  if (/🎉|great job|well done|congrat|on track|nice work|awesome/i.test(text)) return 'celebrate';
  if (/over budget|overspen|careful|warning|exceed|crossed|more than you earn|thin/i.test(text)) return 'worried';
  return 'happy';
}

async function gemini(userId: number, history: { role: string; content: string }[], question: string): Promise<Reply | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const ctx = buildContext(userId);
  const system = `You are Nemo, a warm, upbeat personal finance companion for a user in India (a cute mint blob mascot).
Rules:
- Use ONLY the figures in the JSON context below. Never invent amounts, transactions or dates. Currency is INR, format like ₹12,345.
- If a value is marked estimated, say it is an estimate from onboarding.
- If the data needed to answer is missing, say exactly what is missing and ask the user to add it (e.g. "add your rent as an expense").
- Keep replies short for a phone screen: 2-5 short sentences or a few bullets. Friendly, specific, no jargon. One emoji max.
- Give practical, India-relevant suggestions (SIPs, emergency fund, UPI spend tracking) but no specific stock picks.
USER FINANCIAL CONTEXT (JSON):
${JSON.stringify(ctx)}`;
  const contents = [
    ...history.slice(-10).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    { role: 'user', parts: [{ text: question }] },
  ];
  try {
    const res = await fetch(GEMINI_URL(model, key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.4, maxOutputTokens: 500 } }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) { console.warn('Gemini error', res.status, (await res.text()).slice(0, 200)); return null; }
    const json: any = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('').trim();
    if (!text) return null;
    return { content: text, mood: moodFor(text), engine: 'gemini' };
  } catch (e) {
    console.warn('Gemini failed', (e as Error).message);
    return null;
  }
}

export async function transcribe(base64: string, mimeType: string): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const res = await fetch(GEMINI_URL(model, key), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mimeType, data: base64 } }, { text: 'Transcribe this short spoken answer exactly. Return only the transcript text, nothing else.' }] }] }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) return null;
  const json: any = await res.json();
  return json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

/** Deterministic answer engine computed from the user's real data. */
export function ruleReply(userId: number, q: string): Reply {
  const s = computeSummary(userId);
  const { data: profile } = getProfile(userId);
  const t = q.toLowerCase();
  const est = (flag: boolean) => (flag ? ' (estimated from your onboarding answers)' : '');
  const noData = !s.hasTransactions && !s.profileComplete;
  const reply = (content: string, mood?: Mood): Reply => ({ content, mood: mood || moodFor(content), engine: 'rules' });

  if (noData) return reply("I don't have any numbers to work with yet. Tell me your monthly income in Settings → Financial info, or add a few income and expense entries in the Money tab, and I'll answer with your real figures.", 'thinking');

  if (/^(hi|hello|hey|yo|namaste)\b/.test(t)) return reply(`Hey ${profile.name || 'there'}! 👋 Ask me anything about your money — what's left this month, where it's going, or how to hit a goal.`, 'wave');

  const amountMatch = t.replace(/,/g, '').match(/(?:₹|rs\.?|inr)?\s*(\d{3,9})/);
  if (/afford|can i (buy|spend|get)|should i buy/.test(t)) {
    if (!amountMatch) return reply('How much does it cost? Tell me the price (e.g. "Can I afford ₹15,000 headphones?") and I\'ll check it against this month.', 'thinking');
    const price = Number(amountMatch[1]);
    const after = s.left - price;
    if (after >= s.income * 0.2) return reply(`Yes — you have ${inr(s.left)} left this month${est(s.incomeIsEstimate || s.expenseIsEstimate)}. After ${inr(price)} you'd still keep ${inr(after)}, above a healthy 20% buffer. 🎉`, 'celebrate');
    if (after >= 0) return reply(`You can, but it's tight: ${inr(s.left)} left, so ${inr(price)} leaves only ${inr(after)} for ${s.daysLeft} days. Consider waiting until next month's income or saving up for it as a goal.`, 'worried');
    return reply(`Not this month — you have ${inr(s.left)} left and this costs ${inr(price)}, a gap of ${inr(-after)}. Want to make it a savings goal instead?`, 'worried');
  }

  if (/left|remaining|balance|how much (money )?(do i|i) have/.test(t)) {
    const overall = s.budgets.find(b => b.category === 'overall');
    let msg = `This month you've brought in ${inr(s.income)}${est(s.incomeIsEstimate)} and spent ${inr(s.expense)}${est(s.expenseIsEstimate)}, so ${s.left >= 0 ? `${inr(s.left)} is left` : `you're ${inr(-s.left)} over`}.`;
    if (s.daysLeft && s.dailyAllowance) msg += ` That's about ${inr(s.dailyAllowance)} a day for the next ${s.daysLeft} days.`;
    if (overall) msg += ` Your monthly budget has ${inr(overall.remaining)} remaining.`;
    return reply(msg, s.left < 0 ? 'worried' : 'happy');
  }

  if (/spend(ing)? (the )?most|where.*(money|spend)|biggest|top (category|expense)|breakdown/.test(t)) {
    if (!s.byCategory.length) return reply("I don't see any expenses yet. Add some in the Money tab or upload a bank statement and I'll break it down.", 'thinking');
    const top3 = s.byCategory.slice(0, 3).map(c => `• ${c.category}: ${inr(c.amount)} (${Math.round(c.share * 100)}%)`).join('\n');
    return reply(`Your top spends this month${est(s.byCategory[0].estimated)}:\n${top3}${(() => { const d = s.byCategory.find(c => !FIXED.includes(c.category)); return d ? `\nYour biggest flexible spend is ${d.category} — trimming it by 15% would free up ${inr(d.amount * 0.15)}.` : ''; })()}`, 'thinking');
  }

  if (/subscri/.test(t)) {
    const subs = txForMonth(userId, s.month).filter(x => x.category === 'Subscriptions');
    if (!subs.length) return reply('No subscription payments found this month. If you pay for Netflix, Spotify and the like, add them so I can track the yearly cost.', 'thinking');
    const total = subs.reduce((a, b) => a + b.amount, 0);
    return reply(`You paid ${inr(total)} for ${subs.length} subscription${subs.length > 1 ? 's' : ''} this month (${subs.map(x => x.description).join(', ')}). That's ${inr(total * 12)} a year — cancel any you haven't used in 30 days.`, 'thinking');
  }

  if (/budget/.test(t)) {
    if (!s.budgets.length) return reply(`You haven't set a budget yet. A good start is ${inr(Math.round((s.income * 0.7) / 500) * 500)} a month overall (70% of your income). Set it in Goals → Budgets.`, 'thinking');
    const lines = s.budgets.map(b => `• ${b.category === 'overall' ? 'Overall' : b.category}: ${inr(b.spent)} / ${inr(b.amount)} (${Math.round(b.percent * 100)}%)`).join('\n');
    const worst = [...s.budgets].sort((a, b) => b.percent - a.percent)[0];
    return reply(`Here's your budget status:\n${lines}${worst.percent >= 0.8 ? `\n${worst.category === 'overall' ? 'Your overall budget' : worst.category} needs care — ${inr(Math.max(0, worst.remaining))} left.` : '\nAll comfortably within limits. 🎉'}`, worst.percent >= 0.8 ? 'worried' : 'celebrate');
  }

  if (/goal|save for|saving for/.test(t)) {
    if (!s.goals.length) return reply('You have no savings goals yet. What are you saving for — an emergency fund, a trip, a laptop? Add one in the Goals tab and I\'ll work out the monthly amount.', 'thinking');
    const lines = s.goals.map(g => {
      let line = `• ${g.emoji} ${g.name}: ${inr(g.saved)} of ${inr(g.target)} (${Math.round(g.percent * 100)}%)`;
      if (g.deadline && g.saved < g.target) {
        const months = Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / (30.4 * 864e5)));
        line += ` — ${inr((g.target - g.saved) / months)}/month to finish on time`;
      }
      return line;
    }).join('\n');
    return reply(`Your goals:\n${lines}`, 'happy');
  }

  if (/save more|saving|save money|tips|cut|reduce/.test(t)) {
    const tips: string[] = [];
    const food = s.byCategory.find(c => c.category === 'Food');
    if (food && food.share > 0.15) tips.push(`Food is ${Math.round(food.share * 100)}% of spends (${inr(food.amount)}). Cooking 3 more meals a week could save ~${inr(food.amount * 0.25)}.`);
    const subs = s.byCategory.find(c => c.category === 'Subscriptions');
    if (subs) tips.push(`Review ${inr(subs.amount)}/month of subscriptions.`);
    if (s.savingsRate !== null && s.savingsRate < 0.2) tips.push(`Set up an auto-transfer of ${inr(s.income * 0.2)} on payday — save first, spend the rest.`);
    if (!s.budgets.length) tips.push('Set a monthly budget so I can warn you at 80%.');
    if (!tips.length) tips.push(`You're saving ${Math.round((s.savingsRate || 0) * 100)}% — solid! Put the surplus into a SIP or your emergency fund.`);
    return reply(tips.map(x => '• ' + x).join('\n'), 'thinking');
  }

  if (/last month|compare|vs/.test(t)) {
    const prev = s.trend[s.trend.length - 2];
    if (!prev || !prev.expense) return reply("I don't have last month's transactions to compare with. Upload last month's statement and I'll show the difference.", 'thinking');
    const diff = s.expenseActual - prev.expense;
    return reply(`So far this month you've spent ${inr(s.expenseActual)} vs ${inr(prev.expense)} for all of last month (${diff >= 0 ? inr(diff) + ' more' : inr(-diff) + ' less'}). Income: ${inr(s.incomeActual)} vs ${inr(prev.income)}.`, diff > 0 ? 'worried' : 'happy');
  }

  if (/income|earn|salary/.test(t)) return reply(`You've received ${inr(s.incomeActual)} this month${s.estimatedIncome ? `; your usual monthly income is ${inr(s.estimatedIncome)}` : ''}.`, 'happy');

  if (/emergency|fund/.test(t)) {
    const monthly = s.expense || s.estimatedExpenses;
    if (!monthly) return reply('Tell me your monthly expenses first and I can size your emergency fund.', 'thinking');
    return reply(`Aim for 6 months of expenses: about ${inr(monthly * 6)}. You have ${inr(s.savingsBalance)} in savings${s.savingsBalance ? '' : ' recorded'} — ${s.savingsBalance >= monthly * 6 ? "you're covered! 🎉" : `${inr(monthly * 6 - s.savingsBalance)} to go.`}`, 'thinking');
  }

  const insight = computeInsights(userId)[0];
  return reply(`Here's a quick snapshot: ${inr(s.income)} in, ${inr(s.expense)} out, ${inr(s.left)} left this month.${insight ? ` ${insight.title}: ${insight.body}` : ''}\nTry asking "Where am I spending most?" or "Can I afford ₹5,000 shoes?"`, 'happy');
}

export async function answer(userId: number, history: { role: string; content: string }[], question: string): Promise<Reply> {
  return (await gemini(userId, history, question)) || ruleReply(userId, question);
}
