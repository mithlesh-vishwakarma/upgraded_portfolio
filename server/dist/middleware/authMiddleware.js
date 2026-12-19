"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.protect = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const security_1 = require("../config/security");
const protect = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Not authorized, no token" });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({ message: "Not authorized, no token" });
    }
    try {
        const decoded = jsonwebtoken_1.default.verify(token, (0, security_1.getJwtSecret)(), {
            algorithms: ["HS256"],
        });
        if (!decoded ||
            typeof decoded !== "object" ||
            !decoded.id ||
            typeof decoded.email !== "string") {
            return res.status(401).json({ message: "Not authorized, invalid token payload" });
        }
        req.user = {
            id: String(decoded.id),
            email: decoded.email,
        };
        return next();
    }
    catch {
        return res.status(401).json({ message: "Not authorized, token failed" });
    }
};
exports.protect = protect;
