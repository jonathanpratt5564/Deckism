import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

const requireFromServer = createRequire(new URL("../server/package.json", import.meta.url));

export default defineConfig({
    resolve: {
        alias: { express: requireFromServer.resolve("express") },
    },
    test: {
        environment: "node",
        include: [
            "tests/engine/**/*.test.ts",
            "tests/server/**/*.test.mjs",
            "tests/frontend/game/localEngine.test.ts",
        ],
        exclude: ["tests/server/matches/matchSocketHandlers.test.mjs"],
    },
});
