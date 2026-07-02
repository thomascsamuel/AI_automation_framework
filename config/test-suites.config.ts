export const testSuites = {
  DEMOQA: {
    web: {
      platform: 'web',
      foldersParallel: false,
      folders: [
        {
          folder: 'test_cases_web/DEMOQA/practice_form_feature',
          parallel: false,
          cases: [
            { file: 'test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts' }
          ]
        }
      ]
    }
  }
};
