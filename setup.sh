#!/bin/bash
# One-time setup: install, connect your Neon project, create tables, run tests, push to GitHub.
# Run from Terminal:  bash ~/Documents/neufin-instant-quote/setup.sh
set -e
cd "$(dirname "$0")"

NEON_ORG_ID="org-delicate-poetry-01003817"
NEON_PROJECT_ID="holy-butterfly-32993877"

echo "== 1/6 Checking Node"
if ! command -v node >/dev/null; then echo "Node is missing. Install Node 20+ from https://nodejs.org and run this again."; exit 1; fi
node -v

echo "== 2/6 Installing packages"
npm install

echo "== 3/6 Neon CLI"
if ! command -v neon >/dev/null; then npm i -g neon@latest; fi
neon --version
echo "A browser window will open: sign in to Neon there."
neon login

echo "== 4/6 Linking Neon project $NEON_PROJECT_ID (writes the connection string to your env file)"
neon init -y --agent claude-code --org-id "$NEON_ORG_ID" --project-id "$NEON_PROJECT_ID"
if ! grep -qs '^DATABASE_URL=' .env .env.local; then
  echo "neon init did not write DATABASE_URL. Check the env files it created, then re-run: npm run db:setup"
  exit 1
fi
npm run db:setup

echo "== 5/6 Running tests"
npm test

echo "== 6/6 Git and GitHub"
if [ ! -d .git ]; then
  git init -q -b main
  git add -A
  git commit -q -m "Neufin Instant Quote prototype"
fi
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  if git remote get-url origin >/dev/null 2>&1; then
    git push -u origin main
  else
    gh repo create neufin-instant-quote --public --source=. --remote=origin --push
  fi
  echo "Pushed. Repo: $(gh repo view --json url -q .url)"
else
  echo "GitHub CLI not logged in. Either run 'brew install gh && gh auth login' and re-run this script,"
  echo "or create an empty repo 'neufin-instant-quote' on github.com and run:"
  echo "  git remote add origin https://github.com/<your-username>/neufin-instant-quote.git && git push -u origin main"
fi

echo ""
echo "Done. Start the app with:  npm run dev   then open http://localhost:3000"
echo "Neon console: https://console.neon.tech/app/projects/$NEON_PROJECT_ID/"
