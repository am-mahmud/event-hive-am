import { pool } from "../../config/db";
import IUser from "./auth.interface";
import { passwordHelpers } from "../../utils/passwordHelper";
import { jwtHelpers } from "../../utils/jwtHelpers";
import { AppError } from "../../utils/AppError";

const register = async (payload: IUser) => {
  const { name, email, password, role } = payload;

  const existing = await pool.query(`SELECT id FROM users WHERE email = $1`, [email]);
  if (existing.rows.length > 0) {
    throw new AppError(409, "Email already registered");
  }

  const hashedPassword = await passwordHelpers.hashPassword(password);

  const result = await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, email, hashedPassword, role ?? "attendee"],
  );
  return result.rows[0];
};

const login = async (email: string, password: string) => {
  const result = await pool.query<IUser>(
    `SELECT id, name, email, password, role FROM users WHERE email = $1`,
    [email],
  );

  const user = result.rows[0];
  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const isMatch = await passwordHelpers.compareHash(password, user.password);
  if (!isMatch) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = jwtHelpers.generateToken({ id: user.id, role: user.role });

  const userData = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  return { user: userData, token };
};

export const authService = { register, login };