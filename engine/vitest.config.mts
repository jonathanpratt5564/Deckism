import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: [
            "engine/src/tests/**/*.test.ts",
            "server/services/**/*.test.mjs",
            "frontend/src/game/localEngine.test.ts",
        ],
    },
});
