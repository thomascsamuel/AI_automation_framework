import fs from 'fs';
import path from 'path';
import { TestResultStore } from './TestResultStore';

export class ReportGenerator {
  static generate() {
    const results = TestResultStore.getResults();
    const summary = TestResultStore.getSummary();
    
    const reportDir = path.resolve(__dirname, '../reports');
    if (!fs.existsSync(reportDir)) {
      fs.mkdirSync(reportDir, { recursive: true });
    }

    const reportFile = path.join(reportDir, `execution_summary_${Date.now()}.json`);
    
    const reportData = {
      timestamp: new Date().toISOString(),
      summary,
      results
    };

    fs.writeFileSync(reportFile, JSON.stringify(reportData, null, 2));
    
    console.log('\n=======================================');
    console.log('       TEST EXECUTION SUMMARY');
    console.log('=======================================');
    console.log(`Total:  ${summary.total}`);
    console.log(`Passed: ${summary.passed} ✅`);
    console.log(`Failed: ${summary.failed} ❌`);
    console.log('=======================================');
    console.log(`Detailed report saved to: ${reportFile}`);
  }
}
