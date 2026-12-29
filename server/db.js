const { Pool } = require("pg");

const pool = new Pool(process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
    host: process.env.PGHOST || "/tmp",
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || "varam",
    user: process.env.PGUSER || process.env.USER,
    password: process.env.PGPASSWORD || undefined,
  });

const defaultSettings = {
  timezone: "Asia/Kolkata",
  weeklyHours: Array.from({ length: 7 }, (_, day) => ({
    day, open: day >= 1 && day <= 5, startTime: "09:00", endTime: "17:00",
  })),
  sessionDurations: [30, 60],
  capacityPerSlot: 1,
  blockedRanges: [],
  freeServiceIds: ["initial-consultation-assessment"],
};

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id BIGSERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      service VARCHAR(160) NOT NULL,
      rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
      description VARCHAR(2000) NOT NULL,
      consent BOOLEAN NOT NULL CHECK (consent),
      status VARCHAR(10) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS reviews_status_created_idx ON reviews(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS insight_posts (
      id BIGSERIAL PRIMARY KEY,
      title VARCHAR(180) NOT NULL,
      slug VARCHAR(180) NOT NULL UNIQUE,
      excerpt VARCHAR(400) NOT NULL,
      content TEXT NOT NULL,
      category VARCHAR(60) NOT NULL,
      tags TEXT[] NOT NULL DEFAULT '{}',
      cover_image_url TEXT NOT NULL DEFAULT '',
      cover_image_alt VARCHAR(180) NOT NULL DEFAULT '',
      author VARCHAR(100) NOT NULL DEFAULT 'Varam Life Reset',
      status VARCHAR(12) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published')),
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      seo_title VARCHAR(180) NOT NULL,
      seo_description VARCHAR(320) NOT NULL,
      publish_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS insight_posts_public_idx
      ON insight_posts(featured DESC, publish_at DESC, id DESC)
      WHERE status = 'published';
    CREATE INDEX IF NOT EXISTS insight_posts_category_idx
      ON insight_posts(category, publish_at DESC)
      WHERE status = 'published';
    CREATE TABLE IF NOT EXISTS enquiries (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(254) NOT NULL,
      phone VARCHAR(50) NOT NULL DEFAULT '',
      subject VARCHAR(240) NOT NULL DEFAULT '',
      message VARCHAR(4000) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'New'
        CHECK (status IN ('New', 'In Progress', 'Closed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS enquiries_created_idx ON enquiries(created_at DESC);
    CREATE TABLE IF NOT EXISTS appointment_slots (
      id BIGSERIAL PRIMARY KEY,
      session_date DATE NOT NULL,
      start_time TIME NOT NULL,
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 15 AND 240),
      mode VARCHAR(20) NOT NULL DEFAULT 'Both'
        CHECK (mode IN ('Both', 'Online', 'In-person')),
      label VARCHAR(120) NOT NULL DEFAULT '',
      status VARCHAR(20) NOT NULL DEFAULT 'Available'
        CHECK (status IN ('Available', 'Blocked', 'Booked')),
      capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 100),
      booked_count INTEGER NOT NULL DEFAULT 0 CHECK (booked_count >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (session_date, start_time, duration_minutes, mode)
    );
    CREATE TABLE IF NOT EXISTS appointments (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(254) NOT NULL,
      phone VARCHAR(50) NOT NULL DEFAULT '',
      service VARCHAR(160) NOT NULL,
      session_date DATE NOT NULL,
      start_time TIME NOT NULL,
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 15 AND 240),
      mode VARCHAR(20) NOT NULL DEFAULT 'Online'
        CHECK (mode IN ('Online', 'In-person', 'Both')),
      status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled', 'Rejected')),
      payment_status VARCHAR(30) NOT NULL DEFAULT 'Unpaid',
      source VARCHAR(20) NOT NULL DEFAULT 'Website',
      message VARCHAR(1000) NOT NULL DEFAULT '',
      slot_id BIGINT REFERENCES appointment_slots(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_screenshot BYTEA;
    ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_screenshot_mime VARCHAR(40) NOT NULL DEFAULT '';
    ALTER TABLE appointments ADD COLUMN IF NOT EXISTS meeting_link TEXT NOT NULL DEFAULT '';
    ALTER TABLE appointments ADD COLUMN IF NOT EXISTS confirmation_sent_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS appointments_date_idx ON appointments(session_date, start_time);
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key VARCHAR(40) PRIMARY KEY,
      setting_value JSONB NOT NULL
    );
  `);
  await pool.query(
    "INSERT INTO app_settings (setting_key, setting_value) VALUES ('booking', $1::jsonb) ON CONFLICT (setting_key) DO NOTHING",
    [JSON.stringify(defaultSettings)],
  );
}

module.exports = { pool, initializeDatabase, defaultSettings };
