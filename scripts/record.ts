import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

// Usage check
const targetFile = process.argv[2];
const initialUrl = process.argv[3] || 'https://the-internet.herokuapp.com/login';

if (!targetFile) {
  console.log('\n❌ Error: Please specify a target test file to record into.');
  console.log('Usage: npx tsx scripts/record.ts <path_to_test_file.ts> [initial_url]');
  console.log('Example: npx tsx scripts/record.ts test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts\n');
  process.exit(1);
}

const resolvedPath = path.resolve(process.cwd(), targetFile);

// Ensure the directory exists
const targetDir = path.dirname(resolvedPath);
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

// 1. Initialize or prepare the file with a marker comment
const MARKER = '// [[RECORDED_ACTIONS]]';

if (!fs.existsSync(resolvedPath)) {
  console.log(`\n📄 Creating new test file: ${targetFile}`);
  const template = `import { runWebTest } from '../../../lib/test_runner';
import { LoginHelper } from '../../../lib/LoginHelper';

runWebTest(async ({ agent }) => {
  // [[RECORDED_ACTIONS]]
});
`;
  fs.writeFileSync(resolvedPath, template, 'utf-8');
} else {
  let content = fs.readFileSync(resolvedPath, 'utf-8');
  if (!content.includes(MARKER)) {
    console.log(`\n⚠️  Warning: Target file doesn't have the marker "${MARKER}".`);
    console.log(`We will insert it before the closing test block.`);
    
    // Look for the last closing brace and insert the marker
    const lastBraceIndex = content.lastIndexOf('});');
    if (lastBraceIndex !== -1) {
      content = content.substring(0, lastBraceIndex) + `  ${MARKER}\n` + content.substring(lastBraceIndex);
      fs.writeFileSync(resolvedPath, content, 'utf-8');
    } else {
      console.log('❌ Error: Could not determine where to insert actions in this file.');
      process.exit(1);
    }
  }
}

(async () => {
  console.log(`\n🚀 Launching recorder for target page: ${initialUrl}`);
  console.log(`✍️  Actions will be written live to: ${targetFile}`);
  console.log(`Press Ctrl+C in the terminal to finish recording.\n`);

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Expose function to receive actions from the browser context
  await page.exposeFunction('reportMidsceneAction', (actionText: string) => {
    // Read the current file content
    let content = fs.readFileSync(resolvedPath, 'utf-8');
    
    if (content.includes(MARKER)) {
      const indentation = '  ';
      const actionCode = `${indentation}await agent.aiAct("${actionText}");\n${indentation}${MARKER}`;
      content = content.replace(MARKER, actionCode);
      fs.writeFileSync(resolvedPath, content, 'utf-8');
      console.log(`✅ Recorded: await agent.aiAct("${actionText}");`);
    } else {
      console.log(`⚠️  Could not write action: Marker not found in file.`);
    }
  });

  // Listen for console messages and page errors in browser
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`[Browser Console Error] ${msg.text()}`);
    }
  });
  page.on('pageerror', err => {
    console.error(`[Browser Page Error] ${err.message}`);
  });

  // Inject recorder logic on page loads (Plain JS string to avoid tsx/esbuild transpilation issues like '__name is not defined')
  await page.addInitScript(`
    (() => {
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
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          return;
        }
        const desc = getElementDescription(target);
        window.reportMidsceneAction('Click on the ' + desc);
      }, true);

      // Record input values when users finish typing and leave the field
      document.addEventListener('blur', (e) => {
        const target = e.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
          const inputEl = target;
          const desc = getElementDescription(inputEl);
          const value = inputEl.value;
          if (value) {
            window.reportMidsceneAction("Type '" + value + "' into the " + desc);
          }
        }
      }, true);
    })();
  `);

  // Keep process alive until browser is closed
  page.on('close', () => {
    console.log('\n🛑 Browser closed. Recording finished.');
    process.exit(0);
  });

  page.on('load', () => {
    console.log(`ℹ️  Page loaded! You can now start interacting with the browser...`);
  });

  try {
    // Navigate with a fast DOMContentLoaded trigger to avoid hanging on tracker pixels/ads
    await page.goto(initialUrl, { waitUntil: 'domcontentloaded' });
  } catch (err: any) {
    console.log(`⚠️  Warning: Navigation did not fully complete: ${err.message}`);
    console.log(`Starting recorder anyway. If the page is visible, you can interact with it.`);
  }
})();
