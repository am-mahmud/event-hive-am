import { NextFunction, Request, Response } from "express";
import { jwtHelpers } from "../utils/jwtHelpers";
import { AppError } from "../utils/AppError";

const auth = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      let token = req.headers.authorization;

      if (!token) {
        throw new AppError(401, "Unauthorized");
      }

      if (token.startsWith("Bearer ")) {
        token = token.slice(7);
      }

      let decoded: any;
      try {
        decoded = jwtHelpers.verifyToken(token);
      } catch (error) {
        throw new AppError(401, "Invalid or expired token");
      }

      req.user = { id: decoded.id, role: decoded.role };

      if (roles.length > 0 && !roles.includes(decoded.role)) {
        throw new AppError(403, "Forbidden");
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export default auth;