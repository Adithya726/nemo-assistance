// Generates samples/sample-statement.pdf (a text PDF in a common Indian bank layout) and samples/sample-statement.csv
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
const rows: [string, string, string, string, string][] = [
  ['01/11/2026', 'NEFT CR-ACME TECH PVT LTD-SALARY NOV', '', '85,000.00', '1,05,000.00'],
  ['02/11/2026', 'UPI/DR/NOBROKER RENT/HDFC', '18,000.00', '', '87,000.00'],
  ['03/11/2026', 'UPI/DR/NETFLIX COM/ICICI', '649.00', '', '86,351.00'],
  ['04/11/2026', 'UPI/DR/SWIGGY/YESB', '412.50', '', '85,938.50'],
  ['05/11/2026', 'BILLPAY BESCOM ELECTRICITY', '1,380.00', '', '84,558.50'],
  ['07/11/2026', 'UPI/DR/UBER INDIA/AXIS', '236.00', '', '84,322.50'],
  ['09/11/2026', 'POS AMAZON PAY INDIA', '2,199.00', '', '82,123.50'],
  ['12/11/2026', 'UPI/DR/ZOMATO LTD', '389.00', '', '81,734.50'],
  ['15/11/2026', 'IMPS CR-RAHUL S-SPLIT DINNER', '', '1,200.00', '82,934.50'],
  ['18/11/2026', 'UPI/DR/BIGBASKET', '1,845.00', '', '81,089.50'],
  ['20/11/2026', 'ACH DR GROWW SIP', '5,000.00', '', '76,089.50'],
  ['22/11/2026', 'UPI/DR/OLA CABS', '310.00', '', '75,779.50'],
  ['25/11/2026', 'UPI/DR/SPOTIFY INDIA', '119.00', '', '75,660.50'],
  ['28/11/2026', 'INT.PD 01-09-2026 TO 30-11-2026', '', '412.00', '76,072.50'],
];
const lines = ['STATEMENT OF ACCOUNT - SAVINGS', 'Account: XXXXXXXX4821   Period: 01/11/2026 - 30/11/2026', 'Opening Balance 20,000.00', 'Date        Narration                                   Withdrawal   Deposit    Balance',
  ...rows.map(r => `${r[0]}  ${r[1]}  ${r[2]}  ${r[3]}  ${r[4]}`), 'Closing Balance 76,072.50'];
const dir = path.join(__dirname, '..', 'samples');
fs.mkdirSync(dir, { recursive: true });
const doc = new PDFDocument({ size: 'A4', margin: 40 });
doc.pipe(fs.createWriteStream(path.join(dir, 'sample-statement.pdf')));
doc.font('Courier').fontSize(8);
for (const l of lines) doc.text(l);
doc.end();
fs.writeFileSync(path.join(dir, 'sample-statement.csv'), 'Date,Description,Withdrawal,Deposit,Balance\n' + rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n'));
console.log('wrote samples');
