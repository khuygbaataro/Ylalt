import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'build/**', '.data/**', '.claude/**', 'next-env.d.ts', 'drizzle/**']),
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Зургийг өөрсдийн loader-оор бэлэн хэмжээнээс нь авдаг тул <img> зөв.
      '@next/next/no-img-element': 'off',
    },
  },
]);
