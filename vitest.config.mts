import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({ resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/empty.ts") } }, test: { testTimeout: 30000 } });
