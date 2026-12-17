import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { db, getProfile, DEFAULT_NOTIF } from './db';
import { computeSummary, computeInsights, categorize, EXPENSE_CATEGORIES, INCOME_CATEGORIES, monthKey } from './finance';
import { answer, transcribe } from './ai';
import { parseUpload } from './statement';

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));
const JWT_SECRET = process.env.JWT_SECRET || 'nemo-dev-secret';
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

type AuthedReq = Request & { userId: number };
const wrap = (fn: (req: AuthedReq, res: Response) => any) => async (req: Request, res: Response, next: NextFunction) => {
  try { await fn(req as AuthedReq, res); } catch (e) { next(e); }
};
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (msg: string) => new HttpError(400, msg);

function auth(req: Request, _res: Response, next: NextFunction) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  try {
    const p = jwt.verify(token, JWT_SECRET) as { uid: number };
    const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(p.uid);
    if (!exists) throw new Error();
    (req as AuthedReq).userId = p.uid;
    next();
  } catch { next(new HttpError(401, 'Please log in again.')); }
}
const sign = (uid: number) => jwt.sign({ uid }, JWT_SECRET, { expiresIn: '30d' });
const publicUser = (uid: number) => {
  const u = db.prepare('SELECT id, email, name, created_at FROM users WHERE id = ?').get(uid) as any;
  const p = getProfile(uid);
  return { ...u, profile: p.data, onboarding: p.onboarding };
};
const isDate = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const posNum = (v: any) => typeof v === 'number' ? v : Number(v);

app.get('/', (_req, res) => res.json({ name: 'Nemo API', ok: true }));
app.get('/health', (_req, res) => res.json({ ok: true, ai: process.env.GEMINI_API_KEY ? 'gemini' : 'rules' }));
app.get('/meta/categories', (_req, res) => res.json({ expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES }));

// ---------- Auth ----------
app.post('/auth/signup', wrap(async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw bad('Enter a valid email.');
  if (!password || String(password).length < 6) throw bad('Password needs at least 6 characters.');
  if (!name || !String(name).trim()) throw bad('Tell us your name.');
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(String(email).toLowerCase())) throw new HttpError(409, 'An account with this email already exists.');
  const hash = await bcrypt.hash(String(password), 10);
  const info = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)').run(String(email).toLowerCase(), hash, String(name).trim());
  const uid = Number(info.lastInsertRowid);
  db.prepare('INSERT INTO profiles (user_id, data) VALUES (?, ?)').run(uid, JSON.stringify({ name: String(name).trim() }));
  res.status(201).json({ token: sign(uid), user: publicUser(uid) });
}));
app.post('/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase()) as any;
  if (!u || !(await bcrypt.compare(String(password || ''), u.password_hash))) throw new HttpError(401, 'Email or password is incorrect.');
  res.json({ token: sign(u.id), user: publicUser(u.id) });
}));
app.get('/auth/me', auth, wrap((req, res) => res.json({ user: publicUser(req.userId) })));
app.delete('/auth/me', auth, wrap((req, res) => { db.prepare('DELETE FROM users WHERE id = ?').run(req.userId); res.json({ ok: true }); }));

// ---------- Profile / onboarding ----------
app.get('/profile', auth, wrap((req, res) => res.json(getProfile(req.userId))));
app.put('/profile', auth, wrap((req, res) => {
  const cur = getProfile(req.userId);
  const data = { ...cur.data, ...(req.body?.data || {}) };
  const onboarding = { ...cur.onboarding, ...(req.body?.onboarding || {}) };
  db.prepare(`INSERT INTO profiles (user_id, data, onboarding, updated_at) VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, onboarding = excluded.onboarding, updated_at = excluded.updated_at`)
    .run(req.userId, JSON.stringify(data), JSON.stringify(onboarding));
  if (data.name) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(String(data.name), req.userId);
  res.json({ data, onboarding });
}));

// ---------- Transactions ----------
function validateTx(b: any, partial = false) {
  const out: any = {};
  if (!partial || b.type !== undefined) { if (!['income', 'expense'].includes(b.type)) throw bad('Type must be income or expense.'); out.type = b.type; }
  if (!partial || b.amount !== undefined) { const a = posNum(b.amount); if (!(a > 0) || a > 1e9) throw bad('Enter an amount greater than 0.'); out.amount = Math.round(a * 100) / 100; }
  if (!partial || b.date !== undefined) { if (!isDate(b.date)) throw bad('Date must be YYYY-MM-DD.'); out.date = b.date; }
  if (b.description !== undefined) out.description = String(b.description).slice(0, 140);
  if (b.category !== undefined && String(b.category).trim()) out.category = String(b.category).trim();
  return out;
}
app.get('/transactions', auth, wrap((req, res) => {
  const { type, category, from, to, month, q } = req.query as Record<string, string>;
  let sql = 'SELECT * FROM transactions WHERE user_id = ?'; const args: any[] = [req.userId];
  if (type) { sql += ' AND type = ?'; args.push(type); }
  if (category) { sql += ' AND category = ?'; args.push(category); }
  if (month) { sql += ' AND substr(date,1,7) = ?'; args.push(month); }
  if (from) { sql += ' AND date >= ?'; args.push(from); }
  if (to) { sql += ' AND date <= ?'; args.push(to); }
  if (q) { sql += ' AND description LIKE ?'; args.push(`%${q}%`); }
  sql += ' ORDER BY date DESC, id DESC LIMIT 500';
  res.json({ transactions: db.prepare(sql).all(...args) });
}));
app.post('/transactions', auth, wrap((req, res) => {
  const t = validateTx(req.body || {});
  const category = t.category || categorize(t.description || '', t.type);
  const info = db.prepare('INSERT INTO transactions (user_id, type, amount, category, description, date, source) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.userId, t.type, t.amount, category, t.description || '', t.date, req.body.source === 'voice' ? 'voice' : 'manual');
  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ transaction: tx, alerts: budgetAlerts(req.userId) });
}));
app.put('/transactions/:id', auth, wrap((req, res) => {
  const t = validateTx(req.body || {}, true);
  const keys = Object.keys(t);
  if (!keys.length) throw bad('Nothing to update.');
  const info = db.prepare(`UPDATE transactions SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ? AND user_id = ?`).run(...keys.map(k => t[k]), req.params.id, req.userId);
  if (!info.changes) throw new HttpError(404, 'Transaction not found.');
  res.json({ transaction: db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id), alerts: budgetAlerts(req.userId) });
}));
app.delete('/transactions/:id', auth, wrap((req, res) => {
  const info = db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  if (!info.changes) throw new HttpError(404, 'Transaction not found.');
  res.json({ ok: true });
}));

function budgetAlerts(userId: number) {
  return computeSummary(userId).budgets.filter(b => b.percent >= 0.8)
    .map(b => ({ category: b.category, percent: Math.round(b.percent * 100), spent: b.spent, amount: b.amount }));
}

// ---------- Budgets ----------
app.get('/budgets', auth, wrap((req, res) => res.json({ budgets: computeSummary(req.userId).budgets })));
app.put('/budgets', auth, wrap((req, res) => {
  const category = String(req.body?.category || '').trim() || 'overall';
  const amount = posNum(req.body?.amount);
  if (!(amount > 0)) throw bad('Budget must be greater than 0.');
  db.prepare('INSERT INTO budgets (user_id, category, amount) VALUES (?, ?, ?) ON CONFLICT(user_id, category) DO UPDATE SET amount = excluded.amount').run(req.userId, category, amount);
  res.json({ budgets: computeSummary(req.userId).budgets });
}));
app.delete('/budgets/:id', auth, wrap((req, res) => {
  db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  res.json({ budgets: computeSummary(req.userId).budgets });
}));

// ---------- Goals ----------
app.get('/goals', auth, wrap((req, res) => res.json({ goals: computeSummary(req.userId).goals })));
app.post('/goals', auth, wrap((req, res) => {
  const { name, target, saved = 0, deadline = null, emoji = '🎯' } = req.body || {};
  if (!name || !String(name).trim()) throw bad('Give your goal a name.');
  if (!(posNum(target) > 0)) throw bad('Target must be greater than 0.');
  if (deadline && !isDate(deadline)) throw bad('Deadline must be YYYY-MM-DD.');
  const info = db.prepare('INSERT INTO goals (user_id, name, target, saved, deadline, emoji) VALUES (?, ?, ?, ?, ?, ?)').run(req.userId, String(name).trim(), posNum(target), Math.max(0, posNum(saved) || 0), deadline, emoji);
  res.status(201).json({ goal: db.prepare('SELECT * FROM goals WHERE id = ?').get(info.lastInsertRowid) });
}));
app.put('/goals/:id', auth, wrap((req, res) => {
  const g = db.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?').get(req.params.id, req.userId) as any;
  if (!g) throw new HttpError(404, 'Goal not found.');
  const b = req.body || {};
  const next = { name: b.name ?? g.name, target: b.target !== undefined ? posNum(b.target) : g.target, saved: b.saved !== undefined ? posNum(b.saved) : g.saved, deadline: b.deadline !== undefined ? b.deadline : g.deadline, emoji: b.emoji ?? g.emoji };
  if (b.add !== undefined) next.saved = Math.max(0, g.saved + posNum(b.add));
  if (!(next.target > 0)) throw bad('Target must be greater than 0.');
  if (next.deadline && !isDate(next.deadline)) throw bad('Deadline must be YYYY-MM-DD.');
  db.prepare('UPDATE goals SET name=?, target=?, saved=?, deadline=?, emoji=? WHERE id=?').run(next.name, next.target, next.saved, next.deadline, next.emoji, g.id);
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(g.id) as any;
  res.json({ goal, reached: goal.saved >= goal.target && g.saved < g.target });
}));
app.delete('/goals/:id', auth, wrap((req, res) => {
  db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  res.json({ ok: true });
}));

// ---------- Dashboard ----------
app.get('/dashboard', auth, wrap((req, res) => {
  const month = (req.query.month as string) || monthKey();
  res.json({ summary: computeSummary(req.userId, month), insights: computeInsights(req.userId) });
}));
app.get('/insights', auth, wrap((req, res) => res.json({ insights: computeInsights(req.userId) })));

// ---------- Chat ----------
app.get('/conversations', auth, wrap((req, res) => {
  res.json({ conversations: db.prepare(`SELECT c.*, (SELECT content FROM messages m WHERE m.conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_message,
    (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count FROM conversations c WHERE user_id = ? ORDER BY updated_at DESC, id DESC`).all(req.userId) });
}));
app.post('/conversations', auth, wrap((req, res) => {
  const info = db.prepare('INSERT INTO conversations (user_id, title) VALUES (?, ?)').run(req.userId, String(req.body?.title || 'New chat').slice(0, 60));
  res.status(201).json({ conversation: db.prepare('SELECT * FROM conversations WHERE id = ?').get(info.lastInsertRowid) });
}));
const ownConv = (id: any, uid: number) => {
  const c = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?').get(id, uid);
  if (!c) throw new HttpError(404, 'Conversation not found.');
  return c as any;
};
app.get('/conversations/:id', auth, wrap((req, res) => {
  const c = ownConv(req.params.id, req.userId);
  res.json({ conversation: c, messages: db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id').all(c.id) });
}));
app.patch('/conversations/:id', auth, wrap((req, res) => {
  const c = ownConv(req.params.id, req.userId);
  db.prepare('UPDATE conversations SET title = ? WHERE id = ?').run(String(req.body?.title || c.title).slice(0, 60), c.id);
  res.json({ conversation: db.prepare('SELECT * FROM conversations WHERE id = ?').get(c.id) });
}));
app.delete('/conversations/:id', auth, wrap((req, res) => {
  const c = ownConv(req.params.id, req.userId);
  db.prepare('DELETE FROM conversations WHERE id = ?').run(c.id);
  res.json({ ok: true });
}));
app.delete('/conversations', auth, wrap((req, res) => {
  db.prepare('DELETE FROM conversations WHERE user_id = ?').run(req.userId);
  res.json({ ok: true });
}));
app.post('/conversations/:id/messages', auth, wrap(async (req, res) => {
  const c = ownConv(req.params.id, req.userId);
  const content = String(req.body?.content || '').trim();
  if (!content) throw bad('Type a message first.');
  if (content.length > 2000) throw bad('That message is too long.');
  const history = db.prepare('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id').all(c.id) as any[];
  const um = db.prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)').run(c.id, 'user', content);
  const r = await answer(req.userId, history, content);
  const am = db.prepare('INSERT INTO messages (conversation_id, role, content, mood) VALUES (?, ?, ?, ?)').run(c.id, 'assistant', r.content, r.mood);
  if (c.title === 'New chat' && !history.length) db.prepare('UPDATE conversations SET title = ? WHERE id = ?').run(content.slice(0, 48), c.id);
  db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(c.id);
  res.json({
    userMessage: db.prepare('SELECT * FROM messages WHERE id = ?').get(um.lastInsertRowid),
    message: db.prepare('SELECT * FROM messages WHERE id = ?').get(am.lastInsertRowid),
    engine: r.engine,
  });
}));
app.get('/chat/suggestions', auth, (_req, res) => res.json({ suggestions: [
  'How much money do I have left this month?', 'Where am I spending most?', 'How am I doing on my goals?',
  'Am I within my budget?', 'How can I save more?', 'Can I afford a ₹15,000 phone?', 'Compare with last month', 'How big should my emergency fund be?',
] }));

// ---------- Voice ----------
app.post('/voice/transcribe', auth, upload.single('audio'), wrap(async (req, res) => {
  const file = (req as any).file as Express.Multer.File | undefined;
  if (!file) throw bad('No audio received.');
  if (!process.env.GEMINI_API_KEY) throw new HttpError(503, 'Voice transcription needs GEMINI_API_KEY on the server. Type your answer instead.');
  const text = await transcribe(file.buffer.toString('base64'), file.mimetype || 'audio/m4a');
  if (!text) throw new HttpError(502, "I couldn't catch that. Try again or type it.");
  res.json({ text });
}));

// ---------- Statements ----------
app.post('/statements/upload', auth, upload.single('file'), wrap(async (req, res) => {
  const file = (req as any).file as Express.Multer.File | undefined;
  if (!file) throw bad('Choose a PDF or CSV statement to upload.');
  if (!/pdf|csv|text|octet-stream/.test(file.mimetype) && !/\.(pdf|csv|txt)$/i.test(file.originalname)) throw bad('Only PDF or CSV statements are supported.');
  let parsed;
  try { parsed = await parseUpload(file.buffer, file.mimetype, file.originalname); }
  catch (e) { throw new HttpError(422, 'This file could not be read. If it is password-protected, unlock it first, or export a CSV from net banking.'); }
  if (parsed.textChars < 20) throw new HttpError(422, 'This PDF looks like a scanned image, so there is no text to read. Download the e-statement (text PDF) or CSV from your bank instead.');
  if (!parsed.transactions.length) throw new HttpError(422, "I couldn't find any transactions in this file. Check it's a bank statement with dates and amounts.");
  const income = parsed.transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = parsed.transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  res.json({ fileName: file.originalname, pages: parsed.pages, transactions: parsed.transactions, totals: { income, expense, count: parsed.transactions.length } });
}));
app.post('/statements/confirm', auth, wrap((req, res) => {
  const list = Array.isArray(req.body?.transactions) ? req.body.transactions : null;
  if (!list || !list.length) throw bad('No transactions to save.');
  const ins = db.prepare('INSERT INTO transactions (user_id, type, amount, category, description, date, source) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const dup = db.prepare('SELECT id FROM transactions WHERE user_id = ? AND date = ? AND amount = ? AND description = ?');
  let inserted = 0, skipped = 0;
  db.transaction(() => {
    for (const raw of list) {
      const t = validateTx(raw);
      const desc = t.description || '';
      if (dup.get(req.userId, t.date, t.amount, desc)) { skipped++; continue; }
      ins.run(req.userId, t.type, t.amount, t.category || categorize(desc, t.type), desc, t.date, 'statement');
      inserted++;
    }
  })();
  res.json({ inserted, skipped, alerts: budgetAlerts(req.userId) });
}));

// ---------- Notification prefs ----------
app.get('/notifications/prefs', auth, wrap((req, res) => {
  const row = db.prepare('SELECT data FROM notification_prefs WHERE user_id = ?').get(req.userId) as any;
  res.json({ prefs: { ...DEFAULT_NOTIF, ...(row ? JSON.parse(row.data) : {}) } });
}));
app.put('/notifications/prefs', auth, wrap((req, res) => {
  const row = db.prepare('SELECT data FROM notification_prefs WHERE user_id = ?').get(req.userId) as any;
  const prefs = { ...DEFAULT_NOTIF, ...(row ? JSON.parse(row.data) : {}), ...(req.body || {}) };
  if (prefs.reminderTime && !/^\d{2}:\d{2}$/.test(prefs.reminderTime)) throw bad('Reminder time must be HH:MM.');
  db.prepare('INSERT INTO notification_prefs (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data').run(req.userId, JSON.stringify(prefs));
  res.json({ prefs });
}));
app.get('/notifications/check', auth, wrap((req, res) => res.json({ alerts: budgetAlerts(req.userId) })));

// ---------- Errors ----------
app.use((_req, _res, next) => next(new HttpError(404, 'Not found')));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err instanceof HttpError ? err.status : err?.code === 'LIMIT_FILE_SIZE' ? 413 : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 413 ? 'File is larger than 10 MB.' : status === 500 ? 'Something went wrong on our side.' : err.message });
});

const port = Number(process.env.PORT) || 4000;
if (require.main === module) app.listen(port, () => console.log(`Nemo API on :${port} (AI: ${process.env.GEMINI_API_KEY ? 'Gemini' : 'rule engine'})`));
export default app;
