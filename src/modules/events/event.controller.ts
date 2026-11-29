import { RequestHandler } from "express";
import { eventService } from "./event.service";
import { AppError } from "../../utils/AppError";

const createEvent: RequestHandler = async (req, res, next) => {
  try {
    const { title, description, category, date, location, total_seats, price } = req.body;

    const errors: { field: string; message: string }[] = [];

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

    const result = await eventService.createEvent(req.body, req.user!.id);

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getAllEvents: RequestHandler = async (req, res, next) => {
  try {
    const search = req.query.search as string | undefined;

    const result = await eventService.getAllEvents(search);

    res.status(200).json({
      success: true,
      message: "Events retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getSingleEvent: RequestHandler = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid event id");
    }

    const result = await eventService.getSingleEvent(id);

    res.status(200).json({
      success: true,
      message: "Event retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateEvent: RequestHandler = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid event id");
    }

    const result = await eventService.updateEvent(id, req.body, req.user!.id);

    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const deleteEvent: RequestHandler = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, "Invalid event id");
    }

    await eventService.deleteEvent(id, req.user!.id);

    res.status(200).json({
      success: true,
      message: "Event deleted successfully",
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};
