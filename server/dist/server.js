"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const security_1 = require("./config/security");
dotenv_1.default.config();
async function startServer() {
    // Validate security configuration BEFORE dynamically importing app modules
    // so missing/weak secrets fail fast without initializing routes, DB, or listeners.
    (0, security_1.validateSecurityEnv)();
    let appModule;
    try {
        appModule = await import("./app.js");
    }
    catch (err) {
        const code = err?.code;
        const message = err instanceof Error ? err.message : "";
        if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND" || message.includes("app.js")) {
            appModule = require("./app");
        }
        else {
            throw err;
        }
    }
    // Handle NodeNext CJS/ESM default-export interop cleanly at runtime
    const app = (appModule.default.default ??
        appModule.default);
    const PORT = process.env.PORT || 5000;
    const server = app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
    const shutdown = (signal) => {
        console.log(`[server] Received ${signal}, shutting down gracefully...`);
        server.close(() => {
            process.exit(0);
        });
        // Force exit if connections hang open
        setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
}
startServer().catch((err) => {
    const message = err instanceof Error ? err.message : "Startup configuration error.";
    console.error(`[startup] ${message}`);
    process.exit(1);
});
