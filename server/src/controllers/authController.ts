import { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { supabase } from "../services/supabase";
import {
  getAdminResetKey,
  getJwtSecret,
  timingSafeEqualString,
} from "../config/security";

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};

  try {
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res
        .status(400)
        .json({ message: "Please provide email and password" });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Fetch admin from Supabase
    const { data: admin, error } = await supabase
      .from("admins")
      .select("id, email, password")
      .eq("email", normalizedEmail)
      .single();

    if (error || !admin) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Compare password using bcrypt
    const isMatched = await bcrypt.compare(password, admin.password);

    if (!isMatched) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Generate JWT token with explicit algorithm and expiry
    const token = jwt.sign(
      { id: admin.id, email: admin.email },
      getJwtSecret(),
      {
        algorithm: "HS256",
        expiresIn: "1h",
      }
    );

    return res.json({
      message: "Login successful",
      token,
      admin: {
        id: admin.id,
        email: admin.email,
      },
    });
  } catch {
    return res.status(500).json({ message: "Unable to process login request" });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  const { email, newPassword, resetKey } = req.body ?? {};

  try {
    const configuredResetKey = getAdminResetKey();
    if (!configuredResetKey) {
      return res
        .status(503)
        .json({ message: "Password reset is not configured on this server." });
    }

    if (
      typeof email !== "string" ||
      typeof newPassword !== "string" ||
      typeof resetKey !== "string" ||
      !email.trim() ||
      !newPassword ||
      !resetKey
    ) {
      return res
        .status(400)
        .json({ message: "Please provide email, reset key, and new password" });
    }

    if (newPassword.length < 10) {
      return res
        .status(400)
        .json({ message: "New password must be at least 10 characters long." });
    }

    if (!timingSafeEqualString(resetKey, configuredResetKey)) {
      return res.status(401).json({ message: "Invalid reset key" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const { data: admin, error } = await supabase
      .from("admins")
      .select("id, email")
      .eq("email", normalizedEmail)
      .single();

    if (error || !admin) {
      return res.status(404).json({ message: "Admin account not found" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    const { error: updateError } = await supabase
      .from("admins")
      .update({ password: hashedPassword })
      .eq("email", normalizedEmail);

    if (updateError) {
      return res.status(500).json({ message: "Failed to update password" });
    }

    return res.json({ message: "Password updated successfully" });
  } catch {
    return res.status(500).json({ message: "Unable to process password reset" });
  }
};
