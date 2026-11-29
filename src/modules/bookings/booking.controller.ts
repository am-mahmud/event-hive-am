import { RequestHandler } from "express";
import { bookingService } from "./booking.service";
import { AppError } from "../../utils/AppError";

const createBooking: RequestHandler = async (req, res, next) => {
  try {
    const { event_id, tickets_booked } = req.body;

    const errors: { field: string; message: string }[] = [];

    if (!Number.isInteger(event_id) || event_id <= 0) {
      errors.push({ field: "event_id", message: "Valid event_id is required" });
    }
    if (!Number.isInteger(tickets_booked) || tickets_booked < 1) {
      errors.push({ field: "tickets_booked", message: "Must be at least 1" });
    }

    if (errors.length > 0) {
      throw new AppError(400, "Validation Error", errors);
    }

    const result = await bookingService.createBooking(req.body, req.user!.id);

    res.status(201).json({
      success: true,
      message: "Tickets booked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getMyBookings: RequestHandler = async (req, res, next) => {
  try {
    const result = await bookingService.getMyBookings(req.user!.id);

    res.status(200).json({
      success: true,
      message: "Bookings retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const cancelBooking: RequestHandler = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid booking id");
    }

    const result = await bookingService.cancelBooking(id, req.user!.id);

    res.status(200).json({
      success: true,
      message: "Booking cancelled successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const bookingController = { createBooking, getMyBookings, cancelBooking };