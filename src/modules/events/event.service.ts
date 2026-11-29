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
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    id,
  ]);
  const event = eventResult.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
  }

  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only update your own events");
  }

  const errors: { field: string; message: string }[] = [];

  const { title, description, category, date, location, total_seats, price } =
    payload;

  if (
    title === undefined &&
    description === undefined &&
    category === undefined &&
    date === undefined &&
    location === undefined &&
    total_seats === undefined &&
    price === undefined
  ) {
    throw new AppError(400, "At least one field is required");
  }

  if (title !== undefined && (typeof title !== "string" || !title)) {
    errors.push({ field: "title", message: "Title cannot be empty" });
  }
  if (
    description !== undefined &&
    (typeof description !== "string" || !description)
  ) {
    errors.push({
      field: "description",
      message: "Description cannot be empty",
    });
  }
  if (category !== undefined && (typeof category !== "string" || !category)) {
    errors.push({ field: "category", message: "Category cannot be empty" });
  }
  if (date !== undefined && isNaN(new Date(date).getTime())) {
    errors.push({ field: "date", message: "Valid date is required" });
  }
  if (location !== undefined && (typeof location !== "string" || !location)) {
    errors.push({ field: "location", message: "Location cannot be empty" });
  }
  if (
    total_seats !== undefined &&
    (!Number.isInteger(total_seats) || total_seats <= 0)
  ) {
    errors.push({ field: "total_seats", message: "Must be greater than 0" });
  }
  if (price !== undefined && (typeof price !== "number" || price < 0)) {
    errors.push({ field: "price", message: "Must be 0 or greater" });
  }

  if (errors.length > 0) {
    throw new AppError(400, "Validation Error", errors);
  }

  const allowedFields = [
    "title",
    "description",
    "category",
    "date",
    "location",
    "total_seats",
    "price",
  ];
  const setParts: string[] = [];
  const values: any[] = [];

  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      values.push(payload[field]);
      setParts.push(`${field} = $${values.length}`);
    }
  }

  if (total_seats !== undefined) {
    const soldResult = await pool.query(
      `SELECT COALESCE(SUM(tickets_booked), 0) AS sold
       FROM bookings
       WHERE event_id = $1 AND status = 'confirmed'`,
      [id],
    );
    const sold = Number(soldResult.rows[0].sold);
    const newAvailable = total_seats - sold;

    if (newAvailable < 0) {
      throw new AppError(
        400,
        "Total seats cannot be less than tickets already sold",
      );
    }

    values.push(newAvailable);
    setParts.push(`available_seats = $${values.length}`);
  }

  setParts.push(`updated_at = NOW()`);

  values.push(id);

  const result = await pool.query(
    `UPDATE events SET ${setParts.join(", ")} WHERE id = $${values.length} RETURNING *`,
    values,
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
