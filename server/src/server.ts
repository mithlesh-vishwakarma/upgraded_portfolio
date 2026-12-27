import dotenv from "dotenv";
import { validateSecurityEnv } from "./config/security";

dotenv.config();

async function startServer(): Promise<void> {
  // Validate security configuration BEFORE dynamically importing app modules
  // so missing/weak secrets fail fast without initializing routes, DB, or listeners.
  validateSecurityEnv();

  let appModule: { default: unknown };
  try {
    appModule = await import("./app.js");
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : "";
    if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND" || message.includes("app.js")) {
      appModule = require("./app") as { default: unknown };
    } else {
      throw err;
    }
  }
  // Handle NodeNext CJS/ESM default-export interop cleanly at runtime
  const app = ((appModule.default as unknown as { default?: typeof appModule.default }).default ??
    appModule.default) as unknown as import("express").Express;
  const PORT = process.env.PORT || 5000;

  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  const shutdown = (signal: string) => {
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

startServer().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Startup configuration error.";
  console.error(`[startup] ${message}`);
  process.exit(1);
});
