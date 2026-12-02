# EventHive API

Event and ticket booking backend built with Node.js, Express, TypeScript and PostgreSQL.

Organizers can create and manage events. Attendees can browse events, book tickets and cancel bookings. Seats are tracked automatically.

## Links

| | |
|---|---|
| Live API | https://event-hive-am.vercel.app/|
| GitHub Repo | https://github.com/am-mahmud/event-hive-am |
| Interview Video | https://drive.google.com/drive/folders/1oqxLxxYpaPfPjsv8xzl9vEI9e_vz9g8M?usp=sharing |

## Tech Stack

- Node.js and TypeScript
- Express 
- PostgreSQL with the `pg` driver 
- JSON Web Token (`jsonwebtoken`) for authentication
- `bcryptjs` for password hashing
- Custom `AppError` class and a centralized error handler

## Features

- Signup and login with JWT
- Two roles: `attendee` and `organizer`
- Organizers create, update and delete their own events
- Public event list with search (case-insensitive, on title or description)
- Ticket booking with seat validation and automatic price calculation
- Organizers cannot book their own events
- Booking cancellation gives the seats back
- Seat recalculation when an event's `total_seats` is updated
- Events with confirmed bookings cannot be deleted

## Setup
 
1. Clone the repo
```bash
git clone https://github.com/yourusername/event-hive-am.git
cd event-hive-am
```
 
2. Install packages
```bash
npm install
```
 
3. Create a `.env` file in the project root (see below)

4. Run in development
```bash
npm run dev
```
 
5. Build and run
```bash
npm run build
npm start
```
## Environment Variables
 
Add below key to `.env` and fill the values.
 
```dotenv
PORT=0000
DATABASE_URL=postgresql://user:password@host:5432/dbname
JWT_SECRET=secret_key
JWT_EXPIRES_IN=0d
```

## Database Tables

**users**: `id`, `name`, `email` (unique), `password` (hashed), `role` (`attendee` or `organizer`), `created_at`, `updated_at`

**events**: `id`, `title`, `description`, `category`, `date`, `location`, `total_seats` (> 0), `available_seats` (0 to `total_seats`), `price` (>= 0), `organizer_id` (FK), `created_at`, `updated_at`

**bookings**: `id`, `event_id` (FK, cascade delete), `attendee_id` (FK), `tickets_booked` (> 0), `total_price`, `status` (`confirmed` or `cancelled`), `created_at`, `updated_at`

Rules are enforced in the database with `CHECK`, `UNIQUE`, `NOT NULL` and foreign key constraints.

## Authentication

Protected endpoints need a JWT in the `Authorization` header. Both formats work:

```
Authorization: Bearer <JWT_TOKEN>
Authorization: <JWT_TOKEN>
```

JWT payload: `{ "id": <user id>, "role": "<role>" }`

- Missing, malformed, expired or invalid token returns `401`
- Valid token with the wrong role returns `403`

## Response Format

Success:

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

Error:

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [{ "field": "tickets_booked", "message": "Must be at least 1" }]
}
```

## API Endpoints

Base URL: `/api/v1`

| # | Method | Endpoint | Access |
|---|---|---|---|
| 1 | POST | `/auth/signup` | Public |
| 2 | POST | `/auth/login` | Public |
| 3 | POST | `/events` | Organizer |
| 4 | GET | `/events` | Public |
| 5 | GET | `/events/:id` | Public |
| 6 | PATCH | `/events/:id` | Organizer (owner) |
| 7 | DELETE | `/events/:id` | Organizer (owner) |
| 8 | POST | `/bookings` | Attendee or Organizer |
| 9 | GET | `/bookings` | Any logged-in user |
| 10 | PATCH | `/bookings/:id/cancel` | Booking owner |

---

### 1. Signup

`POST /api/v1/auth/signup`

Request body (`role` is optional, defaults to `attendee`):

```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```

Success `201`:

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "role": "organizer",
    "created_at": "2026-11-15T09:00:00.000Z",
    "updated_at": "2026-11-15T09:00:00.000Z"
  }
}
```

Errors: `400` validation failure, `409` email already registered

---

### 2. Login

`POST /api/v1/auth/login`

Request body:

```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```

Success `200`:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer"
    }
  }
}
```

Errors: `400` validation failure, `401` invalid email or password

---

### 3. Create Event

`POST /api/v1/events` (organizer only)

Request body:

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```

Success `201`: returns the event with `available_seats` equal to `total_seats` and `organizer_id` taken from the token.

Errors: `400` validation failure, `401` missing or invalid token, `403` not an organizer

---

### 4. Get All Events

`GET /api/v1/events` or `GET /api/v1/events?search=TypeScript`

- `search` (optional): case-insensitive partial match on `title` or `description`
- Newest events first
- An empty result returns `200` with `"data": []`

Success `200`: array of events.

---

### 5. Get Single Event

`GET /api/v1/events/:id`

Success `200`: the event with an `organizer` object (`id`, `name`, `email`).

Errors: `400` invalid id, `404` event not found

---

### 6. Update Event

`PATCH /api/v1/events/:id` (organizer who owns the event)

Updatable fields: `title`, `description`, `category`, `date`, `location`, `total_seats`, `price`. At least one is required.

Request body example:

```json
{
  "title": "TypeScript Masterclass",
  "total_seats": 60
}
```

Seat rule: when `total_seats` changes, `available_seats = new_total_seats - confirmed tickets sold`. If this is negative, the request is rejected with `400`. Changing `price` affects only future bookings.

Success `200`: the updated event.

Errors: `400` validation failure, empty body or `total_seats` below tickets sold, `401`, `403` not the owner, `404` event not found

---

### 7. Delete Event

`DELETE /api/v1/events/:id` (organizer who owns the event)

An event with confirmed bookings cannot be deleted. Cancelled bookings are removed together with the event.

Success `200`:

```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```

Errors: `400` event has confirmed bookings, `401`, `403` not the owner, `404` event not found

---

### 8. Book Tickets

`POST /api/v1/bookings` (attendee or organizer)

Request body:

```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```

Rules, checked in this order:

1. Event not found returns `404`
2. Organizer booking their own event returns `403`
3. Event date already passed returns `400`
4. Not enough seats returns `400`
5. `total_price = price * tickets_booked`, seats are reduced, booking is saved as `confirmed`

Success `201`:

```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "confirmed",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T11:15:00.000Z"
  }
}
```

---

### 9. Get My Bookings

`GET /api/v1/bookings` (any logged-in user)

Returns only the bookings of the logged-in user, newest first. An empty list returns `200` with `"data": []`.

Success `200`:

```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "TypeScript Masterclass",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub"
      },
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z"
    }
  ]
}
```

---

### 10. Cancel Booking

`PATCH /api/v1/bookings/:id/cancel` (owner of the booking)

Rules, checked in this order:

1. Booking not found returns `404`, booking of another user returns `403`
2. Already cancelled returns `409`
3. Event date already passed returns `400`
4. Status becomes `cancelled` and the tickets go back to `available_seats`

Success `200`: the booking with `"status": "cancelled"`.

Errors: `400` invalid id or event already passed, `401`, `403`, `404`, `409`

---

## HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Successful GET, PATCH, DELETE |
| 201 | Resource created |
| 400 | Validation failure, insufficient seats, event passed, delete blocked |
| 401 | Missing, invalid or expired token |
| 403 | Wrong role, or resource owned by someone else |
| 404 | Resource not found |
| 409 | Duplicate email, booking already cancelled |
| 500 | Unexpected server error |

## Error Handling

Errors are thrown with the custom `AppError` class (status code, message and an optional `errors` list). Controllers pass them to `next(error)`, and one global error handler sends the response in the standard format. Raw SQL errors and stack traces are never sent to the client.

## Author

Asif Mahmud
