'use strict';

// ── GLOBALS ──
let db = null;
const PP = 8; // rows per page
let custPage = 1, accPage = 1, txnPage = 1, loanPage = 1;
let custSearch = '', accSearch = '', loanSearchVal = '';
let currentModal = null;

// ═══════════════════════════════════════════════════════════
// DATABASE INIT
// ═══════════════════════════════════════════════════════════

async function initDB() {
  const SQL = await initSqlJs({
    locateFile: f => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${f}`
  });
  const saved = localStorage.getItem('banking_db');
  if (saved) {
    const arr = Uint8Array.from(atob(saved), c => c.charCodeAt(0));
    db = new SQL.Database(arr);
  } else {
    db = new SQL.Database();
    createSchema();
    seedAdmin();
    saveDB();
  }
  document.getElementById('loading').style.display = 'none';
  document.getElementById('login-page').style.display = 'flex';
}

function createSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS system_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at TEXT DEFAULT (date('now'))
    );
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      aadhar TEXT NOT NULL,
      address TEXT NOT NULL,
      dob TEXT,
      gender TEXT,
      created_at TEXT DEFAULT (date('now'))
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_no TEXT UNIQUE NOT NULL,
      customer_id INTEGER NOT NULL,
      account_type TEXT NOT NULL,
      balance REAL DEFAULT 0,
      status TEXT DEFAULT 'Active',
      opened_date TEXT NOT NULL,
      created_at TEXT DEFAULT (date('now')),
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_no TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      txn_date TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      interest_rate REAL NOT NULL,
      duration_months INTEGER,
      purpose TEXT,
      remarks TEXT,
      status TEXT DEFAULT 'Pending',
      applied_date TEXT DEFAULT (date('now')),
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    );
  `);
}

function seedAdmin() {
  db.run(`INSERT INTO system_users(username,password,role) VALUES('admin','admin123','admin')`);
}

function saveDB() {
  const data = db.export();
  const b64 = btoa(String.fromCharCode(...data));
  localStorage.setItem('banking_db', b64);
}

// ═══════════════════════════════════════════════════════════
// SQL HELPERS
// ═══════════════════════════════════════════════════════════

function q(sql, params = []) {
  try {
    const res = db.exec(sql, params);
    if (!res.length) return [];
    return res[0].values.map(row => {
      const obj = {};
      res[0].columns.forEach((col, i) => obj[col] = row[i]);
      return obj;
    });
  } catch (e) { console.error(e); return []; }
}

function run(sql, params = []) {
  db.run(sql, params);
  saveDB();
}

function scalar(sql, params = []) {
  const res = q(sql, params);
  if (!res.length) return null;
  return Object.values(res[0])[0];
}

// ═══════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════

let loggedUser = null;

function doLogin() {
  const user = v('l-user'), pass = v('l-pass');
  const row = q(`SELECT * FROM system_users WHERE username=? AND password=?`, [user, pass]);
  const err = document.getElementById('login-err');
  if (row.length) {
    loggedUser = row[0];
    err.style.display = 'none';
    document.getElementById('login-page').style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    document.getElementById('admin-name-top').textContent = loggedUser.username;
    document.getElementById('admin-avatar').textContent = loggedUser.username[0].toUpperCase();
    nav('dashboard');
  } else {
    err.style.display = 'block';
  }
}

function doLogout() {
  loggedUser = null;
  document.getElementById('app').style.display = 'none';
  document.getElementById('login-page').style.display = 'flex';
}

// ═══════════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════════

function nav(pg) {
  document.querySelectorAll('.nav-item[data-pg]').forEach(n =>
    n.classList.toggle('active', n.dataset.pg === pg)
  );
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(`pg-${pg}`)?.classList.add('active');

  if (pg === 'dashboard')    renderDash();
  if (pg === 'customers')    renderCust();
  if (pg === 'accounts')     renderAcc();
  if (pg === 'transactions') renderTxn();
  if (pg === 'loans')        renderLoan();
  if (pg === 'reports')      renderReports();
  if (pg === 'sql')          setupSQL();
  if (pg === 'settings')     renderSettings();
}

document.querySelectorAll('[data-pg]').forEach(n =>
  n.addEventListener('click', () => nav(n.dataset.pg))
);

// ═══════════════════════════════════════════════════════════
// MODALS
// ═══════════════════════════════════════════════════════════

function openModal(type) {
  currentModal = type;
  document.getElementById('overlay').classList.add('open');
  ['cust', 'acc', 'txn', 'loan'].forEach(t =>
    document.getElementById(`m-${t}`).style.display = t === type ? 'block' : 'none'
  );
  const today = new Date().toISOString().split('T')[0];

  if (type === 'acc') {
    v_set('a-date', today);
    fillSelect('a-cust', q('SELECT id,name FROM customers ORDER BY name'), 'id', 'name');
  }
  if (type === 'txn') {
    v_set('t-date', today);
    fillSelect('t-acc',
      q('SELECT account_no, account_no||" ("||account_type||")" as label FROM accounts WHERE status="Active" ORDER BY account_no'),
      'account_no', 'label'
    );
    fillSelect('t-to',
      q('SELECT account_no, account_no||" ("||account_type||")" as label FROM accounts WHERE status="Active" ORDER BY account_no'),
      'account_no', 'label'
    );
    document.getElementById('t-bal-wrap').style.display = 'none';
    document.getElementById('t-to-wrap').style.display = 'none';
    v_set('t-type', '');
  }
  if (type === 'loan') {
    v_set('ln-id', '');
    document.getElementById('m-loan-title').textContent = 'Apply for Loan';
    fillSelect('ln-cust', q('SELECT id,name FROM customers ORDER BY name'), 'id', 'name');
  }
  if (type === 'cust') {
    v_set('c-id', '');
    clearForm(['c-name', 'c-phone', 'c-email', 'c-aadhar', 'c-addr', 'c-dob']);
    v_set('c-gender', '');
    document.getElementById('m-cust-title').textContent = 'Add Customer';
  }
}

function closeModal() {
  document.getElementById('overlay').classList.remove('open');
  currentModal = null;
}

function overlayClick(e) {
  if (e.target.id === 'overlay') closeModal();
}

// ═══════════════════════════════════════════════════════════
// CUSTOMERS
// ═══════════════════════════════════════════════════════════

function renderCust() {
  const search = custSearch.toLowerCase();
  const all = q(
    `SELECT * FROM customers WHERE lower(name) LIKE ? OR phone LIKE ? OR email LIKE ? ORDER BY id DESC`,
    [`%${search}%`, `%${search}%`, `%${search}%`]
  );
  const total = all.length;
  const slice = all.slice((custPage - 1) * PP, custPage * PP);

  document.getElementById('cust-info').textContent = `${total} customer${total !== 1 ? 's' : ''}`;
  document.getElementById('cust-tb').innerHTML = slice.length
    ? slice.map(c => `<tr>
        <td class="mono">CUST${String(c.id).padStart(4, '0')}</td>
        <td><b>${esc(c.name)}</b></td>
        <td>${esc(c.phone)}</td>
        <td>${esc(c.email || '—')}</td>
        <td>${esc(c.address)}</td>
        <td>${c.dob || '—'}</td>
        <td style="white-space:nowrap">
          <button class="bi-btn" title="Edit"   onclick="editCust(${c.id})">✏️</button>
          <button class="bi-btn" title="Delete" onclick="delCust(${c.id},'${esc(c.name)}')">🗑️</button>
        </td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="7">No customers yet. Add your first customer →</td></tr>`;

  paginate('cust-pag', total, custPage, PP, p => { custPage = p; renderCust(); });
}

function saveCust() {
  const id = v('c-id'), name = v('c-name').trim(), phone = v('c-phone').trim(),
        aadhar = v('c-aadhar').trim(), addr = v('c-addr').trim();
  if (!name || !phone || !aadhar || !addr) { toast('⚠️ Fill all required fields', 'warn'); return; }
  if (id) {
    run(
      `UPDATE customers SET name=?,phone=?,email=?,aadhar=?,address=?,dob=?,gender=? WHERE id=?`,
      [name, v('c-phone'), v('c-email'), aadhar, addr, v('c-dob'), v('c-gender'), id]
    );
    toast('✅ Customer updated');
  } else {
    run(
      `INSERT INTO customers(name,phone,email,aadhar,address,dob,gender) VALUES(?,?,?,?,?,?,?)`,
      [name, v('c-phone'), v('c-email'), aadhar, addr, v('c-dob'), v('c-gender')]
    );
    toast('✅ Customer added');
  }
  closeModal(); renderCust(); updateStats();
}

function editCust(id) {
  const c = q('SELECT * FROM customers WHERE id=?', [id])[0];
  if (!c) return;
  openModal('cust');
  document.getElementById('m-cust-title').textContent = 'Edit Customer';
  v_set('c-id', c.id); v_set('c-name', c.name); v_set('c-phone', c.phone);
  v_set('c-email', c.email || ''); v_set('c-aadhar', c.aadhar); v_set('c-addr', c.address);
  v_set('c-dob', c.dob || ''); v_set('c-gender', c.gender || '');
}

function delCust(id, name) {
  confirm2(`Delete "${name}"?`, 'This will permanently remove the customer. Linked accounts and loans will remain.', () => {
    run('DELETE FROM customers WHERE id=?', [id]);
    toast('🗑️ Customer deleted'); renderCust(); updateStats();
  });
}

// ═══════════════════════════════════════════════════════════
// ACCOUNTS
// ═══════════════════════════════════════════════════════════

function renderAcc() {
  const search = accSearch.toLowerCase();
  const all = q(
    `SELECT a.*, c.name as cust_name FROM accounts a JOIN customers c ON a.customer_id=c.id
     WHERE lower(a.account_no) LIKE ? OR lower(c.name) LIKE ? OR lower(a.account_type) LIKE ?
     ORDER BY a.id DESC`,
    [`%${search}%`, `%${search}%`, `%${search}%`]
  );
  const total = all.length;
  const slice = all.slice((accPage - 1) * PP, accPage * PP);

  document.getElementById('acc-info').textContent = `${total} account${total !== 1 ? 's' : ''}`;
  document.getElementById('acc-tb').innerHTML = slice.length
    ? slice.map(a => `<tr>
        <td class="mono">${esc(a.account_no)}</td>
        <td><b>${esc(a.cust_name)}</b></td>
        <td>${esc(a.account_type)}</td>
        <td style="font-weight:700">${fmt(a.balance)}</td>
        <td><span class="badge ${a.status === 'Active' ? 'bg' : a.status === 'Frozen' ? 'bb' : 'br'}">${esc(a.status)}</span></td>
        <td>${a.opened_date || '—'}</td>
        <td><button class="bi-btn" title="Delete" onclick="delAcc('${a.account_no}')">🗑️</button></td>
      </tr>`).join('')
    : `<tr class="empty-row"><td colspan="7">No accounts yet.</td></tr>`;

  paginate('acc-pag', total, accPage, PP, p => { accPage = p; renderAcc(); });
}

function saveAcc() {
  const custId = v('a-cust'), type = v('a-type'), dep = parseFloat(v('a-dep') || 0),
        date = v('a-date'), status = v('a-status');
  if (!custId || !type || !date) { toast('⚠️ Fill required fields', 'warn'); return; }
  if (dep < 0) { toast('⚠️ Deposit must be ≥ 0', 'warn'); return; }
  const accNo = genAccNo();
  run(
    `INSERT INTO accounts(account_no,customer_id,account_type,balance,status,opened_date) VALUES(?,?,?,?,?,?)`,
    [accNo, custId, type, dep, status, date]
  );
  if (dep > 0) {
    run(
      `INSERT INTO transactions(account_no,type,amount,balance_after,txn_date,description) VALUES(?,?,?,?,?,?)`,
      [accNo, 'Deposit', dep, dep, date, 'Initial Deposit']
    );
  }
  toast(`✅ Account ${accNo} created`); closeModal(); renderAcc(); updateStats();
}

function delAcc(no) {
  confirm2(`Delete account ${no}?`, 'Transaction history will remain.', () => {
    run('DELETE FROM accounts WHERE account_no=?', [no]);
    toast('🗑️ Account deleted'); renderAcc(); updateStats();
  });
}

function genAccNo() {
  const last = scalar('SELECT account_no FROM accounts ORDER BY id DESC LIMIT 1');
  if (!last) return '10001';
  return String(parseInt(last) + 1);
}

// ═══════════════════════════════════════════════════════════
// TRANSACTIONS
// ═══════════════════════════════════════════════════════════

function renderTxn() {
  const acc = v('txn-f-acc'), type = v('txn-f-type'),
        from = v('txn-f-from'), to = v('txn-f-to');
  let sql = `SELECT t.*,a.account_type FROM transactions t LEFT JOIN accounts a ON t.account_no=a.account_no WHERE 1=1`;
  const params = [];
  if (acc)  { sql += ` AND t.account_no=?`; params.push(acc); }
  if (type) { sql += ` AND t.type=?`;       params.push(type); }
  if (from) { sql += ` AND t.txn_date>=?`;  params.push(from); }
  if (to)   { sql += ` AND t.txn_date<=?`;  params.push(to); }
  sql += ` ORDER BY t.id DESC`;
  const all = q(sql, params);

  // repopulate account filter dropdown
  const accOpts = q('SELECT DISTINCT account_no FROM transactions ORDER BY account_no');
  const sel = document.getElementById('txn-f-acc');
  const cur = sel.value;
  sel.innerHTML = `<option value="">All Accounts</option>` +
    accOpts.map(r => `<option ${r.account_no === cur ? 'selected' : ''} value="${r.account_no}">${r.account_no}</option>`).join('');

  const total = all.length;
  const slice = all.slice((txnPage - 1) * PP, txnPage * PP);
  document.getElementById('txn-info').textContent = `${total} transaction${total !== 1 ? 's' : ''}`;
  document.getElementById('txn-tb').innerHTML = slice.length
    ? slice.map(t => `<tr>
        <td class="mono">TXN${String(t.id).padStart(5, '0')}</td>
        <td class="mono">${esc(t.account_no)}</td>
        <td><span class="badge ${t.type === 'Deposit' ? 'bg' : t.type === 'Withdraw' ? 'br' : 'bb'}">${esc(t.type)}</span></td>
        <td class="${t.type === 'Deposit' ? 'credit' : 'debit'}">${fmt(t.amount)}</td>
        <td>${fmt(t.balance_after)}</td>
        <td>${t.txn_date || '—'}</td>
        <td style="color:var(--muted);max-width:180px;overflow:hidden;text-overflow:ellipsis">${esc(t.description || '—')}</td>
      </tr>`).join('')
    : `<tr class="empty-row"><td colspan="7">No transactions yet.</td></tr>`;

  paginate('txn-pag', total, txnPage, PP, p => { txnPage = p; renderTxn(); });
}

function loadAccBal() {
  const no = v('t-acc');
  if (!no) { document.getElementById('t-bal-wrap').style.display = 'none'; return; }
  const row = q('SELECT balance FROM accounts WHERE account_no=?', [no]);
  if (row.length) {
    document.getElementById('t-bal').textContent = '₹' + fmt(row[0].balance);
    document.getElementById('t-bal-wrap').style.display = 'block';
  }
}

function toggleTransfer() {
  document.getElementById('t-to-wrap').style.display = v('t-type') === 'Transfer' ? 'block' : 'none';
}

function saveTxn() {
  const accNo = v('t-acc'), type = v('t-type'), amount = parseFloat(v('t-amount')),
        date = v('t-date'), desc = v('t-desc');
  if (!accNo || !type || !amount || !date) { toast('⚠️ Fill required fields', 'warn'); return; }
  if (amount <= 0) { toast('⚠️ Amount must be > 0', 'warn'); return; }
  const acc = q('SELECT * FROM accounts WHERE account_no=?', [accNo])[0];
  if (!acc) { toast('Account not found', 'err'); return; }
  if ((type === 'Withdraw' || type === 'Transfer') && acc.balance < amount) {
    toast('❌ Insufficient balance!', 'err'); return;
  }
  let newBal = acc.balance;
  if (type === 'Deposit') newBal += amount;
  else newBal -= amount;
  run('UPDATE accounts SET balance=? WHERE account_no=?', [newBal, accNo]);
  run(
    `INSERT INTO transactions(account_no,type,amount,balance_after,txn_date,description) VALUES(?,?,?,?,?,?)`,
    [accNo, type, amount, newBal, date, desc]
  );
  if (type === 'Transfer') {
    const toNo = v('t-to');
    if (!toNo || toNo === accNo) { toast('⚠️ Select a different target account', 'warn'); return; }
    const toAcc = q('SELECT * FROM accounts WHERE account_no=?', [toNo])[0];
    if (toAcc) {
      const toBal = toAcc.balance + amount;
      run('UPDATE accounts SET balance=? WHERE account_no=?', [toBal, toNo]);
      run(
        `INSERT INTO transactions(account_no,type,amount,balance_after,txn_date,description) VALUES(?,?,?,?,?,?)`,
        [toNo, 'Deposit', amount, toBal, date, `Transfer from ${accNo}`]
      );
    }
  }
  toast(`✅ ${type} of ₹${fmt(amount)} successful`); closeModal(); renderTxn(); updateStats();
}

function exportTxnCSV() {
  const all = q('SELECT * FROM transactions ORDER BY id DESC');
  if (!all.length) { toast('No transactions to export', 'warn'); return; }
  const hdr = ['ID', 'Account No', 'Type', 'Amount', 'Balance After', 'Date', 'Description'];
  const rows = all.map(t => [
    `TXN${String(t.id).padStart(5, '0')}`,
    t.account_no, t.type, t.amount, t.balance_after, t.txn_date,
    `"${(t.description || '').replace(/"/g, '')}"`
  ].join(','));
  dl([hdr.join(','), ...rows].join('\n'), 'transactions.csv', 'text/csv');
  toast('📥 Exported transactions.csv');
}

// ═══════════════════════════════════════════════════════════
// LOANS
// ═══════════════════════════════════════════════════════════

function renderLoan() {
  const status = v('loan-f-status');
  const search = document.getElementById('loan-search').value.toLowerCase();
  let sql = `SELECT l.*,c.name as cust_name FROM loans l JOIN customers c ON l.customer_id=c.id WHERE 1=1`;
  const params = [];
  if (status) { sql += ` AND l.status=?`; params.push(status); }
  if (search) {
    sql += ` AND (lower(c.name) LIKE ? OR lower(l.purpose) LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += ` ORDER BY l.id DESC`;
  const all = q(sql, params);
  const total = all.length;
  const slice = all.slice((loanPage - 1) * PP, loanPage * PP);
  document.getElementById('loan-info').textContent = `${total} loan${total !== 1 ? 's' : ''}`;
  document.getElementById('loan-tb').innerHTML = slice.length
    ? slice.map(l => `<tr>
        <td class="mono">LN${String(l.id).padStart(4, '0')}</td>
        <td><b>${esc(l.cust_name)}</b></td>
        <td style="font-weight:700">${fmt(l.amount)}</td>
        <td>${l.interest_rate}%</td>
        <td>${l.duration_months ? l.duration_months + ' mo' : '—'}</td>
        <td>${esc(l.purpose || '—')}</td>
        <td><span class="badge ${l.status === 'Approved' ? 'bg' : l.status === 'Rejected' ? 'br' : l.status === 'Closed' ? 'bn' : 'ba'}">${esc(l.status)}</span></td>
        <td style="white-space:nowrap">
          ${l.status === 'Pending' ? `
            <button class="btn bsuc bsm" onclick="loanStatus(${l.id},'Approved')">✓</button>
            <button class="btn bdng bsm" onclick="loanStatus(${l.id},'Rejected')">✗</button>` : ''}
          ${l.status === 'Approved' ? `<button class="btn bs bsm" onclick="loanStatus(${l.id},'Closed')">Close</button>` : ''}
          <button class="bi-btn" onclick="editLoan(${l.id})">✏️</button>
          <button class="bi-btn" onclick="delLoan(${l.id})">🗑️</button>
        </td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="8">No loans yet.</td></tr>`;

  paginate('loan-pag', total, loanPage, PP, p => { loanPage = p; renderLoan(); });
}

function saveLoan() {
  const id = v('ln-id'), custId = v('ln-cust'),
        amt = parseFloat(v('ln-amt')), rate = parseFloat(v('ln-rate'));
  if (!custId || !amt || !rate) { toast('⚠️ Fill required fields', 'warn'); return; }
  if (id) {
    run(
      'UPDATE loans SET customer_id=?,amount=?,interest_rate=?,duration_months=?,purpose=?,remarks=? WHERE id=?',
      [custId, amt, rate, v('ln-dur') || null, v('ln-purpose'), v('ln-remarks'), id]
    );
    toast('✅ Loan updated');
  } else {
    run(
      'INSERT INTO loans(customer_id,amount,interest_rate,duration_months,purpose,remarks) VALUES(?,?,?,?,?,?)',
      [custId, amt, rate, v('ln-dur') || null, v('ln-purpose'), v('ln-remarks')]
    );
    toast('✅ Loan application submitted');
  }
  closeModal(); renderLoan(); updateStats();
}

function editLoan(id) {
  const l = q('SELECT * FROM loans WHERE id=?', [id])[0];
  if (!l) return;
  openModal('loan');
  document.getElementById('m-loan-title').textContent = 'Edit Loan';
  v_set('ln-id', l.id); v_set('ln-cust', l.customer_id); v_set('ln-amt', l.amount);
  v_set('ln-rate', l.interest_rate); v_set('ln-dur', l.duration_months || '');
  v_set('ln-purpose', l.purpose || ''); v_set('ln-remarks', l.remarks || '');
}

function loanStatus(id, status) {
  run('UPDATE loans SET status=? WHERE id=?', [status, id]);
  toast(`Loan ${status}`); renderLoan();
}

function delLoan(id) {
  confirm2('Delete this loan?', 'This action cannot be undone.', () => {
    run('DELETE FROM loans WHERE id=?', [id]);
    toast('🗑️ Loan deleted'); renderLoan(); updateStats();
  });
}

// ═══════════════════════════════════════════════════════════
// DASHBOARD
// ═══════════════════════════════════════════════════════════

function renderDash() {
  updateStats();
  const txns = q('SELECT * FROM transactions ORDER BY id DESC LIMIT 6');
  document.getElementById('d-txn').innerHTML = txns.length
    ? txns.map(t => `<tr>
        <td class="mono" style="font-size:11px">TXN${String(t.id).padStart(5, '0')}</td>
        <td>${t.account_no}</td>
        <td><span class="badge ${t.type === 'Deposit' ? 'bg' : t.type === 'Withdraw' ? 'br' : 'bb'}" style="font-size:10px">${t.type}</span></td>
        <td class="${t.type === 'Deposit' ? 'credit' : 'debit'}" style="font-size:12px">${fmt(t.amount)}</td>
        <td style="color:var(--muted);font-size:12px">${t.txn_date}</td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="5">No transactions yet.</td></tr>`;
  drawDonut();
}

function updateStats() {
  document.getElementById('s-cust').textContent = scalar('SELECT COUNT(*) FROM customers') || 0;
  document.getElementById('s-acc').textContent  = scalar('SELECT COUNT(*) FROM accounts')  || 0;
  document.getElementById('s-txn').textContent  = scalar('SELECT COUNT(*) FROM transactions') || 0;
  document.getElementById('s-loan').textContent = scalar('SELECT COUNT(*) FROM loans') || 0;
}

function drawDonut() {
  const canvas = document.getElementById('donut');
  const ctx = canvas.getContext('2d');
  const accs = q('SELECT balance FROM accounts');
  const buckets = [
    { l: '₹0–10K',    c: '#60a5fa', v: 0 },
    { l: '₹10K–50K',  c: '#34d399', v: 0 },
    { l: '₹50K–1L',   c: '#f59e0b', v: 0 },
    { l: 'Above 1L',  c: '#818cf8', v: 0 },
  ];
  accs.forEach(a => {
    if      (a.balance <= 10000)  buckets[0].v++;
    else if (a.balance <= 50000)  buckets[1].v++;
    else if (a.balance <= 100000) buckets[2].v++;
    else                          buckets[3].v++;
  });
  const sum = buckets.reduce((s, b) => s + b.v, 0) || 1;
  ctx.clearRect(0, 0, 150, 150);
  let start = -Math.PI / 2;
  buckets.forEach(b => {
    const angle = (b.v / sum) * 2 * Math.PI;
    ctx.beginPath(); ctx.moveTo(75, 75);
    ctx.arc(75, 75, 65, start, start + angle);
    ctx.closePath();
    ctx.fillStyle = b.c; ctx.fill();
    start += angle;
  });
  ctx.beginPath(); ctx.arc(75, 75, 35, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff'; ctx.fill();
  document.getElementById('donut-leg').innerHTML = buckets.map(b =>
    `<div class="dl-item">
      <div class="dl-dot" style="background:${b.c}"></div>
      <span class="dl-label">${b.l}</span>
      <span class="dl-val">${b.v}</span>
    </div>`).join('');
}

// ═══════════════════════════════════════════════════════════
// REPORTS
// ═══════════════════════════════════════════════════════════

function renderReports() {
  const txnSum = q(`SELECT type, COUNT(*) as cnt, SUM(amount) as total FROM transactions GROUP BY type`);
  document.getElementById('r-txn').innerHTML = txnSum.length
    ? txnSum.map(r => `<tr>
        <td><span class="badge ${r.type === 'Deposit' ? 'bg' : r.type === 'Withdraw' ? 'br' : 'bb'}">${r.type}</span></td>
        <td>${r.cnt}</td>
        <td style="font-weight:700">${fmt(r.total)}</td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="3">No data</td></tr>`;

  const loanSum = q(`SELECT status, COUNT(*) as cnt, SUM(amount) as total FROM loans GROUP BY status`);
  document.getElementById('r-loan').innerHTML = loanSum.length
    ? loanSum.map(r => `<tr>
        <td><span class="badge ${r.status === 'Approved' ? 'bg' : r.status === 'Rejected' ? 'br' : r.status === 'Closed' ? 'bn' : 'ba'}">${r.status}</span></td>
        <td>${r.cnt}</td><td>${fmt(r.total)}</td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="3">No data</td></tr>`;

  const accSum = q(`SELECT account_type, COUNT(*) as cnt, SUM(balance) as total FROM accounts GROUP BY account_type`);
  document.getElementById('r-acc').innerHTML = accSum.length
    ? accSum.map(r => `<tr><td>${r.account_type}</td><td>${r.cnt}</td><td>${fmt(r.total)}</td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="3">No data</td></tr>`;

  const topBal = q(`SELECT c.name, a.account_no, a.balance FROM accounts a JOIN customers c ON a.customer_id=c.id ORDER BY a.balance DESC LIMIT 5`);
  document.getElementById('r-top').innerHTML = topBal.length
    ? topBal.map(r => `<tr>
        <td><b>${esc(r.name)}</b></td>
        <td class="mono">${r.account_no}</td>
        <td style="font-weight:700;color:var(--green)">${fmt(r.balance)}</td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="3">No data</td></tr>`;
}

// ═══════════════════════════════════════════════════════════
// SQL CONSOLE
// ═══════════════════════════════════════════════════════════

function setupSQL() {
  const quick = [
    ['All Customers',   'SELECT * FROM customers'],
    ['All Accounts',    'SELECT a.*,c.name FROM accounts a JOIN customers c ON a.customer_id=c.id'],
    ['All Transactions','SELECT * FROM transactions ORDER BY id DESC'],
    ['All Loans',       'SELECT l.*,c.name FROM loans l JOIN customers c ON l.customer_id=c.id'],
    ['Balance > ₹10K',  "SELECT account_no,balance FROM accounts WHERE balance>10000 ORDER BY balance DESC"],
    ['Pending Loans',   "SELECT l.*,c.name FROM loans l JOIN customers c ON l.customer_id=c.id WHERE l.status='Pending'"],
    ['Total by Type',   'SELECT type,SUM(amount),COUNT(*) FROM transactions GROUP BY type'],
    ['Tables',          'SELECT name FROM sqlite_master WHERE type="table"'],
  ];
  document.getElementById('quick-queries').innerHTML = quick.map(([label, sql]) =>
    `<button class="btn bs bsm" onclick="document.getElementById('sql-in').value=\`${sql}\`;runSQL()">${label}</button>`
  ).join('');
}

function runSQL() {
  const sql = document.getElementById('sql-in').value.trim();
  const out = document.getElementById('sql-out');
  if (!sql) { out.className = 'sql-output'; out.textContent = '-- Enter a query above'; return; }
  try {
    const res = db.exec(sql);
    if (!res.length) {
      saveDB();
      out.className = 'sql-output ok';
      out.textContent = `✓ Query executed successfully. Rows affected: ${db.getRowsModified()}`;
    } else {
      const t = res[0];
      const header = t.columns.join(' | ');
      const sep = '-'.repeat(header.length + 10);
      const rows = t.values.map(r => r.map(c => c === null ? 'NULL' : String(c)).join(' | ')).join('\n');
      out.className = 'sql-output ok';
      out.textContent = `${t.values.length} row(s)\n${sep}\n${header}\n${sep}\n${rows}`;
    }
  } catch (e) {
    out.className = 'sql-output err';
    out.textContent = 'ERROR: ' + e.message;
  }
}

// ═══════════════════════════════════════════════════════════
// SETTINGS
// ═══════════════════════════════════════════════════════════

function renderSettings() {
  const info = q('SELECT * FROM sqlite_master WHERE type="table"');
  const tables = info.map(t => t.name).filter(n => !n.startsWith('sqlite'));
  let html = `<div>Tables: <b>${tables.join(', ')}</b></div>`;
  tables.forEach(t => {
    const cnt = scalar(`SELECT COUNT(*) FROM "${t}"`);
    html += `<div>${t}: <b>${cnt} rows</b></div>`;
  });
  document.getElementById('db-info').innerHTML = html;
}

function changePass() {
  const curr = v('s-curr'), nw = v('s-new'), conf = v('s-conf');
  if (!curr || !nw || !conf) { toast('Fill all fields', 'warn'); return; }
  const row = q('SELECT * FROM system_users WHERE username=? AND password=?', [loggedUser.username, curr]);
  if (!row.length) { toast('❌ Current password wrong', 'err'); return; }
  if (nw !== conf) { toast('❌ Passwords do not match', 'err'); return; }
  run('UPDATE system_users SET password=? WHERE username=?', [nw, loggedUser.username]);
  toast('✅ Password changed!');
  v_set('s-curr', ''); v_set('s-new', ''); v_set('s-conf', '');
}

// ═══════════════════════════════════════════════════════════
// EXPORT / IMPORT
// ═══════════════════════════════════════════════════════════

function exportDB() {
  const data = db.export();
  const blob = new Blob([data], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'banking_db.db'; a.click();
  URL.revokeObjectURL(url);
  toast('📥 banking_db.db downloaded');
}

async function importDB(e) {
  const file = e.target.files[0]; if (!file) return;
  const buf = await file.arrayBuffer();
  const SQL = await initSqlJs({ locateFile: f => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${f}` });
  db = new SQL.Database(new Uint8Array(buf));
  saveDB();
  toast('✅ Database imported!');
  nav('dashboard');
  e.target.value = '';
}

// ═══════════════════════════════════════════════════════════
// CONFIRM DIALOG
// ═══════════════════════════════════════════════════════════

let confirmCb = null;

function confirm2(title, msg, cb) {
  document.getElementById('cf-title').textContent = title;
  document.getElementById('cf-msg').textContent = msg;
  confirmCb = cb;
  document.getElementById('confirm-box').classList.add('open');
  document.getElementById('cf-yes').onclick = () => { cb(); closeConfirm(); };
}

function closeConfirm() {
  document.getElementById('confirm-box').classList.remove('open');
}

// ═══════════════════════════════════════════════════════════
// PAGINATION
// ═══════════════════════════════════════════════════════════

function paginate(containerId, total, cur, pp, cb) {
  const pages = Math.ceil(total / pp) || 1;
  const c = document.getElementById(containerId);
  let html = `<span class="pag-info">Showing ${Math.min((cur - 1) * pp + 1, total)}–${Math.min(cur * pp, total)} of ${total}</span>`;
  if (pages > 1) {
    for (let i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - cur) <= 1)
        html += `<button class="${i === cur ? 'on' : ''}" onclick="(${cb})(${i})">${i}</button>`;
      else if (Math.abs(i - cur) === 2)
        html += `<span style="padding:0 4px;color:var(--muted)">…</span>`;
    }
  }
  c.innerHTML = html;
}

// ═══════════════════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════════════════

function toast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.background = type === 'err' ? '#dc2626' : type === 'warn' ? '#d97706' : 'var(--navy)';
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3000);
}

// ═══════════════════════════════════════════════════════════
// UTILITY HELPERS
// ═══════════════════════════════════════════════════════════

function v(id)         { return (document.getElementById(id)?.value || '').toString(); }
function v_set(id, val){ const el = document.getElementById(id); if (el) el.value = val ?? ''; }
function esc(s)        { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function fmt(n)        { return Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
function clearForm(ids){ ids.forEach(id => v_set(id, '')); }
function fillSelect(selId, rows, valKey, labelKey) {
  const el = document.getElementById(selId);
  el.innerHTML = `<option value="">— Select —</option>` +
    rows.map(r => `<option value="${esc(r[valKey])}">${esc(r[labelKey])}</option>`).join('');
}
function dl(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
}

// ═══════════════════════════════════════════════════════════
// KEYBOARD SHORTCUTS
// ═══════════════════════════════════════════════════════════

document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.key === 'Enter' && document.getElementById('pg-sql').classList.contains('active'))
    runSQL();
  if (e.key === 'Enter' && !currentModal && document.getElementById('login-page').style.display === 'flex')
    doLogin();
});

// ═══════════════════════════════════════════════════════════
// BOOT
// ═══════════════════════════════════════════════════════════

initDB().catch(e => {
  document.getElementById('loading').innerHTML =
    `<h2 style="color:#f87171">Failed to load SQLite</h2>
     <p style="color:#94a3b8">Check your internet connection and reload.</p>
     <p style="color:#64748b;margin-top:8px;font-size:12px">${e.message}</p>`;
});
