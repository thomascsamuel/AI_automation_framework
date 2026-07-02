import fs from 'fs';
import path from 'path';

export class Logger {
  private static logStream: fs.WriteStream | null = null;
  private static originalConsoleLog = console.log;
  private static originalConsoleError = console.error;

  static init() {
    const testCase = process.env.TEST_CASE_NAME || 'unknown_test';
    const logDir = path.resolve(__dirname, '../artifacts/logs');
    
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logPath = path.join(logDir, `${testCase}.log`);
    this.logStream = fs.createWriteStream(logPath, { flags: 'a' });

    // Patch console.log
    console.log = (...args: any[]) => {
      this.originalConsoleLog(...args);
      if (this.logStream) {
        this.logStream.write(`[INFO] ${new Date().toISOString()} - ${args.join(' ')}\n`);
      }
    };

    // Patch console.error
    console.error = (...args: any[]) => {
      this.originalConsoleError(...args);
      if (this.logStream) {
        this.logStream.write(`[ERROR] ${new Date().toISOString()} - ${args.join(' ')}\n`);
      }
    };
    
    console.log(`Logger initialized. Logging to ${logPath}`);
  }

  static end() {
    if (this.logStream) {
      this.logStream.end();
      this.logStream = null;
    }
    console.log = this.originalConsoleLog;
    console.error = this.originalConsoleError;
  }
}
