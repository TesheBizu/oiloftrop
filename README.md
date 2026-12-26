# Teshome Bizuayehu, developer portfolio

A full-stack portfolio: a public site, and an admin page (in progress) that changes everything on it.

## Stack

- **client/**: React 19, Vite 6, TypeScript, Tailwind CSS v4
- **server/**: Express 5, TypeScript
- **Database**: MongoDB Atlas, through Mongoose

## Run it

You need Node.js 22.9 or newer.

```bash
npm install
npm run dev
```

- Site: http://localhost:5173
- API: http://localhost:5000/api/content

In PowerShell, use `npm.cmd` instead of `npm` if scripts are blocked.

The first time, fill the empty database with `npm run seed`. It never changes content that is already there.

Other commands: `npm run build` builds both apps, `npm run lint` checks the code.

## Folders

```
client/
  public/          files served as they are
  src/
    components/    shared pieces
    sections/      Home, About, Skills, Projects, Experience, Contact
    intro/         the intro
    hooks/ lib/ styles/
server/
  src/
    config/        settings, database connection
    models/        what the database stores
    routes/        API addresses
    controllers/   what each address does
    middleware/    database check, error handling
    seed/          the first content
    app.ts index.ts
```

## Settings

The server reads its settings from `server/.env`. Copy `server/.env.example` to start, and set `MONGO_URL` to your Atlas connection string. Never commit `.env`.
