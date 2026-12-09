import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'out/', 'node_modules/'] },
  js.configs.recommended,
  // Not on the JS service: the TypeScript parser would accept syntax newer than ES5.
  ...tseslint.configs.recommended.map((c) => ({ ...c, ignores: ['service/**'] })),
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // The JS service runs on the TV's Node: v0.12.2 on webOS 4, so ES5 only (T-016).
    files: ['service/**/*.js'],
    languageOptions: { ecmaVersion: 5, sourceType: 'commonjs', globals: globals.node },
  },
  prettier,
);
