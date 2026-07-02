import fs from 'fs';
import path from 'path';

export class DataLoader {
  static loadTestCaseData(country: string, feature: string, testId: string, env: string) {
    const filePath = path.resolve(__dirname, `../testdata/cases/${country}/${feature}/${testId}.json`);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Test case data file not found: ${filePath}`);
    }
    const rawData = fs.readFileSync(filePath, 'utf-8');
    const parsedData = JSON.parse(rawData);
    
    // Auto-select credentials based on environment (sit/uat)
    if (parsedData.user_name && parsedData.user_name[env]) {
        parsedData.currentUser = parsedData.user_name[env];
        parsedData.currentPassword = parsedData.password[env];
    }
    
    return parsedData;
  }
}
