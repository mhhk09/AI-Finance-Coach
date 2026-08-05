# BudgetBuddy AI 💰🤖

A production-ready, AI-powered personal finance web application.

**Stack:** Node.js + Express · MongoDB (Mongoose) · JWT + bcrypt auth · Groq AI (streaming) · Chart.js · Vanilla HTML/CSS/JS frontend · Docker · AWS-ready.

---

## 1. Features

- **Auth:** Sign up, login, forgot/reset password (email flow), JWT + bcrypt, show/hide password, protected routes, change password, update profile, **delete account (with cascade delete of all data)**.
- **Dashboard:** Total income, expenses, savings, remaining budget, AI-driven Financial Health Score (0-100), recent transactions.
- **Transactions:** Full CRUD, search, filters (type/category/date), pagination, bulk delete.
- **Budgets:** Daily / weekly / monthly / yearly limits, per category or overall, live utilization & over-budget alerts.
- **Analytics:** Income vs expense trend, category breakdown (doughnut), savings trend, cash flow, budget utilization — all via Chart.js.
- **AI Finance Coach:** Groq-powered chat with **streaming** responses (Server-Sent-Events-style over `fetch` + `ReadableStream`), grounded in the user's real monthly data. Also generates structured JSON insights for the dashboard.
- **Reports:** Export transactions as PDF, Excel (.xlsx), or CSV.
- **UX:** Fully responsive (desktop + mobile), Dark/Light theme, toast notifications, skeleton loading states.

---

## 2. Project Structure

```
budgetbuddy-ai/
├── backend/
│   ├── config/db.js
│   ├── controllers/        # auth, transactions, budgets, dashboard, ai, export
│   ├── middleware/         # auth (JWT), errorHandler, validate
│   ├── models/              # User, Transaction, Budget
│   ├── routes/
│   ├── utils/                # finance calculations, health score, email
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── css/style.css
│   ├── js/ (api.js, common.js, charts.js, per-page scripts)
│   ├── index.html (login), signup.html, forgot-password.html, reset-password.html
│   └── dashboard.html, transactions.html, budget.html, analytics.html, ai-coach.html, profile.html
├── Dockerfile
├── docker-compose.yml
└── README.md
```

The backend serves the static frontend directly (`express.static`), so in production this ships as **one deployable unit** — one container, one URL.

---

## 3. Local Setup (without Docker)

### Prerequisites
- Node.js 18+
- MongoDB running locally or a MongoDB Atlas connection string
- A free [Groq API key](https://console.groq.com)

### Steps
```bash
cd backend
cp .env.example .env
# Edit .env: set MONGO_URI, JWT_SECRET, GROQ_API_KEY, SMTP_* (for password reset emails)

npm install
npm run dev        # nodemon, http://localhost:5000
```

Open `http://localhost:5000` — the backend serves the frontend at the same origin, so there's no CORS setup needed locally.

> If you prefer to serve the frontend separately (e.g. with `live-server` on port 3000 during development), set `CLIENT_URL=http://localhost:3000` in `.env` so CORS/cookies work correctly, and update `API_BASE` in `frontend/js/api.js` accordingly.

---

## 4. Environment Variables

All secrets live in `backend/.env` (never committed — see `.gitignore`). See `backend/.env.example` for the full list:

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random string (32+ chars) used to sign JWTs |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d` |
| `GROQ_API_KEY` | Groq API key for the AI Finance Coach |
| `GROQ_MODEL` | e.g. `llama-3.3-70b-versatile` |
| `SMTP_*`, `EMAIL_FROM` | Used for the forgot-password email |
| `CLIENT_URL` | Used for CORS + password reset links |
| `RATE_LIMIT_*` | Global API rate limiting |

**Security notes:**
- API keys are read only via `process.env` on the backend — never sent to or embedded in frontend code.
- Password hashing uses `bcryptjs` with cost factor 12.
- Requests are sanitized against NoSQL injection (`express-mongo-sanitize`) and XSS (`xss-clean`).
- `helmet` sets secure HTTP headers; `express-rate-limit` throttles auth and AI endpoints specifically.
- All mutating endpoints are behind JWT `protect` middleware and validate input with `express-validator`.

---

## 5. Running with Docker

### Option A — docker-compose (app + MongoDB, recommended for local/dev)
```bash
cd budgetbuddy-ai
export JWT_SECRET="$(openssl rand -hex 32)"
export GROQ_API_KEY="your_groq_key"
docker compose up --build
```
App available at `http://localhost:5000`.

### Option B — standalone Docker image (bring your own MongoDB, e.g. Atlas)
```bash
docker build -t budgetbuddy-ai .

docker run -d -p 5000:5000 \
  -e NODE_ENV=production \
  -e MONGO_URI="mongodb+srv://<user>:<pass>@cluster.mongodb.net/budgetbuddy" \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e GROQ_API_KEY="your_groq_key" \
  -e CLIENT_URL="https://your-domain.com" \
  --name budgetbuddy-ai budgetbuddy-ai
```

The image includes a `HEALTHCHECK` against `/health` and runs as a non-root user.

---

## 6. Deploying to AWS

### Option A — AWS App Runner (simplest, container-native)
1. Push the image to **Amazon ECR**:
   ```bash
   aws ecr create-repository --repository-name budgetbuddy-ai
   aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <account-id>.dkr.ecr.<region>.amazonaws.com
   docker build -t budgetbuddy-ai .
   docker tag budgetbuddy-ai:latest <account-id>.dkr.ecr.<region>.amazonaws.com/budgetbuddy-ai:latest
   docker push <account-id>.dkr.ecr.<region>.amazonaws.com/budgetbuddy-ai:latest
   ```
2. In the AWS Console → **App Runner** → Create service → Source: **Container registry** → select the ECR image.
3. Set **Port** to `5000`.
4. Add environment variables (`MONGO_URI` pointing at MongoDB Atlas, `JWT_SECRET`, `GROQ_API_KEY`, `CLIENT_URL` = the App Runner URL, SMTP vars).
5. Configure the health check path as `/health`.
6. Deploy — App Runner provisions a public **HTTPS** URL automatically (e.g. `https://xxxx.awsapprunner.com`), with TLS and auto-scaling built in.

### Option B — AWS Elastic Beanstalk (Docker platform)
1. Install the EB CLI: `pip install awsebcli`.
2. From the project root:
   ```bash
   eb init -p docker budgetbuddy-ai --region <region>
   eb create budgetbuddy-ai-env
   ```
3. Set environment variables:
   ```bash
   eb setenv NODE_ENV=production MONGO_URI="..." JWT_SECRET="..." GROQ_API_KEY="..." CLIENT_URL="http://<your-eb-url>"
   ```
4. Beanstalk builds from the root `Dockerfile` automatically.
5. To enable HTTPS: add an **Application Load Balancer** listener on 443 with an **ACM** certificate (Beanstalk → Configuration → Load balancer), or put **CloudFront** in front of the EB environment.
6. `eb deploy` for subsequent releases; `eb open` to launch the public URL.

### Database
Use **MongoDB Atlas** (free M0 tier is enough to start) for a managed, production-safe database reachable from AWS — avoids running/maintaining your own MongoDB in production. Whitelist the AWS service's outbound IPs (or `0.0.0.0/0` while testing, tightened afterward) in Atlas Network Access.

### Post-deploy checklist
- [ ] `NODE_ENV=production`
- [ ] Strong, unique `JWT_SECRET` (not the example value)
- [ ] `CLIENT_URL` matches the deployed HTTPS URL (needed for CORS + password reset links)
- [ ] MongoDB Atlas IP allowlist configured
- [ ] SMTP credentials set for password-reset emails to actually send
- [ ] Groq API key set and has quota

---

## 7. API Overview

All endpoints are under `/api`, JSON in/out, JWT via `Authorization: Bearer <token>` (also settable as an httpOnly cookie).

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `PATCH /auth/reset-password/:token`, `PATCH /auth/update-password`, `PATCH /auth/update-profile`, `DELETE /auth/delete-account` |
| Transactions | `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/:id`, `DELETE /transactions/bulk`, `GET /transactions/meta/categories` |
| Budgets | `GET/POST /budgets`, `DELETE /budgets/:id` |
| Dashboard | `GET /dashboard/summary`, `GET /dashboard/analytics/income-vs-expense`, `.../category-breakdown`, `.../savings-trend`, `.../budget-utilization` |
| AI | `POST /ai/chat` (SSE-style streaming), `POST /ai/insights` (structured JSON) |
| Export | `GET /export/csv`, `GET /export/excel`, `GET /export/pdf` |

---

## 8. Troubleshooting: "There was an error sending the email" (Forgot Password)

This is a real `500` — the backend tried to send a real email via `nodemailer` and it failed, most commonly because:

1. **SMTP isn't configured at all** — in that case, as of this version, you won't hit this error anymore in development: if `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` are unset and `NODE_ENV !== production`, the backend now **prints the reset link to the server console** instead of trying to email it, so you can test the full reset flow without any SMTP setup. Look for a line like:
   ```
   [DEV] SMTP is not configured — printing password reset link instead of emailing it:
   [DEV] http://localhost:5000/reset-password.html?token=...
   ```
2. **Using a Gmail account with your normal password** — Gmail rejects this. You need an **App Password**:
   - Enable 2-Step Verification on the Google account first (required).
   - Generate one at https://myaccount.google.com/apppasswords
   - Use that 16-character value as `SMTP_PASS` (not your real Gmail password), with `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=<your gmail address>`.
3. **Wrong host/port** for your provider, or the account/API key doesn't have send permission.

Check the backend server logs (not just the browser) — as of this version, the real underlying error (e.g. `Invalid login: 535-5.7.8`, or a connection timeout) is logged server-side with a `[EMAIL]` prefix even though the browser only ever sees a generic message (intentional — never leak SMTP internals to the client).

For local development without Gmail at all, consider a throwaway inbox service like [Mailtrap](https://mailtrap.io) or [Ethereal Email](https://ethereal.email) instead — both give you SMTP credentials that "send" into a test inbox you can view, no real mailbox required.

## 9. Troubleshooting: Charts Not Rendering

Chart.js is loaded dynamically at runtime (see `frontend/js/charts.js`) rather than via a single hardcoded `<script>` tag, so one blocked or unavailable CDN can't break the app. It tries, in order: an optional local copy at `frontend/vendor/chart.umd.min.js` → jsDelivr → cdnjs → unpkg. Each candidate is fetched and content-type-checked before being executed via a Blob URL, so a missing/misresolved resource fails cleanly instead of producing a browser "Refused to execute script... MIME type is not executable" console error.

**Note on server routing:** this app is a traditional multi-page app (every screen is its own real `.html` file), not a single-page app with client-side routing. `server.js` reflects that: requests for a missing file-like path (anything ending in an extension, e.g. `.js`/`.css`/`.png`) get a real `404` instead of being silently served `index.html`. If you're extending the app, keep that in mind — don't add an SPA-style catch-all that returns `index.html` for every unmatched route, or missing assets will resolve to HTML and confuse both the browser and your production logs.

If you still see `Chart.js could not be loaded from any CDN` in the browser console:
- Your network/firewall/ad-blocker is likely blocking all three public CDNs. Check the Network tab in DevTools for failed requests to `jsdelivr.net`, `cdnjs.cloudflare.com`, or `unpkg.com`.
- Fix: vendor Chart.js locally — see `frontend/vendor/README.md` for a one-line `curl` command. Once that file exists, no network calls are needed for charts at all.

## 10. Notes & Next Steps

- The AI chat context is built server-side from the user's **current month's real transactions** (no raw DB dump is sent — just aggregated numbers), keeping token usage low and responses grounded.
- The financial health score is a transparent heuristic (savings rate + budget adherence + spending consistency) — see `backend/utils/financialHealthScore.js` if you want to tune the weighting.
- For horizontal scaling, move rate-limit state to Redis (currently in-memory per-instance) and consider a managed session/token blocklist for logout-everywhere support.
