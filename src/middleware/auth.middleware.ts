import { RequestHandler, Request, Response, NextFunction } from "express";
import { JwtPayload } from "jsonwebtoken";
import { jwtHelpers } from "../utils/jwtHelpers";
import { AppError } from "../utils/AppError";

const verifyToken: RequestHandler = (req, res, next) => {
  let token = req.headers.authorization;

  if (!token) {
    return next(new AppError(401, "Access Denied! Token not found!"));
  }

  if (token.startsWith("Bearer ")) {
    token = token.slice(7);
  }

  try {
    const decoded = jwtHelpers.verifyToken(token);
    req.user = decoded as JwtPayload;
    next();
  } catch {
    return next(new AppError(401, "Invalid or expired token."));
  }
};

const authorizedRoles = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, "Forbidden: You don't have access!"));
    }
    next();
  };
};

export const authMiddleware = { verifyToken, authorizedRoles };