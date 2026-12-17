import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from './db';
import { categorize, monthKey } from './finance';

const EMAIL = 'demo@nemo.app';
const old = db.prepare('SELECT id FROM users WHERE email = ?').get(EMAIL) as any;
if (old) db.prepare('DELETE FROM users WHERE id = ?').run(old.id);
const uid = Number(db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)').run(EMAIL, bcrypt.hashSync('demo1234', 10), 'Aarav').lastInsertRowid);
const profile = {
  name: 'Aarav', age: 24, city: 'Bengaluru', occupation: 'Software engineer',
  incomeMonthly: 85000, incomeSources: ['Salary'],
  expenses: { Rent: 18000, Food: 9000, Groceries: 5000, Transport: 3500, Bills: 3000, Subscriptions: 1200, Shopping: 6000 },
  savings: 120000, debt: 0, emi: 0, investments: 5000,
  goalsText: 'Emergency fund, Goa trip, new laptop', challenges: ['Food delivery', 'Impulse shopping'],
};
const done = { personal: true, income: true, expenses: true, savings: true, goals: true, challenges: true, completed: true };
db.prepare('INSERT INTO profiles (user_id, data, onboarding) VALUES (?, ?, ?)').run(uid, JSON.stringify(profile), JSON.stringify(done));

const ins = db.prepare('INSERT INTO transactions (user_id, type, amount, category, description, date, source) VALUES (?, ?, ?, ?, ?, ?, ?)');
const now = new Date();
function add(monthsAgo: number, day: number, type: 'income' | 'expense', amount: number, description: string) {
  const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, day);
  if (monthsAgo === 0 && day > now.getDate()) return;
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  ins.run(uid, type, amount, categorize(description, type), description, date, 'seed');
}
for (let m = 2; m >= 0; m--) {
  const k = 1 + (m === 1 ? 0.12 : m === 2 ? -0.05 : 0);
  add(m, 1, 'income', 85000, 'Salary credit - Acme Tech');
  add(m, 2, 'expense', 18000, 'Rent to landlord via NoBroker');
  add(m, 3, 'expense', 649, 'Netflix subscription');
  add(m, 3, 'expense', 119, 'Spotify Premium');
  add(m, 5, 'expense', Math.round(1450 * k), 'BESCOM electricity bill');
  add(m, 6, 'expense', 799, 'Airtel broadband');
  add(m, 4, 'expense', 5000, 'Groww SIP - mutual fund');
  const food = [[4, 420], [7, 380], [9, 612], [11, 289], [13, 540], [15, 455], [16, 330], [19, 720], [22, 410], [25, 380], [28, 520]];
  for (const [d, a] of food) add(m, d, 'expense', Math.round(a * k), d % 2 ? 'Swiggy order' : 'Zomato order');
  for (const [d, a] of [[8, 1840], [18, 1260], [26, 2100]]) add(m, d, 'expense', Math.round(a * k), d === 18 ? 'Zepto groceries' : 'BigBasket groceries');
  for (const [d, a] of [[5, 230], [10, 410], [12, 185], [17, 320], [21, 290], [27, 260]]) add(m, d, 'expense', Math.round(a * k), d % 3 ? 'Uber trip' : 'Ola ride');
  add(m, 14, 'expense', Math.round(2499 * k), 'Myntra order');
  add(m, 20, 'expense', Math.round(1899 * k), 'Amazon purchase');
  add(m, 24, 'expense', 900, 'PVR movie tickets');
  add(m, 12, 'expense', 1200, 'Cult.fit membership');
  if (m === 1) add(m, 15, 'income', 12000, 'Freelance invoice payment');
}
const b = db.prepare('INSERT INTO budgets (user_id, category, amount) VALUES (?, ?, ?)');
b.run(uid, 'overall', 50000); b.run(uid, 'Food', 5000); b.run(uid, 'Shopping', 5000); b.run(uid, 'Transport', 2500);
const g = db.prepare('INSERT INTO goals (user_id, name, target, saved, deadline, emoji) VALUES (?, ?, ?, ?, ?, ?)');
const iso = (mo: number) => { const d = new Date(now.getFullYear(), now.getMonth() + mo, 1); return d.toISOString().slice(0, 10); };
g.run(uid, 'Emergency fund', 300000, 120000, iso(12), '🛟');
g.run(uid, 'Goa trip', 40000, 26500, iso(3), '🏖️');
g.run(uid, 'New laptop', 90000, 18000, iso(8), '💻');
db.prepare('INSERT INTO notification_prefs (user_id, data) VALUES (?, ?)').run(uid, JSON.stringify({ budgetAlerts: true, dailyReminder: true, reminderTime: '20:00', savingsReminder: true, monthlySummary: true }));
console.log(`Seeded demo user ${EMAIL} / demo1234 (id ${uid}) for ${monthKey()}`);
