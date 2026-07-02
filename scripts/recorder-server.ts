import http from 'http';
import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';
import dotenv from 'dotenv';

// BUG-7 FIX: Graceful error if @napi-rs/canvas isn't installed
let createCanvas: any, loadImage: any;
try {
  const canvasLib = require('@napi-rs/canvas');
  createCanvas = canvasLib.createCanvas;
  loadImage = canvasLib.loadImage;
} catch (e) {
  console.error('\n❌ @napi-rs/canvas failed to load.');
  console.error('   Run: npm install @napi-rs/canvas');
  console.error('   Error:', (e as Error).message);
  process.exit(1);
}

// Load environment variables from .env file
dotenv.config();

const PORT = 9876;
const targetFile = process.argv[2];

if (!targetFile) {
  console.log('\n❌ Error: Please specify a target test file to record into.');
  console.log('Usage: npx tsx scripts/recorder-server.ts <path_to_test_file.ts>');
  console.log('Example: npx tsx scripts/recorder-server.ts test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts\n');
  process.exit(1);
}

const resolvedPath = path.resolve(process.cwd(), targetFile);

// Ensure the directory exists
const targetDir = path.dirname(resolvedPath);
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

// Initialize or prepare the file with a marker comment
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

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.MIDSCENE_MODEL_API_KEY || process.env.OPENAI_API_KEY,
  baseURL: process.env.MIDSCENE_MODEL_BASE_URL || 'https://api.openai.com/v1',
  timeout: 15000, // EC-04 FIX: 15-second timeout on all API calls
});

// EC-02 FIX: Delete stale page_context.md from previous sessions
const contextPath = path.join(process.cwd(), 'page_context.md');
if (fs.existsSync(contextPath)) {
  fs.unlinkSync(contextPath);
  console.log('🧹 Cleared stale page_context.md from previous session');
}

// EC-03: Track whether page context is ready
let pageContextReady = false;

// FIX-2: Server-side deduplication — track recent actions to prevent duplicates
const recentActions: { method: string; description: string; time: number }[] = [];
const DEDUP_WINDOW_MS = 5000; // 5 seconds
const DEDUP_SIMILARITY_THRESHOLD = 0.7; // 70% word overlap = duplicate

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/^(the|a|an)\s+/i, '').replace(/\s+/g, ' ').trim();
}

function wordOverlap(a: string, b: string): number {
  const wordsA = new Set(normalizeText(a).split(' '));
  const wordsB = new Set(normalizeText(b).split(' '));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let overlap = 0;
  for (const w of wordsA) { if (wordsB.has(w)) overlap++; }
  return overlap / Math.max(wordsA.size, wordsB.size);
}

function isDuplicate(method: string, description: string): boolean {
  const now = Date.now();
  while (recentActions.length > 0 && now - recentActions[0].time > DEDUP_WINDOW_MS) {
    recentActions.shift();
  }
  for (const recent of recentActions) {
    if (recent.method === method && wordOverlap(recent.description, description) >= DEDUP_SIMILARITY_THRESHOLD) {
      return true;
    }
  }
  return false;
}

function recordAction(method: string, description: string) {
  recentActions.push({ method, description, time: Date.now() });
  if (recentActions.length > 5) recentActions.shift();
}

let actionQueue: Promise<void> = Promise.resolve();
function enqueueAction(task: () => Promise<void>) {
  actionQueue = actionQueue.then(task).catch(err => {
    console.error('❌ Error processing queued action:', err);
  });
}

// Create HTTP server
const server = http.createServer((req, res) => {
  // BUG-02: Set a generous timeout for large screenshot payloads
  req.setTimeout(30000); // 30 seconds
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Content-Length');

  // Handle preflight Options request
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // GET /info
  if (req.method === 'GET' && req.url === '/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ targetFile }));
    return;
  }

  // POST /ai-context
  if (req.method === 'POST' && req.url === '/ai-context') {
    const MAX_BODY_SIZE = 50 * 1024 * 1024;
    let body = '';
    let aborted = false;
    req.on('data', chunk => {
      if (aborted) return;
      body += chunk.toString();
      if (body.length > MAX_BODY_SIZE) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (aborted) return;
      try {
        const { screenshot } = JSON.parse(body);
        if (!screenshot) {
          res.writeHead(400);
          res.end(JSON.stringify({ success: false }));
          return;
        }
        
        console.log(`\n🗺️  Visual Page Object Model generation started...`);
        
        let extraBody = {};
        try {
          if (process.env.MIDSCENE_MODEL_EXTRA_BODY_JSON) {
            extraBody = JSON.parse(process.env.MIDSCENE_MODEL_EXTRA_BODY_JSON);
          }
        } catch (e) {}

        const response = await openai.chat.completions.create({
          model: process.env.MIDSCENE_MODEL_NAME || "qwen-vl-plus",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: "Analyze this application interface visually. Identify the main purpose of the page and list all visible interactive elements (input fields, buttons, dropdowns, checkboxes). Format your response as a concise Markdown list." },
                { type: "image_url", image_url: { url: screenshot } }
              ]
            }
          ],
          ...(extraBody.models ? { models: extraBody.models } : {}),
          ...(extraBody.route ? { route: extraBody.route } : {}),
          ...(extraBody.transforms ? { transforms: extraBody.transforms } : {}),
        } as any);
        
        if (!response || !response.choices || response.choices.length === 0) {
          throw new Error("Invalid response from API: " + JSON.stringify(response));
        }

        const contextMarkdown = response.choices[0].message?.content || "";
        fs.writeFileSync(path.join(process.cwd(), 'page_context.md'), contextMarkdown);
        pageContextReady = true; // EC-03: Signal that context is available
        console.log(`✅  Visual Page Context mapped and saved to page_context.md`);
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (e) {
        console.error("Context Error:", e.message);
        res.writeHead(500);
        res.end(JSON.stringify({ success: false }));
      }
    });
    return;
  }


  // POST /ai-record
  if (req.method === 'POST' && req.url === '/ai-record') {
    // BUG-4 FIX: Body size limit (50MB) to prevent crashes on ultra-high-res displays
    const MAX_BODY_SIZE = 50 * 1024 * 1024;
    let body = '';
    let aborted = false;
    req.on('data', chunk => {
      if (aborted) return;
      body += chunk.toString();
      if (body.length > MAX_BODY_SIZE) {
        aborted = true;
        console.error('❌ Screenshot payload too large (' + Math.round(body.length / 1024 / 1024) + 'MB)');
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (aborted) return;
      try {
        const data = JSON.parse(body);
        const { beforeScreenshot, afterScreenshot, x, y, viewportWidth, viewportHeight } = data;

        if (!beforeScreenshot || !afterScreenshot) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Missing before or after screenshot data' }));
          return;
        }
        
        // Respond immediately to free up the client
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, status: 'queued' }));

        enqueueAction(async () => {
          const vw = viewportWidth || 1920;
          const vh = viewportHeight || 1080;
          console.log(`\n👁️  AI Visual Diff activated: Analyzing interaction at (${Math.round(x)}, ${Math.round(y)}) on ${vw}×${vh} viewport...`);

        let extraBody = {};
        try {
          if (process.env.MIDSCENE_MODEL_EXTRA_BODY_JSON) {
            extraBody = JSON.parse(process.env.MIDSCENE_MODEL_EXTRA_BODY_JSON);
          }
        } catch (e) {}

        const baseRules = `You are an expert Visual UI QA Assistant. I am providing you with two screenshots of a web application:
1. "Before Interaction": The state of the screen exactly where the user clicked, with a RED CROSSHAIR and YELLOW BAND indicating the exact coordinates.
2. "After Interaction": The state of the screen immediately after the user interacted.

Your task is to compare these two images to deduce TWO things:
A) The Name of the Element (from the Before image): Locate the RED CROSSHAIR. Look at the labels inside the YELLOW BAND. What is this element called? (e.g. "the First Name text field", "the Sports checkbox", "the Submit button").
B) The Action Performed (by comparing Before to After): Look at the exact same location in the After image. What changed?
   - Did text appear? (e.g. action: "typed 'Thomas'")
   - Did a checkbox become checked? (e.g. action: "checked")
   - Did a dropdown open or close? (e.g. action: "clicked dropdown")
   - If nothing visibly changed, assume it was a click (e.g. action: "clicked")

CRITICAL: You MUST respond in pure JSON format exactly like this, with NO markdown code blocks and NO other text:
{
  "elementName": "the [Name] [type]",
  "action": "typed 'text'" or "clicked" or "checked" or "selected 'option'"
}`;

        let rawContent = "";
        const fallbackModels = [
          process.env.MIDSCENE_MODEL_NAME || "nvidia/nemotron-nano-12b-v2-vl:free",
          "nex-agi/nex-n2-pro:free",
          "google/gemma-4-26b-a4b-it:free"
        ];

        for (let retry = 0; retry < 3; retry++) {
          try {
            const activeModel = fallbackModels[retry % fallbackModels.length];
            const response = await openai.chat.completions.create({
              model: activeModel,
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: baseRules },
                    { type: "image_url", image_url: { url: beforeScreenshot } },
                    { type: "image_url", image_url: { url: afterScreenshot } }
                  ]
                }
              ],
              response_format: { type: "json_object" },
              max_tokens: 500,
              ...(extraBody.models ? { models: extraBody.models } : {}),
              ...(extraBody.route ? { route: extraBody.route } : {}),
              ...(extraBody.transforms ? { transforms: extraBody.transforms } : {}),
            } as any);

            rawContent = response?.choices?.[0]?.message?.content || "";
            if (rawContent && rawContent.includes("{")) {
              break; // Success
            }
            console.log(`⚠️ AI (${activeModel}) returned empty or invalid response, retrying (${retry+1}/3)...`);
          } catch (apiErr) {
            console.log(`⚠️ AI (${activeModel}) API Error, retrying (${retry+1}/3)...`, (apiErr as any).message);
          }
        }

        if (!rawContent || !rawContent.includes("{")) {
          console.error("❌ AI failed to return valid JSON after 3 retries, skipping");
          return;
        }
        
        let parsed;
        try {
           parsed = JSON.parse(rawContent.replace(/```json/g, '').replace(/```/g, '').trim());
        } catch(e) {
           console.error("⚠️ AI failed to return JSON:", rawContent);
           parsed = { elementName: "unknown element", action: "clicked" };
        }

        let cleanDescription = parsed.elementName || "unknown element";
        const sentences = cleanDescription.split('. ');
        cleanDescription = sentences[0] + (sentences.length > 1 ? '.' : '');
        if (cleanDescription.length > 80) cleanDescription = cleanDescription.substring(0, 80).trim() + "...";

        // Determine action based on Visual Diff parsing
        let finalAction = 'tap';
        let typedValue = null;
        
        const actStr = (parsed.action || "").toLowerCase();
        if (actStr.includes('typed') || actStr.includes('entered')) {
           finalAction = 'input';
           // Extract text in quotes, e.g. typed 'Thomas'
           const match = actStr.match(/['"](.*?)['"]/);
           typedValue = match ? match[1] : actStr.replace(/typed|entered/g, '').trim();
        }

        // BUG-04: Escape quotes, backslashes, and newlines in AI response to prevent syntax errors
        const safeDescription = cleanDescription
          .replace(/\\/g, '\\\\')
          .replace(/"/g, "'")
          .replace(/\n/g, ' ')
          .replace(/\r/g, '');

        let methodCall = '';
        let logIcon = '🤖';
        let methodName = 'aiTap';

        if (finalAction === 'input' && typedValue != null) {
          const safeValue = String(typedValue)
            .replace(/\\/g, '\\\\')
            .replace(/"/g, "'")
            .replace(/\n/g, ' ')
            .replace(/\r/g, '');
          methodCall = `agent.aiInput("${safeDescription}", { value: "${safeValue}" })`;
          logIcon = '⌨️';
          methodName = 'aiInput';
        } else {
          methodCall = `agent.aiTap("${safeDescription}")`;
        }

        // FIX-2: Check for duplicate before writing
        if (isDuplicate(methodName, safeDescription, typedValue)) {
          console.log(`⏭️  Skipped duplicate: ${methodCall}`);
          return;
        }
        
        let content = fs.readFileSync(resolvedPath, 'utf-8');
        if (content.includes(MARKER)) {
          const indentation = '  ';
          const actionCode = `${indentation}await ${methodCall};\n${indentation}${MARKER}`;
          content = content.replace(MARKER, actionCode);
          fs.writeFileSync(resolvedPath, content, 'utf-8');
          recordAction(methodName, safeDescription); // FIX-2: Track this action
          console.log(`${logIcon} AI Visual Diff Recorded: await ${methodCall};`);
        }
      });
      } catch (e) {
        console.error("Payload Parse Error:", e);
        res.writeHead(400);
        res.end(JSON.stringify({ error: "Invalid JSON" }));
      }
    });
    return;
  }

  // POST /record
  if (req.method === 'POST' && req.url === '/record') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const action = data.action;
        const actionType = data.actionType || 'act';
        const extraData = data.extraData || {};

        if (!action) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Missing action text' }));
          return;
        }

        // Respond immediately
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));

        enqueueAction(async () => {
          // BUG-04: Escape quotes to prevent syntax errors
          const safeAction = action.replace(/"/g, '\\"');
          
          let content = fs.readFileSync(resolvedPath, 'utf-8');

          if (content.includes(MARKER)) {
            const indentation = '  ';
            let methodCall = '';
            let logLabel = '';

           switch (actionType) {
            case 'assert':
              methodCall = `agent.aiAssert("${safeAction}")`;
              logLabel = '🔍 Assert';
              break;
            case 'waitFor':
              methodCall = `agent.aiWaitFor("${safeAction}")`;
              logLabel = '⏳ Wait For';
              break;
            case 'tap':
              methodCall = `agent.aiTap("${safeAction}")`;
              logLabel = '🖱️ Tap';
              break;
            case 'input':
              const safeValue = String(extraData.value || '').replace(/"/g, '\\"');
              methodCall = `agent.aiInput("${safeAction}", { value: "${safeValue}" })`;
              logLabel = '⌨️ Input';
              break;
            case 'scroll':
              methodCall = `agent.aiScroll(null, { direction: "${extraData.direction}", distance: ${extraData.distance} })`;
              logLabel = '📜 Scroll';
              break;
            case 'keyboardPress':
              methodCall = `agent.aiKeyboardPress("${safeAction}", { keyName: "${safeAction}" })`;
              logLabel = '⌨️ Key';
              break;
            default: // act
              methodCall = `agent.aiAct("${safeAction}")`;
              logLabel = '✅ Act';
              break;
          }

          const actionCode = `${indentation}await ${methodCall};\n${indentation}${MARKER}`;
          content = content.replace(MARKER, actionCode);
          fs.writeFileSync(resolvedPath, content, 'utf-8');
          console.log(`${logLabel} Recorded: await ${methodCall};`);
        }
      });
      } catch (e) {
        console.error("Payload Parse Error:", e);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: "Invalid JSON" }));
      }
    });
    return;
  }

  // Route not found
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use.`);
    console.error(`   Run: lsof -ti:${PORT} | xargs kill -9`);
    console.error(`   Then try again.\n`);
  } else {
    console.error('\n❌ Server error:', err.message);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`\n🚀 Local Sync Server running at http://localhost:${PORT}`);
  console.log(`✍️  Recorded actions will be written live to: ${targetFile}\n`);
});
