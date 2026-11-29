import { pool } from "../../db/db";
import IBooking from "./booking.interface";
import { AppError } from "../../utils/AppError";

const createBooking = async (payload: IBooking, userId: number) => {
  const { event_id, tickets_booked } = payload;


  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [event_id]);
  const event = eventResult.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
  }


  if (event.organizer_id === userId) {
    throw new AppError(403, "Organizers cannot book their own events");
  }

 
  if (new Date(event.date) < new Date()) {
    throw new AppError(400, "Event has already passed");
  }


  if (event.available_seats < tickets_booked) {
    throw new AppError(400, "Insufficient available seats for this event");
  }

  // 5. total price
  const totalPrice = (Number(event.price) * tickets_booked).toFixed(2);

  const seatUpdate = await pool.query(
    `UPDATE events
     SET available_seats = available_seats - $1, updated_at = NOW()
     WHERE id = $2 AND available_seats >= $1
     RETURNING id`,
    [tickets_booked, event_id],
  );

  if (seatUpdate.rows.length === 0) {
    throw new AppError(400, "Insufficient available seats for this event");
  }


  const result = await pool.query(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [event_id, userId, tickets_booked, totalPrice],
  );

  return result.rows[0];
};



export const bookingService = { createBooking };