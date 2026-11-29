import { RequestHandler } from "express";
import { authService } from "./auth.service";
import { AppError } from "../../utils/AppError";

const register: RequestHandler = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    const errors: { field: string; message: string }[] = [];

    if (!name || typeof name !== "string") {
      errors.push({ field: "name", message: "Name is required" });
    }
    if (!email || typeof email !== "string" || !email.includes("@")) {
      errors.push({ field: "email", message: "Valid email is required" });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      errors.push({ field: "password", message: "Password must be at least 6 characters" });
    }
    if (role !== undefined && role !== "attendee" && role !== "organizer") {
      errors.push({ field: "role", message: "Role must be attendee or organizer" });
    }

    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }

    const result = await authService.register(req.body);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const login: RequestHandler = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const errors: { field: string; message: string }[] = [];

    if (!email || typeof email !== "string") {
      errors.push({ field: "email", message: "Email is required" });
    }
    if (!password || typeof password !== "string") {
      errors.push({ field: "password", message: "Password is required" });
    }

    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }

    const { user, token } = await authService.login(email, password);

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: { token, user },
    });
  } catch (error) {
    next(error);
  }
};

export const authController = { register, login };