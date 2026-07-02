import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const targetFile = 'test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts';
const initialUrl = 'https://www.booking.com';
const resolvedPath = path.resolve(process.cwd(), targetFile);

// Ensure the directory exists
const targetDir = path.dirname(resolvedPath);
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const MARKER = '// [[RECORDED_ACTIONS]]';

// Prepare target file
console.log(`\n📄 Resetting target test file: ${targetFile}`);
const template = `import { runWebTest } from '../../../lib/test_runner';
import { LoginHelper } from '../../../lib/LoginHelper';

runWebTest(async ({ agent }) => {
  // [[RECORDED_ACTIONS]]
});
`;
fs.writeFileSync(resolvedPath, template, 'utf-8');

(async () => {
  console.log(`\n🚀 Launching Simulator & Recorder for: ${initialUrl}`);
  console.log(`✍️  Recorded actions will be written live to: ${targetFile}\n`);

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  // Expose function to receive actions from the browser context
  await page.exposeFunction('reportMidsceneAction', (actionText: string) => {
    let content = fs.readFileSync(resolvedPath, 'utf-8');
    if (content.includes(MARKER)) {
      const indentation = '  ';
      const actionCode = `${indentation}await agent.aiAct("${actionText}");\n${indentation}${MARKER}`;
      content = content.replace(MARKER, actionCode);
      fs.writeFileSync(resolvedPath, content, 'utf-8');
      console.log(`✅ Recorded & Written: await agent.aiAct("${actionText}");`);
    }
  });

  // Listen for console messages and page errors in browser
  page.on('console', msg => {
    console.log(`[Browser Console] [${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', err => {
    console.error(`[Browser Page Error] ${err.message}`);
  });

  // Inject recorder logic on page loads (Plain JS string to avoid tsx/esbuild transpilation issues like '__name is not defined')
  await page.addInitScript(`
    (() => {
      console.log("Recorder script injected!");
      
      // Helper function to generate clean descriptive names for clicked elements
      function getElementDescription(el) {
        const clickable = el.closest('button, a, [role="button"]');
        const target = clickable || el;

        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
          const inputEl = target;
          let label = '';
          if (inputEl.id) {
            const labelEl = document.querySelector('label[for="' + inputEl.id + '"]');
            if (labelEl) label = labelEl.innerText.trim();
          }
          if (!label) {
            const closestLabel = inputEl.closest('label');
            if (closestLabel) label = closestLabel.innerText.trim();
          }
          if (!label) {
            label = inputEl.getAttribute('placeholder') || inputEl.getAttribute('aria-label') || inputEl.name || inputEl.id || '';
          }
          return label ? "'" + label + "' field" : 'input field';
        }

        let text = target.innerText || target.getAttribute('aria-label') || target.getAttribute('title') || target.value || '';
        text = text.trim().replace(/\\s+/g, ' ');
        if (text.length > 40) text = text.substring(0, 40) + '...';

        if (target.tagName === 'BUTTON' || target.getAttribute('role') === 'button') {
          return text ? "'" + text + "' button" : 'button';
        }
        if (target.tagName === 'A') {
          return text ? "'" + text + "' link" : 'link';
        }
        return text ? "'" + text + "' element" : target.tagName.toLowerCase() + ' element';
      }

      // Record clicks (ignoring raw inputs because we capture them on blur)
      document.addEventListener('click', (e) => {
        const target = e.target;
        console.log("Click event intercepted by recorder:", target.tagName, target.className);
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          return;
        }
        const desc = getElementDescription(target);
        console.log("Reporting click action for description:", desc);
        window.reportMidsceneAction('Click on the ' + desc);
      }, true);

      // Record input values when users finish typing and leave the field
      document.addEventListener('blur', (e) => {
        const target = e.target;
        console.log("Blur event intercepted by recorder:", target.tagName);
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
          const inputEl = target;
          const desc = getElementDescription(inputEl);
          const value = inputEl.value;
          console.log("Reporting input action for value:", value, "and description:", desc);
          if (value) {
            window.reportMidsceneAction("Type '" + value + "' into the " + desc);
          }
        }
      }, true);
    })();
  `);

  // Navigate to Booking.com
  console.log('Navigating to Booking.com...');
  await page.goto(initialUrl, { waitUntil: 'domcontentloaded' });
  
  // Wait a few seconds for the page to load initial components
  await page.waitForTimeout(5000);

  // 1. Check and dismiss Cookie Consent banner if it appears
  console.log('Checking for cookie banner...');
  try {
    const cookieButton = page.locator('button:has-text("Accept"), button:has-text("Decline"), button:has-text("Accept cookies"), #onetrust-accept-btn-handler');
    if (await cookieButton.isVisible()) {
      console.log('Dismissing cookie banner...');
      await cookieButton.click();
      await page.waitForTimeout(2000);
    }
  } catch (e) {
    console.log('No cookie banner found or click failed, moving on.');
  }

  // 1.5. Check and dismiss Sign-in modal overlay if it appears
  console.log('Checking for sign-in overlay promo modal...');
  try {
    const dismissSignInButton = page.locator('button[aria-label*="Dismiss sign-in info"], button[aria-label*="Close sign-in"], button[aria-label*="dismiss"], button[class*="close"]');
    if (await dismissSignInButton.isVisible()) {
      console.log('Dismissing sign-in promo modal...');
      await dismissSignInButton.click();
      await page.waitForTimeout(2000);
    }
  } catch (e) {
    console.log('No sign-in promo modal found or click failed, moving on.');
  }

  // 2. Click the search input field
  console.log('Clicking search input box...');
  try {
    const searchInput = page.locator('input[name="ss"], input[placeholder*="Where"], input[aria-label*="Where"]');
    await searchInput.click({ force: true });
    await page.waitForTimeout(2000);

    // 3. Type "Singapore"
    console.log('Typing destination...');
    await searchInput.fill('Singapore');
    await page.waitForTimeout(2000);
    
    // Trigger blur manually to make sure the recorder captures the input
    await searchInput.evaluate(el => (el as HTMLInputElement).blur());
    await page.waitForTimeout(2000);

    // 4. Click the search button
    console.log('Clicking Search button...');
    const searchButton = page.locator('button[type="submit"], button:has-text("Search")');
    await searchButton.click();
    await page.waitForTimeout(5000);
    
  } catch (err: any) {
    console.error('❌ Simulation Error:', err.message);
  }

  console.log('\n🛑 Simulation finished. Closing browser.');
  await browser.close();
  console.log('\n✨ Done! Review TC-00003.ts to see the recorded steps.');
})();
