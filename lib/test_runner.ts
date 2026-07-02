import { Logger } from './logger';
import { initGlobalTestEnv } from './global_test_env';
import { initApiTestEnv } from './api_test_env';
import { initMobileTest } from './mobile_test_init';

// Wraps the test function, manages initialization and teardown, and handles process exit codes
export const runWebTest = async (testFn: (env: any) => Promise<void>) => {
  Logger.init();
  const startTime = Date.now();
  let envResources: any = null;
  try {
    console.log(`[TEST START] Running web test...`);
    envResources = await initGlobalTestEnv();
    await testFn(envResources);
    const durationMs = Date.now() - startTime;
    console.log(`[TEST PASS] Execution successful. (${durationMs}ms)`);
    Logger.end();
    if (process.send) {
      process.send({ type: 'TEST_RESULT', status: 'pass', durationMs }, () => {
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  } catch (error: any) {
    const durationMs = Date.now() - startTime;
    console.error(`[TEST FAIL] Execution failed:`, error);
    Logger.end();
    if (process.send) {
      process.send({ type: 'TEST_RESULT', status: 'fail', error: error.message, durationMs }, () => {
        process.exit(1);
      });
    } else {
      process.exit(1);
    }
  } finally {
    if (envResources && envResources.browser) {
      console.log("Cleaning up Playwright browser...");
      try {
        await envResources.browser.close();
      } catch (err) {
        console.error("Failed to close Playwright browser:", err);
      }
    }
  }
};

export const runApiTest = async (testFn: (env: any) => Promise<void>) => {
  Logger.init();
  const startTime = Date.now();
  let envResources: any = null;
  try {
    console.log(`[TEST START] Running API test...`);
    envResources = await initApiTestEnv();
    await testFn(envResources);
    const durationMs = Date.now() - startTime;
    console.log(`[TEST PASS] Execution successful. (${durationMs}ms)`);
    Logger.end();
    if (process.send) {
      process.send({ type: 'TEST_RESULT', status: 'pass', durationMs }, () => {
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  } catch (error: any) {
    const durationMs = Date.now() - startTime;
    console.error(`[TEST FAIL] Execution failed:`, error.response?.data || error.message);
    Logger.end();
    if (process.send) {
      process.send({ type: 'TEST_RESULT', status: 'fail', error: error.response?.data?.message || error.message, durationMs }, () => {
        process.exit(1);
      });
    } else {
      process.exit(1);
    }
  } finally {
    if (envResources && envResources.apiAgent) {
      console.log("Cleaning up API context...");
      try {
        await envResources.apiAgent.dispose();
      } catch (err) {
        console.error("Failed to dispose API context:", err);
      }
    }
  }
};

export const runMobileTest = async (testFn: (env: any) => Promise<void>) => {
  Logger.init();
  const startTime = Date.now();
  let envResources: any = null;
  try {
    console.log(`[TEST START] Running Mobile test...`);
    envResources = await initMobileTest();
    await testFn(envResources);
    const durationMs = Date.now() - startTime;
    console.log(`[TEST PASS] Execution successful. (${durationMs}ms)`);
    Logger.end();
    if (process.send) {
      process.send({ type: 'TEST_RESULT', status: 'pass', durationMs }, () => {
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  } catch (error: any) {
    const durationMs = Date.now() - startTime;
    console.error(`[TEST FAIL] Execution failed:`, error);
    Logger.end();
    if (process.send) {
      process.send({ type: 'TEST_RESULT', status: 'fail', error: error.message, durationMs }, () => {
        process.exit(1);
      });
    } else {
      process.exit(1);
    }
  } finally {
    if (envResources && envResources.driver) {
      console.log("Cleaning up Mobile driver session...");
      try {
        await envResources.driver.deleteSession();
      } catch (err) {
        console.error("Failed to delete Mobile driver session:", err);
      }
    }
  }
};
