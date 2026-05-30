/** @type {import('@cucumber/cucumber/api').IConfiguration} */
export default {
  paths: ['tests/features/**/*.feature'],
  import: ['tests/features/steps/**/*.ts', 'tests/features/support/**/*.ts'],
  format: ['progress-bar', 'summary'],
  formatOptions: { snippetInterface: 'async-await' },
};
