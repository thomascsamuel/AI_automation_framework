import 'dotenv/config';
import { request, APIRequestContext } from 'playwright';
import { DataLoader } from './DataLoader';
import { CountryConfig } from './CountryConfig';

export const initApiTestEnv = async () => {
  const env = process.env.TEST_ENV || 'sit';
  const testCountry = process.env.TEST_COUNTRY || 'DEMOQA';
  const feature = process.env.TEST_FEATURE || 'default_feature';
  const testCaseName = process.env.TEST_CASE_NAME || 'default_case';

  // 1. Get Base URL
  const baseUrl = CountryConfig.getUrl(testCountry, env);

  // 2. Create Playwright API Request Context
  const apiAgent: APIRequestContext = await request.newContext({
    baseURL: baseUrl,
    extraHTTPHeaders: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }
  });

  // 3. Load Test Data
  const testData = DataLoader.loadTestCaseData(testCountry, feature, testCaseName, env);

  return { apiAgent, testData, env, baseUrl };
};
