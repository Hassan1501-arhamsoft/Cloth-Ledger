# Cloth Ledger

Cloth Ledger is a full-stack, single-admin business ledger for tracking cloth suit inventory, purchases, sales, cash, expenses, profit sharing, and reports in Pakistani Rupees (PKR).

The application has two parts:

- `backend/`: Node.js, Express, Mongoose REST API
- `frontend/`: React, Vite, Tailwind CSS, and Recharts dashboard

## Features

- JWT-authenticated single-admin login
- Initial investment and manual cash entries
- Purchases with supplier, travel, and miscellaneous costs
- Local and online stock allocation
- Fulfilled and pending sales
- Partial and unpaid customer payments
- Stock transfers and manual stock adjustments
- Paid and unpaid business expenses
- Running cash balance and cash history
- Weighted average cost and inventory valuation
- Local and online partner profit-sharing settings
- Partner payout tracking and owner-profit calculation
- Daily, weekly, and monthly reports
- CSV and multi-sheet Excel exports
- Responsive sidebar and mobile navigation

## Technology Stack

### Backend

| Package | Purpose |
| --- | --- |
| Express | HTTP server and REST routing |
| Mongoose | MongoDB schemas and database access |
| dotenv | Environment variable loading |
| cors | Cross-origin API configuration |
| bcryptjs | Admin password hashing |
| jsonwebtoken | Stateless login sessions |
| nodemon | Development server reloads |

### Frontend

| Package | Purpose |
| --- | --- |
| React / React DOM | Component-based UI |
| React Router | Protected routes and navigation |
| Axios | API requests and JWT headers |
| Tailwind CSS | Utility-first styling |
| Recharts | Dashboard and report charts |
| Lucide React | Interface icons |
| SheetJS (`xlsx`) | Excel report generation |
| Vite | Frontend development and build tooling |

## Project Structure

```text
cloth-ledger/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js
│   │   ├── middleware/
│   │   │   └── authMiddleware.js
│   │   ├── models/
│   │   │   ├── User.js
│   │   │   ├── BusinessState.js
│   │   │   ├── Purchase.js
│   │   │   ├── Sale.js
│   │   │   ├── Expense.js
│   │   │   ├── CashTransaction.js
│   │   │   ├── StockMovement.js
│   │   │   └── PartnerPayout.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── dashboardRoutes.js
│   │   │   ├── purchaseRoutes.js
│   │   │   ├── saleRoutes.js
│   │   │   ├── inventoryRoutes.js
│   │   │   ├── expenseRoutes.js
│   │   │   ├── cashRoutes.js
│   │   │   ├── reportRoutes.js
│   │   │   └── profitShareRoutes.js
│   │   ├── scripts/
│   │   │   └── verifyLedger.js
│   │   ├── utils/
│   │   │   └── ledgerEngine.js
│   │   └── server.js
│   ├── .env
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api/
    │   │   └── axios.js
    │   ├── components/
    │   │   ├── ConfirmModal.jsx
    │   │   ├── Layout.jsx
    │   │   ├── StatCard.jsx
    │   │   └── Toast.jsx
    │   ├── context/
    │   │   └── AuthContext.jsx
    │   ├── pages/
    │   │   ├── LoginPage.jsx
    │   │   ├── DashboardPage.jsx
    │   │   ├── PurchasesPage.jsx
    │   │   ├── SalesPage.jsx
    │   │   ├── InventoryPage.jsx
    │   │   ├── ExpensesPage.jsx
    │   │   ├── CashPage.jsx
    │   │   ├── ProfitSharePage.jsx
    │   │   └── ReportsPage.jsx
    │   ├── utils/
    │   │   ├── exportUtils.js
    │   │   └── formatters.js
    │   ├── App.jsx
    │   ├── index.css
    │   └── main.jsx
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    └── vite.config.js
```

## Prerequisites

- Node.js 18 or newer
- npm
- MongoDB local instance or MongoDB Atlas

## Installation

From the project root:

```bash
cd backend
npm install

cd ../frontend
npm install
```

## Backend Environment

Copy the example and replace all placeholder values:

```bash
cd backend
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | API port. Defaults to `5000`. |
| `MONGODB_URI` | Yes | MongoDB Atlas or local MongoDB connection string. |
| `JWT_SECRET` | Yes | Long random string used to sign login tokens. |
| `ADMIN_USERNAME` | No | Initial admin username. Defaults to `admin`. |
| `ADMIN_PASSWORD` | No | Initial admin password. Defaults to `admin123`. |
| `CLIENT_URL` | No | Allowed frontend origin. Defaults to `http://localhost:5173`. |

Example:

```dotenv
PORT=5000
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/cloth_ledger
JWT_SECRET=use-a-long-random-secret
ADMIN_USERNAME=admin
ADMIN_PASSWORD=choose-a-strong-password
CLIENT_URL=http://localhost:5173
```

Use a strong password and JWT secret in production. `.env` is excluded by Git.

## Running the Application

Start the backend:

```bash
cd backend
npm run dev
```

Production-style backend start:

```bash
cd backend
npm start
```

Start the frontend in a separate terminal:

```bash
cd frontend
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

The Vite server proxies `/api` requests to `http://localhost:5000`.

## Admin Initialization

On the first successful database connection, the backend creates:

- A `User` document from `ADMIN_USERNAME` and `ADMIN_PASSWORD`
- A `BusinessState` document with the key `PRIMARY_LEDGER`

The password is hashed with bcrypt before storage. A JWT is returned after login and expires after seven days.

## Ledger Calculation

The backend recalculates the primary business state whenever dashboard, report, or ledger-changing data is requested.

### Weighted Average Cost

```text
new weighted average =
(existing stock * existing average cost + purchase total cost) /
(existing stock + purchased quantity)
```

The calculated weighted average is stored in the sale and in stock-loss calculations.

### Cash Balance

The current cash balance includes:

- Initial investments: increase cash
- Other cash-in entries: increase cash
- Other cash-out entries: decrease cash
- Actual purchase payments: decrease cash
- Sale receipts: increase cash
- Sale delivery charges: decrease cash
- Paid expenses: decrease cash
- Partner payouts: decrease cash

Unpaid expenses and outstanding sale balances do not immediately reduce or increase cash.

### Stock

- Purchases add quantities to local and online stock.
- Fulfilled sales subtract stock from their channel.
- Pending sales do not immediately subtract stock.
- Transfers move stock between channels.
- Positive adjustments add stock.
- Negative adjustments remove stock and calculate stock-loss value using weighted average cost.

### Profit

Net profit is calculated as:

```text
fulfilled sale profit - all expenses - stock losses
```

Sale profit is total sale amount minus quantity times weighted average cost and delivery charge.

Profit sharing supports two modes:

- `channel_net`: calculate each partner share from that channel's sale profit, expenses, and stock losses.
- `total_net`: calculate each partner share from the business-wide net profit.

Partner balances are:

```text
earned partner share - paid partner payouts
```

Owner net profit is business net profit after both partner shares.

## MongoDB Models

| Model | Collection purpose |
| --- | --- |
| `User` | One admin username and bcrypt password hash |
| `BusinessState` | Cash, stock, averages, totals, and profit-sharing settings |
| `Purchase` | Purchase dates, quantities, costs, split allocations, and payment |
| `Sale` | Channel sales, fulfillment, customer payment, cost, and profit |
| `Expense` | Local, online, or general paid/unpaid expenses |
| `CashTransaction` | Manual investment, cash-in, and cash-out entries |
| `StockMovement` | Transfers and positive/negative stock adjustments |
| `PartnerPayout` | Partner profit-share payouts |

## API Routes

All business routes, except authentication and health, require:

```http
Authorization: Bearer <jwt-token>
```

### Authentication

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Authenticate admin credentials |
| `GET` | `/api/auth/me` | Return the token owner |

### Dashboard

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | API and database status |
| `GET` | `/api/dashboard` | Current state, metrics, and recent transactions |

### Purchases

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/purchases` | List purchases; supports search and date filters |
| `POST` | `/api/purchases` | Create purchase and recalculate ledger |
| `DELETE` | `/api/purchases/:id` | Delete an unused purchase and recalculate ledger |

### Sales

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/sales` | Filter by channel, fulfillment, payment, search, or date |
| `POST` | `/api/sales` | Create sale and deduct fulfilled stock |
| `PATCH` | `/api/sales/:id` | Update payment, delivery charge, notes, or fulfillment |
| `DELETE` | `/api/sales/:id` | Delete sale and recalculate stock/cash |

### Inventory

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/inventory` | Stock state, metrics, and movements |
| `POST` | `/api/inventory/transfer` | Transfer stock between local and online |
| `POST` | `/api/inventory/adjust` | Add or remove stock manually |
| `DELETE` | `/api/inventory/movements/:id` | Delete eligible stock movement |

### Expenses

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/expenses` | Filter expenses by channel, status, search, or date |
| `POST` | `/api/expenses` | Create paid or unpaid expense |
| `PATCH` | `/api/expenses/:id` | Update expense fields or mark it paid |
| `DELETE` | `/api/expenses/:id` | Delete expense |

### Cash

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/cash` | Current balance and combined cash history |
| `POST` | `/api/cash` | Add manual investment/cash-in/cash-out entry |
| `DELETE` | `/api/cash/:id` | Delete eligible manual cash entry |

### Profit Share

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/profit-share` | Settings, balances, metrics, and payouts |
| `PUT` | `/api/profit-share/settings` | Update percentages and calculation mode |
| `POST` | `/api/profit-share/payouts` | Record partner payout |
| `DELETE` | `/api/profit-share/payouts/:id` | Delete partner payout |

### Reports

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/reports` | Period summary, sales periods, and channel comparisons |

## Frontend Pages

| Route | Page |
| --- | --- |
| `/login` | Admin login |
| `/` | Business dashboard |
| `/purchases` | Purchases and stock intake |
| `/sales` | Sales, payments, fulfillment, and editing |
| `/inventory` | Stock transfers and adjustments |
| `/expenses` | Expense entry and payment status |
| `/cash` | Cash balance and transaction history |
| `/profit-share` | Partner settings, earnings, and payouts |
| `/reports` | Charts and CSV/Excel exports |

All application routes are protected except `/login`.

## Frontend Development

```bash
cd frontend
npm run dev
npm run build
npm run preview
```

The frontend uses `/api` by default. Set `VITE_API_URL` to override the API base URL:

```dotenv
VITE_API_URL=https://api.example.com/api
```

The Axios client stores its JWT in `localStorage` as `cloth_ledger_token`, adds it to `Authorization: Bearer ...`, and removes it after a `401` response.

## Data Safety and Deletion Rules

Purchases, sales, stock movements, expenses, cash entries, and payouts have delete controls.

The backend prevents some deletions where rollback would make inventory inconsistent:

- Purchases cannot be deleted after enough allocated stock is sold or transferred.
- Fulfilled sales can be deleted and recalculated.
- Stock transfers cannot be deleted after stock at the destination has been sold.
- Positive adjustments cannot be deleted after the added stock has been sold.
- Expenses, manual cash entries, and partner payouts can be deleted directly.

The frontend also uses confirmation dialogs before destructive operations.

## Verification

Backend syntax checks:

```bash
cd backend
node --check src/server.js
node --check src/config/db.js
npm audit
```

Frontend production build:

```bash
cd frontend
npm run build
npm audit --omit=dev
```

The backend includes `src/scripts/verifyLedger.js` for ledger verification. Run it only when the database is configured and available:

```bash
cd backend
node src/scripts/verifyLedger.js
```

## Security Notes

- Never commit `.env` or real database credentials.
- Replace default credentials before deployment.
- Use a strong, randomly generated `JWT_SECRET`.
- Restrict MongoDB network access to approved hosts.
- Serve frontend and API over HTTPS in production.
- Configure `CLIENT_URL` to the exact deployed frontend origin.
- Keep login credentials and JWT values outside source control and browser logs.

## Known Dependency Note

The npm audit can report a high-severity advisory for `xlsx`. At the time of setup, npm reported no upstream fixed release for the community package. CSV export is implemented locally with browser APIs and does not require SheetJS. If Excel export is deployed beyond a trusted environment, review and replace or pin an alternative maintained Excel library after a compatibility assessment.
