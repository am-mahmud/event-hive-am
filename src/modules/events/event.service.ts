import { pool } from "../../db/db";
import IEvent from "./event.interface";
import { AppError } from "../../utils/AppError";

const createEvent = async (payload: IEvent, organizerId: number) => {
  const { title, description, category, date, location, total_seats, price } =
    payload;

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
      organizerId,
    ],
  );

  return result.rows[0];
};

const getAllEvents = async (search?: string) => {
  if (search) {
    const result = await pool.query(
      `SELECT * FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`],
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT * FROM events ORDER BY created_at DESC`,
  );
  return result.rows;
};

const getSingleEvent = async (id: number) => {
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    id,
  ]);
  const event = eventResult.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
  }

  const organizerResult = await pool.query(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [event.organizer_id],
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
    updated_at: event.updated_at,
  };
};

const updateEvent = async (id: number, payload: any, userId: number) => {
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

  const errors: { field: string; message: string }[] = [];

  if (title !== undefined && !title) {
    errors.push({ field: "title", message: "Title cannot be empty" });
  }
  if (date !== undefined && isNaN(new Date(date).getTime())) {
    errors.push({ field: "date", message: "Valid date is required" });
  }
  if (total_seats !== undefined && (!Number.isInteger(total_seats) || total_seats <= 0)) {
    errors.push({ field: "total_seats", message: "Must be greater than 0" });
  }
  if (price !== undefined && (typeof price !== "number" || price < 0)) {
    errors.push({ field: "price", message: "Must be 0 or greater" });
  }

  if (errors.length > 0) {
    throw new AppError(400, "Validation Error", errors);
  }

  let availableSeats = event.available_seats;

  if (total_seats !== undefined) {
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
      id,
    ],
  );

  return result.rows[0];
};
const deleteEvent = async (id: number, userId: number) => {
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    id,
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
    [id],
  );

  if (confirmed.rows.length > 0) {
    throw new AppError(
      400,
      "Cannot delete an event that has confirmed bookings",
    );
  }

  await pool.query(`DELETE FROM events WHERE id = $1`, [id]);
};

export const eventService = { createEvent, getAllEvents, getSingleEvent , updateEvent, deleteEvent};
