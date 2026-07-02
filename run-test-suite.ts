import 'dotenv/config';
import { TestOrchestrator } from './lib/TestRunner';

// Example: tsx run-test-suite.ts DEMOQA web sit
const args = process.argv.slice(2);
const country = (args[0] || 'DEMOQA') as any;
const platform = (args[1] || 'web') as 'web' | 'android' | 'ios' | 'api';
process.env.TEST_ENV = args[2] || 'sit';

(async () => {
  try {
    const success = await TestOrchestrator.runSuite(country, platform);
    if (!success) {
      console.error("Test suite execution completed with failures.");
      process.exit(1);
    }
    console.log("All tests completed successfully.");
  } catch (err) {
    console.error("Test suite execution failed:", err);
    process.exit(1);
  }
})();
