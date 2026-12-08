# HariPrep (working name)
Run: `npm i && npm start` (SQLite file, port 3000). Tests: start server with PORT=3111 then `node test.js`.
First registered user becomes admin. Admin at /admin: add exams (UI type), tests (optional sectional timing), questions, CSV import, blog posts.
Production: set env from .env.example. DATABASE_URL switches to Postgres (adapter in db.js, not yet run against a live Postgres). Sessions are stored in the DB.
New exam UI: add an entry to THEMES in server.js (colours, calculator mode, sectional timing).
Admin: set ADMIN_EMAIL and ADMIN_PASSWORD env vars; the account is created/updated at startup. Public signup always gets the student role.
