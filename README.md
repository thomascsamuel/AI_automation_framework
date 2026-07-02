# 🤖 AI Automation Framework

**AI-driven end-to-end test automation powered by [Midscene](https://midscenejs.com/) + [Playwright](https://playwright.dev/).**

Write tests in plain English. The AI sees your app, clicks buttons, fills forms, and validates results — just like a human tester would. Supports **Web**, **API**, **Mobile (Android/iOS)**, and **Performance** testing from a single framework.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 🧠 **AI-Powered Actions** | Use natural language like `agent.aiTap("the Login button")` — no CSS selectors needed |
| 📹 **Visual Recorder** | Record tests by clicking in a real browser — AI generates the code for you |
| 🌍 **Multi-Country** | Data-driven architecture with per-country, per-environment (SIT/UAT) configs |
| 📱 **Cross-Platform** | Web (Playwright), Android/iOS (WebDriverIO + Midscene), API (Playwright Request) |
| ⚡ **Performance** | k6 load tests that reuse the same test data JSON files |
| 🔄 **Smart Retry** | Built-in rate-limit retry with exponential backoff for free-tier AI models |
| 🐳 **Docker & CI/CD** | Ready-to-use Dockerfile and Jenkinsfile included |
| 💰 **Free Models** | Pre-configured with free OpenRouter models (Nemotron, Kimi, Gemma) |

---

## 🚀 Quick Start (One-Click Setup)

### Prerequisites
- **Node.js** v18+ ([download](https://nodejs.org/))
- **Git** ([download](https://git-scm.com/))

### Setup

```bash
# 1. Clone the repo
git clone https://github.com/thomascsamuel/AI_automation_framework.git
cd AI_automation_framework

# 2. Run the one-click setup
chmod +x scripts/setup.sh && ./scripts/setup.sh

# 3. Add your API key to .env
#    Get a FREE key from https://openrouter.ai/
#    Then edit .env and paste it into MIDSCENE_MODEL_API_KEY
```

That's it! The setup script will:
- ✅ Check your Node.js version
- ✅ Install all npm dependencies
- ✅ Install Playwright browsers (Chromium)
- ✅ Create your `.env` file from the template

---

## 📖 Usage

### Run Tests

```bash
# Run the default test suite (DEMOQA / web / SIT environment)
npm test

# Run with specific options
npx tsx run-test-suite.ts DEMOQA web sit

# Run a single test file directly
npx tsx test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts
```

### Record a New Test

The visual recorder lets you create tests by simply clicking around in Chrome:

```bash
# Record by test ID (auto-discovers the file)
npm run record TC-00003

# Record with project filter
npm run record TC-00003 DEMOQA

# Record by full path
npm run record test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts

# List all available test files
npm run record
```

**First-Time Setup (Install the Chrome Extension):**
You only need to do this once to enable visual recording in your browser:
1. Open Google Chrome and navigate to `chrome://extensions/`
2. Toggle **Developer mode** ON (top right corner).
3. Click the **Load unpacked** button (top left).
4. Select the `midscene-recorder-extension` folder located inside this project.

**How to Record a New Test:**
1. **Create the File:** Create a new `.ts` file (e.g. `TC-0005.ts`) in your project folder.
2. **Add Boilerplate:** Paste the following template into the file so the recorder knows where to inject the steps:
   ```typescript
   import { runWebTest } from '../../../lib/test_runner';
   
   runWebTest(async ({ agent, testData, env, page }) => {
     // Optional: Add starting URL here
     // await page.goto("https://example.com", { waitUntil: 'domcontentloaded' });
   
     // [[RECORDED_ACTIONS]]
   });
   ```
3. **Start the Server:** Run `npm run record TC-0005` (the recorder server starts on `localhost:9876`)
4. **Record:** Navigate to your target page in Chrome.
3. Click, type, and interact with the page! The extension will automatically write `agent.aiTap(...)` and `agent.aiInput(...)` calls directly into your `.ts` test file in real-time.
### Run API Tests

```bash
npx tsx run-test-suite.ts DEMOQA api sit
```

### Run Mobile Tests

Requires [Appium](https://appium.io/) running locally or a [LambdaTest](https://www.lambdatest.com/) account:

```bash
# Set LambdaTest credentials in .env, then:
TEST_TARGET=lambdatest npx tsx run-test-suite.ts DEMOQA android sit
```

### Run Performance Tests

Requires [k6](https://k6.io/) installed:

```bash
# Performance tests can be added under test_cases_perf/
# k6 run test_cases_perf/MYPROJECT/load_test.js --env TEST_ENV=sit
```

---

## 📁 Project Structure

```
AI_automation_framework/
├── config/
│   └── test-suites.config.ts    # Test suite registry (maps countries → platforms → test cases)
├── lib/
│   ├── test_runner.ts           # Test lifecycle (init → run → teardown → report)
│   ├── global_test_env.ts       # Web test environment (Playwright + Midscene agent)
│   ├── api_test_env.ts          # API test environment (Playwright Request)
│   ├── mobile_test_init.ts      # Mobile test environment (WebDriverIO + Midscene)
│   ├── CountryConfig.ts         # Loads country URLs per environment
│   ├── DataLoader.ts            # Loads test data JSON with env-aware credential selection
│   ├── LoginHelper.ts           # Reusable AI-driven login flow
│   ├── MidsceneRetryHelper.ts   # Rate-limit retry wrapper for all AI methods
│   ├── TestRunner.ts            # Test orchestrator (spawns test processes)
│   ├── TestResultStore.ts       # In-memory test result aggregator
│   ├── ReportGenerator.ts       # JSON execution report generator
│   └── logger.ts                # File-based logger (artifacts/logs/)
├── scripts/
│   ├── setup.sh                 # One-click setup script
│   ├── record-launch.ts         # Smart recorder launcher (finds test files by ID)
│   ├── record.ts                # Playwright-based recorder (in-browser)
│   ├── recorder-server.ts       # HTTP server for Chrome extension recorder (AI vision)
│   └── simulate.ts              # Simulation script for testing the recorder
├── midscene-recorder-extension/ # Chrome extension for visual test recording
├── test_cases_web/              # Web test cases (organized by project/feature)
├── test_cases_api/              # API test cases
├── test_cases_mobile/           # Mobile test cases (Android/iOS)
├── test_cases_perf/             # k6 performance test scripts
├── testdata/
│   ├── countries/               # Project configs (URLs per environment)
│   └── cases/                   # Test data JSON (per project/feature/test ID)
├── Dockerfile                   # Docker image for CI/CD
├── Jenkinsfile                  # Jenkins pipeline definition
├── .env.example                 # Environment variable template
└── package.json
```

---

## 🧪 Writing Tests

### Web Test

```typescript
// test_cases_web/MYPROJECT/login_feature/TC-00010.ts
import { runWebTest } from '../../../lib/test_runner';

runWebTest(async ({ agent, testData, env, page }) => {

  // Navigate to the page
  await page.goto("https://example.com/login");

  // Use AI-powered actions (natural language!)
  await agent.aiInput("the Username text field", { value: testData.currentUser });
  await agent.aiInput("the Password text field", { value: testData.currentPassword });
  await agent.aiTap("the Sign In button");

  // Assert with AI
  await agent.aiWaitFor("Dashboard is visible");
  await agent.aiAssert("Welcome message is displayed");
});
```

### API Test

```typescript
// test_cases_api/MYPROJECT/users/API-00001.ts
import { runApiTest } from '../../../lib/test_runner';

runApiTest(async ({ apiAgent, testData, env, baseUrl }) => {
  const response = await apiAgent.post('/api/users', {
    data: { email: testData.email, name: testData.name }
  });
  console.assert(response.status() === 201, 'Expected 201 Created');
});
```

### Adding Test Data

Create a JSON file at `testdata/cases/{PROJECT}/{feature}/{TEST_ID}.json`:

```json
{
  "user_name": {
    "sit": "test_user@example.com",
    "uat": "test_user@example.com"
  },
  "password": {
    "sit": "test_password_123",
    "uat": "test_password_456"
  }
}
```

### Registering a Test Suite

Add your test cases to `config/test-suites.config.ts`:

```typescript
export const testSuites = {
  MYPROJECT: {
    web: {
      platform: 'web',
      foldersParallel: false,
      folders: [
        {
          folder: 'test_cases_web/MYPROJECT/login_feature',
          parallel: false,
          cases: [
            { file: 'test_cases_web/MYPROJECT/login_feature/TC-00010.ts' }
          ]
        }
      ]
    }
  }
};
```

---

## ⚙️ Configuration

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `MIDSCENE_MODEL_API_KEY` | ✅ | OpenRouter API key (get free at [openrouter.ai](https://openrouter.ai/)) |
| `MIDSCENE_MODEL_BASE_URL` | ✅ | API endpoint (default: `https://openrouter.ai/api/v1`) |
| `MIDSCENE_MODEL_NAME` | ✅ | AI model for actions (default: `nvidia/nemotron-nano-12b-v2-vl:free`) |
| `MIDSCENE_PLANNING_MODEL_API_KEY` | ✅ | Planning model key (can be same as above) |
| `MIDSCENE_PLANNING_MODEL_BASE_URL` | ✅ | Planning endpoint (trailing `/` enables separate routing) |
| `MIDSCENE_PLANNING_MODEL_NAME` | ✅ | Planning model (default: `moonshotai/kimi-k2.6:free`) |
| `HEADLESS` | ❌ | Run browsers headless (`true`/`false`, default: `false`) |
| `TEST_ENV` | ❌ | Target environment (`sit`/`uat`, default: `sit`) |
| `TEST_TARGET` | ❌ | Execution target (`local`/`lambdatest`, default: `local`) |
| `LT_USERNAME` | ❌ | LambdaTest username (only for cloud execution) |
| `LT_ACCESS_KEY` | ❌ | LambdaTest access key (only for cloud execution) |

### Adding a New Project

1. Create `testdata/countries/MYPROJECT.json`:
   ```json
   {
     "name": "My Project",
     "code": "MYPROJECT",
     "url": {
       "sit": "https://sit.myproject.com",
       "uat": "https://uat.myproject.com"
     }
   }
   ```

2. Create test data under `testdata/cases/MYPROJECT/`
3. Create test files under `test_cases_web/MYPROJECT/`
4. Register in `config/test-suites.config.ts`

---

## 🐳 Docker

```bash
# Build the image
docker build -t ai-automation .

# Run tests in Docker
docker run --env-file .env ai-automation

# Run specific suite
docker run --env-file .env ai-automation npx tsx run-test-suite.ts DEMOQA web sit
```

---

## 🔧 CI/CD (Jenkins)

The included `Jenkinsfile` expects these credentials configured in Jenkins:
- `midscene-api-key` → Your Midscene/OpenRouter API key
- `lambdatest-username` → LambdaTest username (optional)
- `lambdatest-access-key` → LambdaTest access key (optional)

```bash
# Pipeline stages:
# 1. Checkout → 2. Install Dependencies → 3. Run Tests → 4. Archive Reports
```

---

## 📊 Reports

After test execution, reports are saved to:
- `reports/execution_summary_*.json` — Test results (pass/fail, duration)
- `midscene_run/` — Midscene AI reports (HTML with screenshots)
- `artifacts/logs/` — Per-test log files

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes (`git commit -m 'Add my feature'`)
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request

---

## 📄 License

MIT
