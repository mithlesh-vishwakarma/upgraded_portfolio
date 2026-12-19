"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetPassword = exports.login = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const supabase_1 = require("../services/supabase");
const security_1 = require("../config/security");
const login = async (req, res) => {
    const { email, password } = req.body ?? {};
    try {
        if (typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password) {
            return res
                .status(400)
                .json({ message: "Please provide email and password" });
        }
        const normalizedEmail = email.trim().toLowerCase();
        // Fetch admin from Supabase
        const { data: admin, error } = await supabase_1.supabase
            .from("admins")
            .select("id, email, password")
            .eq("email", normalizedEmail)
            .single();
        if (error || !admin) {
            return res.status(401).json({ message: "Invalid email or password" });
        }
        // Compare password using bcrypt
        const isMatched = await bcrypt_1.default.compare(password, admin.password);
        if (!isMatched) {
            return res.status(401).json({ message: "Invalid email or password" });
        }
        // Generate JWT token with explicit algorithm and expiry
        const token = jsonwebtoken_1.default.sign({ id: admin.id, email: admin.email }, (0, security_1.getJwtSecret)(), {
            algorithm: "HS256",
            expiresIn: "1h",
        });
        return res.json({
            message: "Login successful",
            token,
            admin: {
                id: admin.id,
                email: admin.email,
            },
        });
    }
    catch {
        return res.status(500).json({ message: "Unable to process login request" });
    }
};
exports.login = login;
const resetPassword = async (req, res) => {
    const { email, newPassword, resetKey } = req.body ?? {};
    try {
        const configuredResetKey = (0, security_1.getAdminResetKey)();
        if (!configuredResetKey) {
            return res
                .status(503)
                .json({ message: "Password reset is not configured on this server." });
        }
        if (typeof email !== "string" ||
            typeof newPassword !== "string" ||
            typeof resetKey !== "string" ||
            !email.trim() ||
            !newPassword ||
            !resetKey) {
            return res
                .status(400)
                .json({ message: "Please provide email, reset key, and new password" });
        }
        if (newPassword.length < 10) {
            return res
                .status(400)
                .json({ message: "New password must be at least 10 characters long." });
        }
        if (!(0, security_1.timingSafeEqualString)(resetKey, configuredResetKey)) {
            return res.status(401).json({ message: "Invalid reset key" });
        }
        const normalizedEmail = email.trim().toLowerCase();
        const { data: admin, error } = await supabase_1.supabase
            .from("admins")
            .select("id, email")
            .eq("email", normalizedEmail)
            .single();
        if (error || !admin) {
            return res.status(404).json({ message: "Admin account not found" });
        }
        const hashedPassword = await bcrypt_1.default.hash(newPassword, 10);
        const { error: updateError } = await supabase_1.supabase
            .from("admins")
            .update({ password: hashedPassword })
            .eq("email", normalizedEmail);
        if (updateError) {
            return res.status(500).json({ message: "Failed to update password" });
        }
        return res.json({ message: "Password updated successfully" });
    }
    catch {
        return res.status(500).json({ message: "Unable to process password reset" });
    }
};
exports.resetPassword = resetPassword;
