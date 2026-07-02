export interface TestResult {
  file: string;
  country: string;
  platform: string;
  status: 'pass' | 'fail';
  error?: string;
  durationMs: number;
}

export class TestResultStore {
  private static results: TestResult[] = [];

  static addResult(result: TestResult) {
    this.results.push(result);
  }

  static getResults(): TestResult[] {
    return this.results;
  }

  static getSummary() {
    const passed = this.results.filter(r => r.status === 'pass').length;
    const failed = this.results.filter(r => r.status === 'fail').length;
    return {
      total: this.results.length,
      passed,
      failed
    };
  }
}
