import { defineConfig } from 'vitest/config';

// Relative base works on GitHub Pages project sites and any other static host.
export default defineConfig({
  base: './',
  test: { environment: 'node' },
});
