import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Some tests play whole nights. Shared GitHub runners are several times slower than a desktop,
    // so allow them plenty of time instead of failing the deployment.
    testTimeout: 60_000,
  },
});
