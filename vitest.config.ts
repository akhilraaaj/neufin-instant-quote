import { randomBytes } from "node:crypto";
import { defineConfig } from "vitest/config";

// A fresh mock-issuer seed on every run: the tests must not depend on any fixed key.
export default defineConfig({
  test: { env: { MOCK_IES_ISSUER_SEED: randomBytes(32).toString("hex") } },
});
