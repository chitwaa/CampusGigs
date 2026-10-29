# CampusGigs

A peer-to-peer campus gig board where students post small paid tasks and others bid on them.

## Stack

| Layer    | Technology |
|----------|------------|
| Frontend | Vanilla JS + Tailwind CSS (CDN) |
| Backend  | Node.js serverless functions (Vercel) |
| Database | PostgreSQL via [Neon](https://neon.tech) (serverless, free tier) |

---

## Local Development

### Prerequisites
- [Node.js](https://nodejs.org) 18+
- [Vercel CLI](https://vercel.com/docs/cli): `npm i -g vercel`
- A [Neon](https://neon.tech) account (free)

### 1. Install dependencies
```bash
npm install
```

### 2. Create your Neon database
1. Sign up at [neon.tech](https://neon.tech) → create a project named `campusgigs`
2. Copy the **Connection string** from your project dashboard

### 3. Set up environment variables
```bash
cp .env.local.example .env.local
```
Edit `.env.local` and fill in:
- `DATABASE_URL` — your Neon connection string
- `JWT_SECRET` — any long random string (generate one with the command in the file)

### 4. Run the database migration
```bash
node db/migrate.js
```

### 5. Seed demo data
```bash
node db/seed.js
```

### 6. Start the dev server
```bash
npm run dev
# or: vercel dev
```

Open [http://localhost:3000](http://localhost:3000)

**Demo logins:**
| Role    | Email                    | Password    |
|---------|--------------------------|-------------|
| Admin   | admin@campus.edu         | Admin123!   |
| Student | mutinta.h@campus.edu     | Student123! |

---

## Deploy to Vercel

### 1. Push to GitHub
```bash
git add .
git commit -m "Add database backend"
git push
```

### 2. Import on Vercel
1. Go to [vercel.com/new](https://vercel.com/new) → import your GitHub repo
2. Vercel auto-detects the project. No build command needed.

### 3. Add environment variables
In your Vercel project → **Settings → Environment Variables**, add:
- `DATABASE_URL` — your Neon connection string
- `JWT_SECRET` — same value as in your `.env.local`

> **Tip:** Neon has a first-party Vercel integration at [vercel.com/integrations/neon](https://vercel.com/integrations/neon) that adds `DATABASE_URL` automatically.

### 4. Deploy
Vercel deploys on every push to `main`. That's it.

---

## Project Structure

```
├── index.html          # SPA entry point
├── css/styles.css      # Custom styles (on top of Tailwind CDN)
├── js/
│   ├── helpers.js      # DOM helpers, formatters
│   ├── images.js       # Photo lookup for gig cards
│   ├── core.js         # Global state + fetch-based api() wrapper
│   ├── shell.js        # Auth screens, page chrome, navigation
│   ├── views.js        # Async HTML generators per route
│   ├── actions.js      # Event handlers and form submissions
│   └── main.js         # App entry point
├── api/
│   ├── index.js        # All API routes (single Vercel serverless function)
│   ├── _db.js          # Neon database client
│   └── _auth.js        # JWT sign / verify helpers
├── db/
│   ├── schema.sql      # PostgreSQL schema
│   ├── migrate.js      # Runs schema.sql against the database
│   ├── seed.js         # Loads demo data
│   └── env.js          # Loads .env.local for local scripts
├── assets/img/         # Gig card photos
├── vercel.json         # Routes /api/* to the serverless function
└── package.json
```
