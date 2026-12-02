
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    

// src/server.ts
import "dotenv/config";

// src/app.ts
import express from "express";

// src/modules/auth/auth.route.ts
import { Router } from "express";

// src/db/db.ts
import { Pool } from "pg";

// src/config/env.ts
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.join(process.cwd(), ".env") });
var config = {
  port: process.env.PORT,
  node_env: process.env.NODE_ENV,
  connection_string: process.env.DATABASE_URL,
  jwt_secret: process.env.JWT_SECRET,
  jwt_expires_in: process.env.JWT_EXPIRES_IN
};
var env_default = config;

// src/db/db.ts
var pool = new Pool({
  connectionString: env_default.connection_string
});

// src/utils/passwordHelper.ts
import bcrypt from "bcryptjs";
var hashPassword = async (plainPassword) => {
  return await bcrypt.hash(plainPassword, 10);
};
var compareHash = async (plainPassword, hashedPassword) => {
  return await bcrypt.compare(plainPassword, hashedPassword);
};
var passwordHelpers = {
  hashPassword,
  compareHash
};

// src/utils/jwtHelpers.ts
import jwt from "jsonwebtoken";
var generateToken = (payload) => {
  return jwt.sign(payload, env_default.jwt_secret, {
    expiresIn: env_default.jwt_expires_in
  });
};
var verifyToken = (token) => {
  return jwt.verify(token, env_default.jwt_secret);
};
var jwtHelpers = {
  generateToken,
  verifyToken
};

// src/utils/AppError.ts
var AppError = class extends Error {
  statusCode;
  errors;
  constructor(statusCode, message, errors) {
    super(message);
    this.statusCode = statusCode;
    if (errors) {
      this.errors = errors;
    }
  }
};

// src/modules/auth/auth.service.ts
var register = async (payload) => {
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
    [name, email, hashedPassword, role ?? "attendee"]
  );
  return result.rows[0];
};
var login = async (email, password) => {
  const result = await pool.query(
    `SELECT id, name, email, password, role FROM users WHERE email = $1`,
    [email]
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
    role: user.role
  };
  return { user: userData, token };
};
var authService = { register, login };

// src/modules/auth/auth.controller.ts
var register2 = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const errors = [];
    if (!name) {
      errors.push({ field: "name", message: "Name is required" });
    }
    if (!email) {
      errors.push({ field: "email", message: "Email is required" });
    }
    if (!password) {
      errors.push({ field: "password", message: "Password is required" });
    }
    if (role && role !== "attendee" && role !== "organizer") {
      errors.push({ field: "role", message: "Role must be attendee or organizer" });
    }
    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }
    const result = await authService.register(req.body);
    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var login2 = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const errors = [];
    if (!email) {
      errors.push({ field: "email", message: "Email is required" });
    }
    if (!password) {
      errors.push({ field: "password", message: "Password is required" });
    }
    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }
    const { user, token } = await authService.login(email, password);
    res.status(200).json({
      success: true,
      message: "Login successful",
      data: { token, user }
    });
  } catch (error) {
    next(error);
  }
};
var authController = { register: register2, login: login2 };

// src/modules/auth/auth.route.ts
var authRouter = Router();
authRouter.post("/signup", authController.register);
authRouter.post("/login", authController.login);
var auth_route_default = authRouter;

// src/middleware/error.middleware.ts
var globalErrorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: statusCode === 500 ? "Internal Server Error" : err.message,
    errors: err.errors
  });
};
var error_middleware_default = globalErrorHandler;

// src/modules/events/event.route.ts
import { Router as Router2 } from "express";

// src/modules/events/event.service.ts
var createEvent = async (payload, organizerId) => {
  const { title, description, category, date, location, total_seats, price } = payload;
  const result = await pool.query(
    `INSERT INTO events (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
     RETURNING *`,
    [
      title,
      description,
      category,
      date,
      location,
      total_seats,
      price,
      organizerId
    ]
  );
  return result.rows[0];
};
var getAllEvents = async (search) => {
  if (search) {
    const result2 = await pool.query(
      `SELECT * FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`]
    );
    return result2.rows;
  }
  const result = await pool.query(
    `SELECT * FROM events ORDER BY created_at DESC`
  );
  return result.rows;
};
var getSingleEvent = async (id) => {
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    id
  ]);
  const event = eventResult.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  const organizerResult = await pool.query(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [event.organizer_id]
  );
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category,
    date: event.date,
    location: event.location,
    total_seats: event.total_seats,
    available_seats: event.available_seats,
    price: event.price,
    organizer_id: event.organizer_id,
    organizer: organizerResult.rows[0],
    created_at: event.created_at,
    updated_at: event.updated_at
  };
};
var updateEvent = async (id, payload, userId) => {
  const { title, description, category, date, location, total_seats, price } = payload;
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [id]);
  const event = eventResult.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only update your own events");
  }
  if (Object.keys(payload).length === 0) {
    throw new AppError(400, "At least one field is required");
  }
  const errors = [];
  if (title !== void 0 && !title) {
    errors.push({ field: "title", message: "Title cannot be empty" });
  }
  if (date !== void 0 && isNaN(new Date(date).getTime())) {
    errors.push({ field: "date", message: "Valid date is required" });
  }
  if (total_seats !== void 0 && (!Number.isInteger(total_seats) || total_seats <= 0)) {
    errors.push({ field: "total_seats", message: "Must be greater than 0" });
  }
  if (price !== void 0 && (typeof price !== "number" || price < 0)) {
    errors.push({ field: "price", message: "Must be 0 or greater" });
  }
  if (errors.length > 0) {
    throw new AppError(400, "Validation Error", errors);
  }
  let availableSeats = event.available_seats;
  if (total_seats !== void 0) {
    const sold = event.total_seats - event.available_seats;
    availableSeats = total_seats - sold;
    if (availableSeats < 0) {
      throw new AppError(400, "Total seats cannot be less than tickets already sold");
    }
  }
  const result = await pool.query(
    `UPDATE events
     SET title = COALESCE($1, title),
         description = COALESCE($2, description),
         category = COALESCE($3, category),
         date = COALESCE($4, date),
         location = COALESCE($5, location),
         total_seats = COALESCE($6, total_seats),
         price = COALESCE($7, price),
         available_seats = $8,
         updated_at = NOW()
     WHERE id = $9
     RETURNING *`,
    [
      title ?? null,
      description ?? null,
      category ?? null,
      date ?? null,
      location ?? null,
      total_seats ?? null,
      price ?? null,
      availableSeats,
      id
    ]
  );
  return result.rows[0];
};
var deleteEvent = async (id, userId) => {
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    id
  ]);
  const event = eventResult.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only delete your own events");
  }
  const confirmed = await pool.query(
    `SELECT id FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
    [id]
  );
  if (confirmed.rows.length > 0) {
    throw new AppError(
      400,
      "Cannot delete an event that has confirmed bookings"
    );
  }
  await pool.query(`DELETE FROM events WHERE id = $1`, [id]);
};
var eventService = { createEvent, getAllEvents, getSingleEvent, updateEvent, deleteEvent };

// src/modules/events/event.controller.ts
var createEvent2 = async (req, res, next) => {
  try {
    const { title, description, category, date, location, total_seats, price } = req.body;
    const errors = [];
    if (!title) {
      errors.push({ field: "title", message: "Title is required" });
    }
    if (!description) {
      errors.push({ field: "description", message: "Description is required" });
    }
    if (!category) {
      errors.push({ field: "category", message: "Category is required" });
    }
    if (!date || isNaN(new Date(date).getTime())) {
      errors.push({ field: "date", message: "Valid date is required" });
    }
    if (!location) {
      errors.push({ field: "location", message: "Location is required" });
    }
    if (typeof total_seats !== "number" || total_seats <= 0) {
      errors.push({ field: "total_seats", message: "Must be greater than 0" });
    }
    if (typeof price !== "number" || price < 0) {
      errors.push({ field: "price", message: "Must be 0 or greater" });
    }
    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }
    const result = await eventService.createEvent(req.body, req.user.id);
    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var getAllEvents2 = async (req, res, next) => {
  try {
    const search = req.query.search;
    const result = await eventService.getAllEvents(search);
    res.status(200).json({
      success: true,
      message: "Events retrieved successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var getSingleEvent2 = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid event id");
    }
    const result = await eventService.getSingleEvent(id);
    res.status(200).json({
      success: true,
      message: "Event retrieved successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var updateEvent2 = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid event id");
    }
    const result = await eventService.updateEvent(id, req.body, req.user.id);
    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var deleteEvent2 = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid event id");
    }
    await eventService.deleteEvent(id, req.user.id);
    res.status(200).json({
      success: true,
      message: "Event deleted successfully",
      data: null
    });
  } catch (error) {
    next(error);
  }
};
var eventController = {
  createEvent: createEvent2,
  getAllEvents: getAllEvents2,
  getSingleEvent: getSingleEvent2,
  updateEvent: updateEvent2,
  deleteEvent: deleteEvent2
};

// src/middleware/auth.middleware.ts
var verifyToken2 = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return next(new AppError(401, "Access Denied! Token not found!"));
  }
  const token = authHeader.replace("Bearer ", "");
  try {
    const decoded = jwtHelpers.verifyToken(token);
    req.user = decoded;
    next();
  } catch {
    return next(new AppError(401, "Invalid or expired token."));
  }
};
var authorizedRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, "Forbidden: You don't have access!"));
    }
    next();
  };
};
var authMiddleware = { verifyToken: verifyToken2, authorizedRoles };

// src/modules/events/event.route.ts
var eventRouter = Router2();
eventRouter.post(
  "/",
  authMiddleware.verifyToken,
  authMiddleware.authorizedRoles("organizer"),
  eventController.createEvent
);
eventRouter.get("/", eventController.getAllEvents);
eventRouter.get("/:id", eventController.getSingleEvent);
eventRouter.patch(
  "/:id",
  authMiddleware.verifyToken,
  authMiddleware.authorizedRoles("organizer"),
  eventController.updateEvent
);
eventRouter.delete(
  "/:id",
  authMiddleware.verifyToken,
  authMiddleware.authorizedRoles("organizer"),
  eventController.deleteEvent
);
var event_route_default = eventRouter;

// src/modules/bookings/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/bookings/booking.service.ts
var createBooking = async (payload, userId) => {
  const { event_id, tickets_booked } = payload;
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [event_id]);
  const event = eventResult.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id === userId) {
    throw new AppError(403, "Organizers cannot book their own events");
  }
  if (new Date(event.date) < /* @__PURE__ */ new Date()) {
    throw new AppError(400, "Event has already passed");
  }
  if (event.available_seats < tickets_booked) {
    throw new AppError(400, "Insufficient available seats for this event");
  }
  const totalPrice = Number(event.price) * tickets_booked;
  await pool.query(
    `UPDATE events
     SET available_seats = available_seats - $1, updated_at = NOW()
     WHERE id = $2`,
    [tickets_booked, event_id]
  );
  const result = await pool.query(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [event_id, userId, tickets_booked, totalPrice]
  );
  return result.rows[0];
};
var getMyBookings = async (userId) => {
  const result = await pool.query(
    `SELECT bookings.*, events.title, events.date, events.location
     FROM bookings
     JOIN events ON bookings.event_id = events.id
     WHERE bookings.attendee_id = $1
     ORDER BY bookings.created_at DESC`,
    [userId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.title,
      date: row.date,
      location: row.location
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at
  }));
};
var cancelBooking = async (id, userId) => {
  const bookingResult = await pool.query(`SELECT * FROM bookings WHERE id = $1`, [id]);
  const booking = bookingResult.rows[0];
  if (!booking) {
    throw new AppError(404, "Booking not found");
  }
  if (booking.attendee_id !== userId) {
    throw new AppError(403, "You can only cancel your own bookings");
  }
  if (booking.status === "cancelled") {
    throw new AppError(409, "Booking is already cancelled");
  }
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    booking.event_id
  ]);
  const event = eventResult.rows[0];
  if (new Date(event.date) < /* @__PURE__ */ new Date()) {
    throw new AppError(400, "Cannot cancel a booking after the event has started");
  }
  const result = await pool.query(
    `UPDATE bookings
     SET status = 'cancelled', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id]
  );
  await pool.query(
    `UPDATE events
     SET available_seats = available_seats + $1, updated_at = NOW()
     WHERE id = $2`,
    [booking.tickets_booked, booking.event_id]
  );
  return result.rows[0];
};
var bookingService = { createBooking, getMyBookings, cancelBooking };

// src/modules/bookings/booking.controller.ts
var createBooking2 = async (req, res, next) => {
  try {
    const { event_id, tickets_booked } = req.body;
    const errors = [];
    if (!Number.isInteger(event_id) || event_id <= 0) {
      errors.push({ field: "event_id", message: "Valid event_id is required" });
    }
    if (!Number.isInteger(tickets_booked) || tickets_booked < 1) {
      errors.push({ field: "tickets_booked", message: "Must be at least 1" });
    }
    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }
    const result = await bookingService.createBooking(req.body, req.user.id);
    res.status(201).json({
      success: true,
      message: "Tickets booked successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var getMyBookings2 = async (req, res, next) => {
  try {
    const result = await bookingService.getMyBookings(req.user.id);
    res.status(200).json({
      success: true,
      message: "Bookings retrieved successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var cancelBooking2 = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid booking id");
    }
    const result = await bookingService.cancelBooking(id, req.user.id);
    res.status(200).json({
      success: true,
      message: "Booking cancelled successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var bookingController = { createBooking: createBooking2, getMyBookings: getMyBookings2, cancelBooking: cancelBooking2 };

// src/modules/bookings/booking.route.ts
var bookingRouter = Router3();
bookingRouter.post("/", authMiddleware.verifyToken, bookingController.createBooking);
bookingRouter.get("/", authMiddleware.verifyToken, bookingController.getMyBookings);
bookingRouter.patch("/:id/cancel", authMiddleware.verifyToken, bookingController.cancelBooking);
var booking_route_default = bookingRouter;

// src/app.ts
var app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.get("/", (req, res) => {
  res.json({ success: true, message: "EventHive API is running" });
});
app.use("/api/v1/auth", auth_route_default);
app.use("/api/v1/events", event_route_default);
app.use("/api/v1/bookings", booking_route_default);
app.use(error_middleware_default);
var app_default = app;

// src/config/initDB.ts
var createTableQuery = `
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(15) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(50) NOT NULL,
    date TIMESTAMPTZ NOT NULL,
    location VARCHAR(255) NOT NULL,
    total_seats INTEGER NOT NULL CHECK (total_seats > 0),
    available_seats INTEGER NOT NULL CHECK (available_seats >= 0),
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    organizer_id INTEGER NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (available_seats <= total_seats)
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    attendee_id INTEGER NOT NULL REFERENCES users(id),
    tickets_booked INTEGER NOT NULL CHECK (tickets_booked > 0),
    total_price NUMERIC(10,2) NOT NULL,
    status VARCHAR(15) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;
var initDatabase = async () => {
  await pool.query(createTableQuery);
};

// src/server.ts
var port = process.env.PORT || 4e3;
var startServer = async () => {
  try {
    await initDatabase();
    app_default.listen(port, () => {
      console.log(`Server is running on port ${port}`);
    });
  } catch (error) {
    console.log("Connection failed", error);
    process.exit(1);
  }
};
startServer();
//# sourceMappingURL=server.js.map