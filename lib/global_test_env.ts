import 'dotenv/config';
import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { PlaywrightAgent } from '@midscene/web';
import { DataLoader } from './DataLoader';
import { CountryConfig } from './CountryConfig';
import { wrapAgentWithRetry } from './MidsceneRetryHelper';

export const initGlobalTestEnv = async () => {
  const env = process.env.TEST_ENV || 'sit';
  const target = process.env.TEST_TARGET || 'local';
  const headless = process.env.HEADLESS === 'true';
  const testCountry = process.env.TEST_COUNTRY || 'DEMOQA';
  const feature = process.env.TEST_FEATURE || 'default_feature';
  const testCaseName = process.env.TEST_CASE_NAME || 'default_case';

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    if (target === 'lambdatest') {
      const capabilities = {
        'browserName': 'Chrome',
        'browserVersion': 'latest',
        'LT:Options': {
          'platform': 'Windows 10',
          'build': `Midscene Build - ${new Date().toISOString()}`,
          'name': `${testCountry} - ${testCaseName}`,
          'user': process.env.LT_USERNAME,
          'accessKey': process.env.LT_ACCESS_KEY,
          'network': true,
          'video': true,
          'console': true,
        },
      };

      const endpoint = `wss://cdp.lambdatest.com/playwright?capabilities=${encodeURIComponent(JSON.stringify(capabilities))}`;
      browser = await chromium.connect(endpoint) as any;
      if (!browser) throw new Error("Failed to connect to LambdaTest browser");
      context = await browser.newContext();
      page = await context.newPage();
    } else {
      // Local execution
      browser = await chromium.launch({ headless });
      context = await browser.newContext();
      page = await context.newPage();
    }

    // Block ads and analytics to speed up page loads and prevent screenshot timeouts
    await page.route('**/*', (route) => {
      const url = route.request().url();
      const blockedPatterns = [
        'google-analytics',
        'googlesyndication',
        'doubleclick',
        'adservice',
        'adnxs',
        'pagead',
        'adsystem',
        'pubads',
        'amazon-adsystem',
        'quantserve',
        'facebook.net'
      ];
      if (blockedPatterns.some(pattern => url.includes(pattern))) {
        route.abort();
      } else {
        route.continue();
      }
    });

    // 1.5. Navigate to Country URL (using domcontentloaded to prevent hangs on slow trackers)
    const baseUrl = CountryConfig.getUrl(testCountry, env);
    try {
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } catch (gotoError: any) {
      console.log(`⚠️ Warning: Initial navigation did not fully complete: ${gotoError.message}. Continuing anyway...`);
    }

    // 2. Create Midscene Agent & wrap with retry logic, enabling experience caching by default
    const agent = wrapAgentWithRetry(new PlaywrightAgent(page, {
      cache: {
        strategy: "read-write",
        id: `${testCountry}-${feature}-${testCaseName}`
      }
    }));

    // 3. Load Test Data
    const testData = DataLoader.loadTestCaseData(testCountry, feature, testCaseName, env);

    return { agent, testData, env, page, context, browser };
  } catch (error) {
    if (browser) {
      console.log("Initialization failed. Closing browser to prevent process leakage...");
      try {
        await browser.close();
      } catch (closeError) {
        console.error("Failed to close browser during fail-safe teardown:", closeError);
      }
    }
    throw error;
  }
};
