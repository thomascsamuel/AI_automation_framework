import { remote } from 'webdriverio';
import { AndroidAgent } from '@midscene/android';
import { DataLoader } from './DataLoader';
import { wrapAgentWithRetry } from './MidsceneRetryHelper';

export const initMobileTest = async () => {
  const env = process.env.TEST_ENV || 'sit';
  const testCountry = process.env.TEST_COUNTRY || 'DEMOQA';
  const feature = process.env.TEST_FEATURE || 'default_feature';
  const testCaseName = process.env.TEST_CASE_NAME || 'default_case';
  const platform = process.env.TEST_PLATFORM || 'android';

  let capabilities: any = {
    isRealMobile: true,
    user: process.env.LT_USERNAME,
    accessKey: process.env.LT_ACCESS_KEY,
  };

  if (platform === 'android') {
    capabilities = {
      ...capabilities,
      platformName: "android",
      deviceName: "Pixel 7", // Example Android
      platformVersion: "13.0",
      app: "lt://APP_ANDROID_123",
    };
  } else if (platform === 'ios') {
    capabilities = {
      ...capabilities,
      platformName: "ios",
      deviceName: "iPhone 15", // Example iOS
      platformVersion: "17.0",
      app: "lt://APP_IOS_456",
    };
  }

  const target = process.env.TEST_TARGET || 'local';
  const wdioOptions: any = { capabilities };

  if (target === 'lambdatest') {
    wdioOptions.protocol = "https";
    wdioOptions.hostname = "mobile-hub.lambdatest.com";
    wdioOptions.port = 443;
    wdioOptions.path = "/wd/hub";
  } else {
    // Local Appium Server
    wdioOptions.hostname = "127.0.0.1";
    wdioOptions.port = 4723;
  }

  let driver: any = null;

  try {
    // Connect Appium
    driver = await remote(wdioOptions);

    // Initialize Midscene Agent & wrap with retry logic
    const agent = wrapAgentWithRetry(new AndroidAgent(driver as any));

    // Load Test Data
    const testData = DataLoader.loadTestCaseData(testCountry, feature, testCaseName, env);

    return { agent, testData, env, driver, platform };
  } catch (error) {
    if (driver) {
      console.log("Mobile initialization failed. Deleting driver session to prevent session leakage...");
      try {
        await driver.deleteSession();
      } catch (closeError) {
        console.error("Failed to delete mobile session during fail-safe teardown:", closeError);
      }
    }
    throw error;
  }
};
