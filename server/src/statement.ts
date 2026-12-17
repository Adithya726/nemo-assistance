import { categorize } from './finance';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');

/** Extract text from a PDF, rebuilding visual lines from item y-positions so table rows stay on one line. */
async function pdfText(buffer: Buffer): Promise<{ text: string; pages: number }> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), disableWorker: true, isEvalSupported: false, verbosity: 0 }).promise;
  const out: string[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 40); p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const it of content.items as any[]) {
      if (!it.str) continue;
      const y = Math.round(it.transform[5] / 2) * 2;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y)!.push({ x: it.transform[4], s: it.str });
    }
    [...rows.entries()].sort((a, b) => b[0] - a[0]).forEach(([, items]) => out.push(items.sort((a, b) => a.x - b.x).map(i => i.s).join(' ')));
  }
  return { text: out.join('\n'), pages: doc.numPages };
}

export type ParsedTx = { tempId: string; date: string; description: string; amount: number; type: 'income' | 'expense'; category: string; balance?: number };

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

// dd/mm/yyyy, dd-mm-yy, dd.mm.yyyy, dd MMM yyyy, dd-MMM-yy, yyyy-mm-dd
const DATE_RE = /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}[\s\-]?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s\-,]*\d{2,4})\b/i;
const AMOUNT_RE = /(?<![\d\/\-])(?:₹|rs\.?|inr)?\s?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{2})(?:\s?(cr|dr))?(?![\d\/])/gi;

export function normaliseDate(raw: string): string | null {
  raw = raw.trim();
  let m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = raw.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = Number(m[1]), mo = Number(m[2]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  m = raw.match(/^(\d{1,2})[\s\-]?([a-z]+)[\s\-,]*(\d{2,4})$/i);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase().slice(0, m[2].toLowerCase().startsWith('sept') ? 4 : 3)];
    if (!mo) return null;
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${y}-${String(mo).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
  }
  return null;
}

const CREDIT_HINT = /\b(salary|credited|credit|refund|reversal|cashback|interest|received|deposit|neft cr|imps cr|by transfer|int\.?pd)\b/i;
const DEBIT_HINT = /\b(debited|debit|purchase|pos|atm|withdrawal|paid|bill|emi|to transfer|upi\/dr|dr\/)\b/i;

export function parseStatementText(text: string): ParsedTx[] {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // Merge wrapped description lines: a line without a date gets appended to the previous dated line.
  const rows: string[] = [];
  for (const line of lines) {
    if (DATE_RE.test(line.slice(0, 14))) rows.push(line);
    else if (rows.length && !/opening balance|closing balance|page \d|statement of account|^date\b/i.test(line) && rows[rows.length - 1].length < 220) rows[rows.length - 1] += ' ' + line;
  }
  const out: ParsedTx[] = [];
  let prevBalance: number | null = null;
  const opening = text.match(/opening balance[^\d]*([\d,]+\.\d{2})/i);
  if (opening) prevBalance = Number(opening[1].replace(/,/g, ''));

  rows.forEach((row, i) => {
    const dm = row.match(DATE_RE);
    if (!dm) return;
    const date = normaliseDate(dm[1]);
    if (!date) return;
    let rest = row.slice((dm.index || 0) + dm[0].length);
    // drop a second (value) date if present
    const dm2 = rest.match(DATE_RE);
    if (dm2 && (dm2.index || 0) < 4) rest = rest.slice((dm2.index || 0) + dm2[0].length);
    const amounts: { value: number; flag?: string; index: number }[] = [];
    let am: RegExpExecArray | null;
    AMOUNT_RE.lastIndex = 0;
    while ((am = AMOUNT_RE.exec(rest))) amounts.push({ value: Number(am[1].replace(/,/g, '')), flag: am[2]?.toLowerCase(), index: am.index });
    if (!amounts.length) return;
    const description = rest.slice(0, amounts[0].index).replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim() || 'Transaction';
    if (/opening balance|closing balance|b\/f|c\/f/i.test(description)) return;

    let amount = amounts[0].value;
    let type: 'income' | 'expense' | null = null;
    let balance: number | undefined;
    if (amounts.length >= 2) balance = amounts[amounts.length - 1].value;
    if (amounts[0].flag) type = amounts[0].flag === 'cr' ? 'income' : 'expense';
    else if (/\bcr\b/i.test(rest) && !/\bdr\b/i.test(rest)) type = 'income';
    else if (/\bdr\b/i.test(rest) && !/\bcr\b/i.test(rest)) type = 'expense';
    if (!type && balance !== undefined && prevBalance !== null) {
      if (Math.abs(prevBalance - amount - balance) < 0.02) type = 'expense';
      else if (Math.abs(prevBalance + amount - balance) < 0.02) type = 'income';
    }
    if (!type) type = CREDIT_HINT.test(description) && !DEBIT_HINT.test(description) ? 'income' : 'expense';
    if (balance !== undefined) prevBalance = balance;
    if (!(amount > 0)) return;
    out.push({ tempId: `p${i}`, date, description: description.slice(0, 120), amount, type, category: categorize(description, type), balance });
  });
  return out;
}

export function parseCsv(text: string): ParsedTx[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const split = (l: string) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').trim());
  const header = split(lines[0]).map(h => h.toLowerCase());
  const col = (re: RegExp) => header.findIndex(h => re.test(h));
  const di = col(/date/), de = col(/desc|narration|particular|details|remark/), wi = col(/withdraw|^debit|^dr\b|debit amount/), ci = col(/deposit|^credit|^cr\b|credit amount/), ai = col(/^amount/);
  if (di < 0) return parseStatementText(text.replace(/,/g, ' '));
  const out: ParsedTx[] = [];
  lines.slice(1).forEach((l, i) => {
    const c = split(l);
    const date = normaliseDate(c[di] || '');
    if (!date) return;
    const num = (v?: string) => Number((v || '').replace(/[₹,\s]/g, '')) || 0;
    let amount = 0; let type: 'income' | 'expense' = 'expense';
    if (wi >= 0 && num(c[wi]) > 0) { amount = num(c[wi]); type = 'expense'; }
    else if (ci >= 0 && num(c[ci]) > 0) { amount = num(c[ci]); type = 'income'; }
    else if (ai >= 0) { const v = num(c[ai]); amount = Math.abs(v); type = v < 0 ? 'expense' : 'income'; }
    if (!amount) return;
    const description = (de >= 0 ? c[de] : '') || 'Transaction';
    out.push({ tempId: `c${i}`, date, description: description.slice(0, 120), amount, type, category: categorize(description, type) });
  });
  return out;
}

export async function parseUpload(buffer: Buffer, mimetype: string, filename: string): Promise<{ transactions: ParsedTx[]; pages?: number; textChars: number }> {
  if (/csv|text\/plain/.test(mimetype) || /\.csv$|\.txt$/i.test(filename)) {
    const text = buffer.toString('utf8');
    return { transactions: parseCsv(text), textChars: text.length };
  }
  const data = await pdfText(buffer);
  return { transactions: parseStatementText(data.text), pages: data.pages, textChars: data.text.replace(/\s/g, '').length };
}
