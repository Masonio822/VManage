// ESLint setup. Tools expect this file to be plain JavaScript, so it's the one
// spot where we don't use TypeScript.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist', 'dist-electron', 'build-output', 'releases', 'node_modules', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  // Turn off style rules that Prettier already handles, so the two never fight.
  prettier,
);
