import { spawn } from 'child_process';
import path from 'path';
import { testSuites } from '../config/test-suites.config';
import { TestResultStore } from './TestResultStore';
import { ReportGenerator } from './ReportGenerator';

export class TestOrchestrator {
  static async runSuite(country: keyof typeof testSuites, platform: 'web' | 'android' | 'ios' | 'api'): Promise<boolean> {
    const suite = (testSuites[country] as any)[platform];
    if (!suite) throw new Error(`Suite not found for ${country} - ${platform}`);

    let allPassed = true;

    for (const folder of suite.folders) {
      // For simplicity, running serially. You can implement Promise.all for parallel.
      for (const testCase of folder.cases) {
        try {
          await this.spawnTest(testCase.file, country, platform);
        } catch (err) {
          console.error(`Test ${testCase.file} reported failure.`);
          allPassed = false;
        }
      }
    }
    
    // Generate Final Report
    ReportGenerator.generate();

    return allPassed;
  }

  private static spawnTest(file: string, country: string, platform: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const absolutePath = path.resolve(__dirname, '..', file);
      
      console.log(`\n>>> Spawning Test: ${file}`);
      
      const tsxPath = path.resolve(__dirname, '../node_modules/.bin/tsx');
      const child = spawn(tsxPath, [absolutePath], {
        stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
        env: {
          ...process.env,
          TEST_COUNTRY: country,
          TEST_PLATFORM: platform,
          TEST_CASE_NAME: path.basename(file, '.ts'),
          TEST_FEATURE: path.basename(path.dirname(file))
        }
      });

      child.on('message', (msg: any) => {
        if (msg.type === 'TEST_RESULT') {
          TestResultStore.addResult({
            file,
            country,
            platform,
            status: msg.status,
            error: msg.error,
            durationMs: msg.durationMs
          });
        }
      });

      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Test ${file} failed with exit code ${code}`));
      });
    });
  }
}
