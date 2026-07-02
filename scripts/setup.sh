#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# AI Automation Framework — One-Click Setup
# ─────────────────────────────────────────────────────────────
# Usage:  chmod +x scripts/setup.sh && ./scripts/setup.sh
# ─────────────────────────────────────────────────────────────

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color
BOLD='\033[1m'

echo ""
echo -e "${BOLD}🤖 AI Automation Framework — Setup${NC}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ── Step 1: Check Node.js ───────────────────────────────────
echo ""
echo -e "${BOLD}[1/4]${NC} Checking Node.js..."

if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed.${NC}"
    echo "   Install it from: https://nodejs.org/ (v18+ required)"
    echo "   Or use nvm:      curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash"
    exit 1
fi

NODE_VERSION=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo -e "${YELLOW}⚠️  Node.js v${NODE_VERSION} detected. v18+ is recommended.${NC}"
else
    echo -e "${GREEN}✅ Node.js $(node -v) detected.${NC}"
fi

# ── Step 2: Install Dependencies ────────────────────────────
echo ""
echo -e "${BOLD}[2/4]${NC} Installing npm dependencies..."

npm install

echo -e "${GREEN}✅ Dependencies installed.${NC}"

# ── Step 3: Install Playwright Browsers ─────────────────────
echo ""
echo -e "${BOLD}[3/4]${NC} Installing Playwright browsers (Chromium)..."

npx playwright install chromium

echo -e "${GREEN}✅ Playwright browsers installed.${NC}"

# ── Step 4: Setup .env File ─────────────────────────────────
echo ""
echo -e "${BOLD}[4/4]${NC} Setting up environment..."

if [ ! -f .env ]; then
    cp .env.example .env
    echo -e "${YELLOW}📝 Created .env from .env.example${NC}"
    echo -e "${YELLOW}   ➜ Open .env and add your OpenRouter API key${NC}"
    echo -e "   Get a free key at: ${BOLD}https://openrouter.ai/${NC}"
else
    echo -e "${GREEN}✅ .env already exists — skipping.${NC}"
fi

# ── Done! ───────────────────────────────────────────────────
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${GREEN}${BOLD}✨ Setup complete!${NC}"
echo ""
echo "Next steps:"
echo -e "  1. ${BOLD}Edit .env${NC} — add your OpenRouter API key"
echo -e "  2. ${BOLD}npm test${NC} — run the default test suite"
echo -e "  3. ${BOLD}npm run record TC-00003${NC} — record a new test"
echo ""
