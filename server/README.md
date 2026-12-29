# Varam API

## Local setup

PostgreSQL must be running. Copy `.env.example` to `.env` and set the PostgreSQL connection values for your machine. The API creates its tables and default booking settings at startup.

```sh
createdb varam
cp .env.example .env
# Set PGUSER (and PGPASSWORD if your local PostgreSQL requires it).
npm install
npm run create-admin
npm run dev
```

`create-admin` asks for an email and a password (minimum 12 characters). The password is entered without echo and stored as a bcrypt hash. There is no default admin account.

The API listens on `http://localhost:5001/api`; set `CLIENT_URL` to the frontend origin. The local HTML site runs at `http://localhost:5173`.

## Booking payment verification and email

Paid public bookings require a PNG, JPG, or WebP payment screenshot (up to 3 MB). The screenshot is stored in PostgreSQL and can only be viewed by an authenticated admin. The free Initial Consultation skips payment upload. In Admin → Appointments, review a paid booking's screenshot, enter the online meeting URL, and choose **Verify payment and email confirmation**. For a free booking, enter the meeting URL and choose **Confirm free booking and email client**. The meeting link is emailed after SMTP sends successfully. Add a verified HTTPS meeting URL such as a Zoom or Google Meet link.

Manage free services in Admin → Booking Availability. Selected services skip payment and screenshot upload; admins still confirm them and send the client the meeting link. `FREE_BOOKING_SERVICE_IDS` in `.env` sets the initial default (currently `initial-consultation-assessment`). For Gmail, configure these values in `.env` using a Gmail App Password (keep it private): `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER`, and `SMTP_PASS`. `EMAIL_FROM` is optional and defaults to `SMTP_USER`. Set `PAYMENT_INSTRUCTIONS` to the practice's actual UK payment details before accepting paid bookings; the example file contains a reminder placeholder, not usable account details. Restart the API after editing `.env`.

The admin can resend a confirmation email if delivery fails. A booking can’t be marked confirmed through the regular status selector until payment is verified and a meeting link is stored.

For production, configure `DATABASE_URL` or the `PG*` variables, set a persistent random `JWT_SECRET`, and set the allowed frontend origin in `CLIENT_URL`. Do not use the development-generated JWT secret in production.

## API areas

- Admin authentication: `/api/auth/login`, `/api/auth/me`
- Reviews: public submission and approved review pagination; admin approval, rejection, and deletion
- Enquiries: public submission; admin status updates and deletion
- Appointments: public booking requests and available slots generated from weekly hours (optionally filtered by session format); admin appointment and manual slot management
- Booking availability: public duration and timezone lookup; admin weekly hours, durations, capacity, timezone, and blocked periods
