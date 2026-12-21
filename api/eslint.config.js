const js = require('@eslint/js');
const tsParser = require('@typescript-eslint/parser');

module.exports = [
  { ignores: ['dist', 'src/generated'] },
  js.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: { parser: tsParser, parserOptions: { ecmaVersion: 2022, sourceType: 'module' }, globals: { process: 'readonly' } },
    rules: { 'no-unused-vars': 'off' },
  },
];
