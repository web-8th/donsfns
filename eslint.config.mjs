import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // shadcn/ui components are generated and updated via the shadcn CLI
    'components/ui/**',
    'hooks/use-mobile.ts',
    // Remotion tutorial package and its demo build
    'tutorial/**',
    '.next-demo/**',
  ]),
]);

export default eslintConfig;
