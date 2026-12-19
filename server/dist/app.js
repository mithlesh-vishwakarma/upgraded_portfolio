"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const security_1 = require("./config/security");
// Import routes
const authRoutes_1 = __importDefault(require("./routes/authRoutes"));
const projectRoutes_1 = __importDefault(require("./routes/projectRoutes"));
const experienceRoutes_1 = __importDefault(require("./routes/experienceRoutes"));
const educationRoutes_1 = __importDefault(require("./routes/educationRoutes"));
const skillRoutes_1 = __importDefault(require("./routes/skillRoutes"));
const resumeRoutes_1 = __importDefault(require("./routes/resumeRoutes"));
const assistantRoutes_1 = __importDefault(require("./routes/assistantRoutes"));
// Admin-only Accounting module (self-contained under src/accounts)
const accountsRoutes_1 = __importDefault(require("./accounts/accountsRoutes"));
dotenv_1.default.config();
const app = (0, express_1.default)();
// Trust only explicitly configured reverse-proxy hop counts (e.g. TRUST_PROXY=1 on Render)
const trustProxy = (0, security_1.parseTrustProxy)(process.env.TRUST_PROXY);
app.set("trust proxy", trustProxy);
// Environment-aware explicit CORS allowlist
const allowedOrigins = (0, security_1.getAllowedOrigins)();
app.use((0, cors_1.default)({
    origin(origin, callback) {
        if ((0, security_1.isOriginAllowed)(origin, allowedOrigins)) {
            return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
    credentials: false,
    maxAge: 600,
}));
// Route-scoped body limits: large limits only for explicit upload routes
const uploadJsonParser = express_1.default.json({ limit: "15mb" });
const standardJsonParser = express_1.default.json({ limit: "100kb" });
const standardUrlEncodedParser = express_1.default.urlencoded({ limit: "100kb", extended: true });
app.use(["/projects/upload", "/api/projects/upload", "/resume/upload", "/api/resume/upload"], uploadJsonParser);
app.use(standardJsonParser);
app.use(standardUrlEncodedParser);
app.use("/uploads", express_1.default.static(path_1.default.join(process.cwd(), "uploads")));
// Dedicated rate limiters for sensitive auth & admin endpoints
const authRateLimiter = (0, security_1.createRateLimiter)({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: "Too many authentication attempts. Please try again later.",
});
const adminRateLimiter = (0, security_1.createRateLimiter)({
    windowMs: 60 * 1000,
    max: 120,
    message: "Too many admin requests. Please slow down.",
});
// API Routes
app.use("/admin", authRateLimiter.middleware, authRoutes_1.default);
app.use("/api/admin", authRateLimiter.middleware, authRoutes_1.default);
app.use("/projects", projectRoutes_1.default);
app.use("/api/projects", projectRoutes_1.default);
app.use("/experience", experienceRoutes_1.default);
app.use("/api/experience", experienceRoutes_1.default);
app.use("/education", educationRoutes_1.default);
app.use("/api/education", educationRoutes_1.default);
app.use("/skills", skillRoutes_1.default);
app.use("/api/skills", skillRoutes_1.default);
app.use("/resume", resumeRoutes_1.default);
app.use("/api/resume", resumeRoutes_1.default);
app.use("/assistant", assistantRoutes_1.default);
app.use("/api/assistant", assistantRoutes_1.default);
// Accounting module — admin only. Guarded by `protect` on every route.
app.use("/accounts", adminRateLimiter.middleware, accountsRoutes_1.default);
app.use("/api/accounts", adminRateLimiter.middleware, accountsRoutes_1.default);
app.get("/", (_req, res) => {
    res.send("Portfolio API running");
});
// Safe error handler for CORS rejections, oversized bodies, and malformed JSON
app.use((err, _req, res, _next) => {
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
exports.default = app;
