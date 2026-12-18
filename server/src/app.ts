import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";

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

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// API Routes
app.use("/admin", authRoutes);
app.use("/api/admin", authRoutes);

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
app.use("/accounts", accountsRoutes);
app.use("/api/accounts", accountsRoutes);

app.get("/", (_req, res) => {
  res.send("Portfolio API running");
});

export default app;
