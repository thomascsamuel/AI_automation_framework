import fs from 'fs';
import path from 'path';

export class CountryConfig {
  private static configCache: Record<string, any> = {};

  static getUrl(countryCode: string, env: string): string {
    if (!this.configCache[countryCode]) {
      const filePath = path.resolve(__dirname, `../testdata/countries/${countryCode}.json`);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Country config file not found: ${filePath}`);
      }
      const rawData = fs.readFileSync(filePath, 'utf-8');
      this.configCache[countryCode] = JSON.parse(rawData);
    }

    const config = this.configCache[countryCode];
    if (!config.url || !config.url[env]) {
      throw new Error(`URL for env '${env}' not found in country config '${countryCode}'`);
    }

    return config.url[env];
  }
}
