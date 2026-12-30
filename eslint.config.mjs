import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '.alma-snapshots/**',
      '.m0-core-backup'
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: [
      'packages/core/**/*.ts',
      'packages/parser/**/*.ts',
      'packages/runtime/**/*.ts',
      'kits/*/src/contract.ts',
      'kits/function-plot/src/expression.ts',
      'kits/function-plot/src/plot.ts',
      'presets/contract/src/**/*.ts'
    ],
    languageOptions: {
      globals: globals.es2023
    }
  },
  {
    files: [
      'packages/react/**/*.ts',
      'packages/vue/**/*.ts',
      'kits/*/src/{view,canvas,adapter,drawing,overlay,projections,providers,leaflet,index,react,react-canvas}.ts',
      'presets/*/**/*.{ts,tsx}',
      'playground/**/*.{ts,tsx}'
    ],
    ignores: ['presets/contract/**'],
    languageOptions: {
      globals: {
        ...globals.es2023,
        ...globals.browser
      }
    }
  },
  {
    files: [
      'packages/compiler/**/*.ts',
      'tests/**/*.ts',
      'playground/shared/server.ts',
      'playground/shared/fixture.ts',
      'playground/vite.config.ts',
      '*.{mjs,js,ts}'
    ],
    languageOptions: {
      globals: {
        ...globals.es2023,
        ...globals.browser,
        ...globals.node
      }
    }
  },
  {
    files: ['**/*.{ts,tsx,mts,mjs,js}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module'
    },
    plugins: {
      '@stylistic': stylistic
    },
    rules: {
      // Correctness & TypeScript hygiene
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-throw-literal': 'error',
      'no-sequences': 'error',
      'no-duplicate-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_'
      }],
      '@typescript-eslint/consistent-type-imports': ['error', {
        prefer: 'type-imports',
        fixStyle: 'inline-type-imports'
      }],

      // Anti-compressed-code readability & formatting (matches repo style)
      'one-var': ['error', 'never'],
      curly: ['error', 'multi-line'],
      '@stylistic/max-statements-per-line': ['error', { max: 1 }],
      '@stylistic/indent': ['error', 2, { SwitchCase: 1 }],
      '@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
      '@stylistic/semi': ['error', 'never'],
      '@stylistic/comma-dangle': ['error', 'never'],
      '@stylistic/eol-last': ['error', 'always'],
      '@stylistic/no-trailing-spaces': 'error',
      '@stylistic/no-multiple-empty-lines': ['error', { max: 1, maxEOF: 0 }],
      '@stylistic/list-style': ['error', {
        overrides: {
          '{}': { singleLine: { spacing: 'always' }, empty: 'never' },
          '()': 'off',
          '[]': 'off',
          '<>': 'off'
        }
      }],
      '@stylistic/space-before-blocks': 'error',
      '@stylistic/keyword-spacing': 'error',
      '@stylistic/arrow-spacing': 'error',
      '@stylistic/space-infix-ops': 'error',
      '@stylistic/comma-spacing': 'error',
      '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: true }],

      // Anti-spaghetti structural guardrails (warn for gradual cleanup)
      complexity: ['warn', 15],
      'max-depth': ['warn', 4],
      'max-lines-per-function': ['warn', { max: 80, skipBlankLines: true, skipComments: true }],
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-params': ['warn', 5],
      'no-nested-ternary': 'warn'
    }
  }
)
