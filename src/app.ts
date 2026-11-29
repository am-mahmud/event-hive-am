import express from "express";
import authRouter from "./modules/auth/auth.route";
import globalErrorHandler from "./middleware/error.middleware";
// import eventRouter from "./modules/events/event.route";

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1/auth", authRouter);



// app.use("/api/v1/events", eventRouter);
app.use(globalErrorHandler);



export default app;