# 🏦 Banking DBMS

A fully client-side banking administration system powered by **SQLite in the browser** (via sql.js). No server, no backend — all data lives in your browser's `localStorage`.

---

## 📁 File Structure

```
banking-dbms/
├── index.html   — HTML structure (markup only, no inline CSS or JS)
├── style.css    — All styles and design tokens
├── app.js       — All application logic and database operations
└── README.md    — This file
```

---

## 🚀 Getting Started

Open `index.html` in any modern browser. No build step, no dependencies to install.

> **Note:** Because the app uses `localStorage`, it must be opened via a web server or a browser that permits local file access. The simplest option is a VS Code Live Server extension, or run:
> ```bash
> npx serve .
> ```

### Default Credentials

| Username | Password  |
|----------|-----------|
| `admin`  | `admin123`|

You can change the password under **Settings → Change Admin Password**.

---

## ✨ Features

| Module         | Description |
|----------------|-------------|
| **Dashboard**  | Live stats, recent transactions, balance distribution donut chart |
| **Customers**  | Add, edit, delete customers; Aadhar + contact details |
| **Accounts**   | Savings / Current / FD / RD; auto-generated account numbers |
| **Transactions** | Deposit, Withdraw, Transfer; date-range filter; CSV export |
| **Loans**      | Apply, approve, reject, close; interest rate & duration tracking |
| **Reports**    | Aggregated summaries by transaction type, loan status, account type, top balances |
| **SQL Console**| Run raw SQL against the live database; quick-query shortcuts |
| **Settings**   | Change admin password; view table row counts |

---

## 🗄️ Database Schema

All tables are created automatically on first launch.

```sql
system_users   — Admin login credentials
customers      — Customer PII (name, phone, email, aadhar, address, dob, gender)
accounts       — Bank accounts linked to customers (type, balance, status)
transactions   — Ledger of every deposit / withdrawal / transfer
loans          — Loan applications with status lifecycle (Pending → Approved / Rejected → Closed)
```

---

## 💾 Data Persistence & Portability

- **Auto-save:** Every write operation saves the database to `localStorage` as a Base64-encoded binary blob.
- **Export `.db`:** Download the raw SQLite file via the topbar button — open it in any SQLite tool (DB Browser, DBeaver, etc.).
- **Import `.db`:** Load a previously exported file to restore or migrate data.

---

## ⌨️ Keyboard Shortcuts

| Shortcut        | Action                        |
|-----------------|-------------------------------|
| `Ctrl + Enter`  | Run query in SQL Console      |
| `Enter`         | Submit login form             |

---

## 🛠️ Tech Stack

| Library | Version | Purpose |
|---------|---------|---------|
| [sql.js](https://github.com/sql-js/sql.js/) | 1.10.2 | SQLite compiled to WebAssembly |
| [Google Fonts](https://fonts.google.com) | — | Syne, IBM Plex Mono, Nunito |
| Vanilla JS | ES2020+ | All application logic |
| CSS Custom Properties | — | Theming and design tokens |

No npm, no bundler, no framework — just three files.

---

## 🔒 Security Notes

- Passwords are stored in **plain text** in the SQLite database. This is intentional for a demo/educational project. Do **not** use this system in production without proper password hashing.
- All data stays in your browser. Nothing is sent to any server.
