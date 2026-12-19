import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";

import {
  createRateLimiter,
  getAllowedOrigins,
  isOriginAllowed,
  parseTrustProxy,
} from "./config/security";

// Import routes
import authRoutes from "./routes/authRoutes";
import projectRoutes from "./routes/projectRoutes";
import experienceRoutes from "./routes/experienceRoutes";
import educationRoutes from "./routes/educationRoutes";
import skillRoutes from "./routes/skillRoutes";
import resumeRoutes from "./routes/resumeRoutes";
import assistantRoutes from "./routes/assistantRoutes";

// Admin-only Accounting module (self-contained under src/accounts)
import accountsRoutes from "./accounts/accountsRoutes";

dotenv.config();

const app = express();

// Trust only explicitly configured reverse-proxy hop counts (e.g. TRUST_PROXY=1 on Render)
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
app.set("trust proxy", trustProxy);

// Environment-aware explicit CORS allowlist
const allowedOrigins = getAllowedOrigins();
app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin, allowedOrigins)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
    credentials: false,
    maxAge: 600,
  })
);

// Route-scoped body limits: large limits only for explicit upload routes
const uploadJsonParser = express.json({ limit: "15mb" });
const standardJsonParser = express.json({ limit: "100kb" });
const standardUrlEncodedParser = express.urlencoded({ limit: "100kb", extended: true });

app.use(
  ["/projects/upload", "/api/projects/upload", "/resume/upload", "/api/resume/upload"],
  uploadJsonParser
);
app.use(standardJsonParser);
app.use(standardUrlEncodedParser);

app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// Dedicated rate limiters for sensitive auth & admin endpoints
const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: "Too many authentication attempts. Please try again later.",
});
const adminRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many admin requests. Please slow down.",
});

// API Routes
app.use("/admin", authRateLimiter.middleware, authRoutes);
app.use("/api/admin", authRateLimiter.middleware, authRoutes);

app.use("/projects", projectRoutes);
app.use("/api/projects", projectRoutes);

app.use("/experience", experienceRoutes);
app.use("/api/experience", experienceRoutes);

app.use("/education", educationRoutes);
app.use("/api/education", educationRoutes);

app.use("/skills", skillRoutes);
app.use("/api/skills", skillRoutes);

app.use("/resume", resumeRoutes);
app.use("/api/resume", resumeRoutes);

app.use("/assistant", assistantRoutes);
app.use("/api/assistant", assistantRoutes);

// Accounting module — admin only. Guarded by `protect` on every route.
app.use("/accounts", adminRateLimiter.middleware, accountsRoutes);
app.use("/api/accounts", adminRateLimiter.middleware, accountsRoutes);

app.get("/", (_req, res) => {
  res.send("Portfolio API running");
});

// Safe error handler for CORS rejections, oversized bodies, and malformed JSON
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.message === "Origin not allowed by CORS") {
    return res.status(403).json({ message: "Forbidden origin." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: "Request payload too large." });
  }
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ message: "Malformed JSON request body." });
  }
  return res.status(500).json({ message: "Internal server error." });
});

export default app;
