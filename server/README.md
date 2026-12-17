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

For production, configure `DATABASE_URL` or the `PG*` variables, set a persistent random `JWT_SECRET`, and set the allowed frontend origin in `CLIENT_URL`. Do not use the development-generated JWT secret in production.

## API areas

- Admin authentication: `/api/auth/login`, `/api/auth/me`
- Reviews: public submission and approved review pagination; admin approval, rejection, and deletion
- Enquiries: public submission; admin status updates and deletion
- Appointments: public booking requests and available slots generated from weekly hours (optionally filtered by session format); admin appointment and manual slot management
- Booking availability: public duration and timezone lookup; admin weekly hours, durations, capacity, timezone, and blocked periods
