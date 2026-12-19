import { Request, Response, NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { getJwtSecret } from "../config/security";

export interface AuthenticatedAdminRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

export const protect = (req: AuthenticatedAdminRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    }) as JwtPayload;

    if (
      !decoded ||
      typeof decoded !== "object" ||
      !decoded.id ||
      typeof decoded.email !== "string"
    ) {
      return res.status(401).json({ message: "Not authorized, invalid token payload" });
    }

    req.user = {
      id: String(decoded.id),
      email: decoded.email,
    };
    return next();
  } catch {
    return res.status(401).json({ message: "Not authorized, token failed" });
  }
};
