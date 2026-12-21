import { transform } from '@swc/core';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [{
    name: 'typescript-decorator-metadata',
    enforce: 'pre',
    async transform(source, id) {
      if (!id.endsWith('.ts') || id.includes('/src/generated/')) return;
      const result = await transform(source, {
        filename: id,
        jsc: {
          target: 'es2022',
          parser: { syntax: 'typescript', decorators: true },
          transform: { legacyDecorator: true, decoratorMetadata: true },
        },
        module: { type: 'es6' },
      });
      return { code: result.code, map: result.map ?? null };
    },
  }],
  test: { environment: 'node', include: ['src/**/*.spec.ts'], fileParallelism: false, setupFiles: ['test-setup.ts'] },
});
