# GitHub procedure, step by step

## Part A: One-time setup
1. **Create a GitHub account** at github.com (use an email you will keep for years; use it in your resume).
2. **Install Git:** download from git-scm.com (Windows) or run `sudo apt install git` (Linux) / `brew install git` (Mac). Check with `git --version`.
3. **Tell Git who you are** (use the SAME email as your GitHub account so commits count on your profile):
   ```bash
   git config --global user.name "Ujjawal Pratap Rana"
   git config --global user.email "your-github-email@example.com"
   git config --global init.defaultBranch main
   ```
4. **Set up login for pushing.** GitHub no longer accepts your account password for `git push`. Pick ONE:
   - **Easiest:** install GitHub CLI (cli.github.com) and run `gh auth login`, then follow the prompts (HTTPS, login with browser).
   - **Or** create a Personal Access Token: GitHub, Settings, Developer settings, Personal access tokens, generate a token with the `repo` permission. When Git asks for a password during `git push`, paste the token.

## Part B: Run the project on your computer first
You should always see it working before you publish it.
1. Install **Node.js 18+** (nodejs.org) and **MySQL 8** (dev.mysql.com). Remember your MySQL root password.
2. Unzip the project and open a terminal inside the folder:
   ```bash
   npm install
   cp .env.example .env          # Windows: copy .env.example .env
   ```
3. Open `.env` and set `DB_PASSWORD` (your MySQL password) and `JWT_SECRET` (any long random text).
4. ```bash
   npm run init-db
   npm run seed
   npm start
   ```
5. Open http://localhost:3000. Log in with the demo accounts in the README and try: search with filters, compare, request a booking as a student, then log in as the provider and confirm it, then review it as the student.
6. In a second terminal, run `npm test`. You should see `35 passed, 0 failed`.

## Part C: Create the repository on GitHub
1. Click **+** (top right), then **New repository**.
2. Fill in:
   - **Repository name:** `settlein`
   - **Description:** `Student accommodation finder: search, compare, review and book hostels and PGs. MySQL (views, triggers, stored procedures), Node.js, Express.`
   - **Public**
   - Leave "Add a README", ".gitignore" and "license" **unchecked** (the project already has them)
3. Click **Create repository**. Keep that page open: it shows your repo URL.

## Part D: Push your code in logical commits
Commit as you go through each part and read what it does. This gives a meaningful history and helps you learn the code.

```bash
cd settlein
git init
git remote add origin https://github.com/<your-username>/settlein.git
```

Now run each block below, one after another:

| # | Commands | What it adds |
|---|---|---|
| 1 | `git add .gitignore LICENSE package.json .env.example`<br>`git commit -m "chore: project setup"` | Basic project files |
| 2 | `git add database/schema.sql`<br>`git commit -m "feat(db): schema with constraints, views, triggers and booking procedures"` | The database |
| 3 | `git add database/queries.sql`<br>`git commit -m "docs(db): add demo analysis queries"` | Example SQL |
| 4 | `git add src/db.js src/server.js src/middleware`<br>`git commit -m "feat(api): express server, JWT auth and role middleware"` | Server core |
| 5 | `git add src/routes/auth.js`<br>`git commit -m "feat(api): registration and login"` | Auth |
| 6 | `git add src/routes/public.js`<br>`git commit -m "feat(api): property search, filters, distance sort and compare"` | Search |
| 7 | `git add src/routes/student.js`<br>`git commit -m "feat(api): student bookings, reviews and shortlist"` | Student side |
| 8 | `git add src/routes/provider.js src/routes/admin.js`<br>`git commit -m "feat(api): provider listings and booking decisions, admin verification"` | Provider/admin |
| 9 | `git add scripts`<br>`git commit -m "feat: init-db, seed and API smoke tests"` | Scripts and tests |
| 10 | `git add public`<br>`git commit -m "feat(ui): search, compare, booking, provider and admin pages"` | Web interface |
| 11 | `git add README.md docs`<br>`git commit -m "docs: README, API reference, diagrams, synopsis"` | Documentation |

Finally publish:
```bash
git branch -M main
git push -u origin main
```
Refresh your GitHub page: the code, the README and the ER diagram (it renders automatically) should appear. Check that **`.env` is NOT in the repository** (it is in `.gitignore`, so it should be missing).

## Part E: Make the repository page look professional
1. **About box** (gear icon, right side): add the description, and **Topics**: `mysql` `nodejs` `expressjs` `rest-api` `jwt-authentication` `database-design` `stored-procedures` `student-accommodation` `college-project`.
2. **Screenshots:** take 4 screenshots (search results, property details, provider dashboard, admin page). Create `docs/screenshots/`, save them there, then add to the README:
   ```markdown
   ## Screenshots
   ![Search](docs/screenshots/search.png)
   ```
   Commit with `git add docs README.md` then `git commit -m "docs: add screenshots"` and `git push`.
3. **Pin it:** your GitHub profile, "Customize your pins", select `settlein`.
4. **Profile README (optional):** create a repo named exactly like your username with a README that introduces you and lists your projects.

## Part F: Working with branches (do this for every new feature)
```bash
git checkout -b feature/sentiment-analysis     # new branch for a new feature
# ...write code...
git add .
git commit -m "feat: add review sentiment classifier"
git push -u origin feature/sentiment-analysis
```
On GitHub click **Compare & pull request**, describe the change, and **Merge** it into `main`. Then locally:
```bash
git checkout main
git pull
```
Use Issues (Issues tab, New issue) to note planned work, such as "Add recommendation engine" or "Add Google Maps". It shows planning and gives your future commits something to refer to (`closes #3` in a commit message closes the issue).

## Part G: Daily commands you will use
```bash
git status                  # what changed
git add <file>              # stage a file
git commit -m "message"     # save a snapshot
git push                    # upload
git pull                    # download latest
git log --oneline           # history
```

## Part H: Keep it honest
- The README says this is your individual implementation of the core of the SettleIn team project, with the team credited. Keep that.
- Do not list features on your resume or README that are not in the code (for example the AI chatbot) until you build and push them.
- Be ready to explain the database and every API file. `docs/VIVA_QUESTIONS.md` lists likely questions.
- If you later build the AI modules yourself (sentiment analysis on reviews is a good first one, using Python and a small model), add them in new commits and update the README. That also strengthens your AI/ML profile.

## Resume entry that matches this repository
**SettleIn: Student Accommodation Finder** | MySQL, Node.js, Express.js, JavaScript | GitHub
- Designed a normalized MySQL database with 10 tables, constraints, indexes, views, a distance function and triggers for a platform where students search, compare, review and book hostels and PGs.
- Implemented a transaction-safe booking workflow with stored procedures and row locking to prevent double booking of the last bed, plus database-enforced verified reviews (only confirmed residents can review).
- Built REST APIs with JWT authentication, bcrypt password hashing and role-based access for students, providers and admins; supports filtered search, distance sorting and side-by-side comparison.
- Developed a web interface and an automated test script with 35 API checks.
