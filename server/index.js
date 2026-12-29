require("dotenv").config();

const crypto = require("node:crypto");
const nodemailer = require("nodemailer");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const express = require("express");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const sanitizeHtml = require("sanitize-html");
const { pool, initializeDatabase, defaultSettings } = require("./db");

const app = express();
const port = Number(process.env.PORT || 5001);
const jwtSecret = process.env.JWT_SECRET || (
  process.env.NODE_ENV === "production"
    ? ""
    : crypto.randomBytes(48).toString("hex")
);

if (!jwtSecret) throw new Error("JWT_SECRET must be set in production.");
if (!process.env.JWT_SECRET) console.warn("JWT_SECRET was generated for this run; admin sessions will expire when the server restarts.");

const allowedOrigins = new Set(
  (process.env.CLIENT_URL || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const appointmentStatuses = ["Pending", "Confirmed", "Rescheduled", "Completed", "Cancelled", "Rejected"];
const enquiryStatuses = ["New", "In Progress", "Closed"];
const slotStatuses = ["Available", "Blocked"];
const bookingServices = {
  "initial-consultation-assessment": "Initial Consultation / Assessment Session",
  "short-term-solution-focused-counselling": "Short-Term, Solution-Focused Counselling (e.g., 6–12 sessions)",
  "open-ended-integrative-psychotherapy": "Open-Ended / Long-Term Integrative Psychotherapy",
  "single-session-therapy": "Single-Session Therapy (SST) / One-Off Consultations",
  "psychoeducational-skills-workshops": "Psychoeducational & Skills Workshops",
  "themed-support-groups": "Themed Support Groups",
  "experiential-interpersonal-process-groups": "Experiential & Interpersonal Process Groups",
};
const freeBookingServiceIds = new Set(
  (process.env.FREE_BOOKING_SERVICE_IDS || "initial-consultation-assessment")
    .split(",").map((serviceId) => serviceId.trim()).filter(Boolean),
);
const smtpTransport = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  ? nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  })
  : null;

app.disable("x-powered-by");
app.use(helmet());
const standardJsonParser = express.json({ limit: "32kb" });
const insightsJsonParser = express.json({ limit: "512kb" });
const bookingJsonParser = express.json({ limit: "5mb" });
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("This website origin is not allowed by the API."));
  },
  allowedHeaders: ["Content-Type", "Authorization"],
  methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
}));
app.use((req, res, next) => {
  const parser = req.path === "/api/bookings"
    ? bookingJsonParser
    : req.path.startsWith("/api/admin/insights") ? insightsJsonParser : standardJsonParser;
  parser(req, res, next);
});
app.use((req, res, next) => {
  req.body ||= {};
  next();
});

const publicSubmissionLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function requiredText(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    fail(400, `${label} is required and must be no more than ${maxLength} characters.`);
  }
  return value.trim();
}

function optionalText(value, maxLength, fallback = "") {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string" || value.trim().length > maxLength) {
    fail(400, `Text must be no more than ${maxLength} characters.`);
  }
  return value.trim();
}

function validEmail(value) {
  return typeof value === "string"
    && value.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function validTime(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function boundedInteger(value, label, minimum, maximum) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    fail(400, `${label} must be a whole number between ${minimum} and ${maximum}.`);
  }
  return number;
}

function authenticate(req, res, next) {
  authorize(req, res).then((authorized) => {
    if (authorized) next();
  }).catch(next);
}

async function authorize(req, res) {
  const token = req.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    res.status(401).json({ message: "Admin sign-in is required." });
    return false;
  }
  let claims;
  try {
    claims = jwt.verify(token, jwtSecret);
  } catch {
    res.status(401).json({ message: "Your admin session has expired. Please sign in again." });
    return false;
  }
  const { rows } = await pool.query("SELECT id, email FROM admins WHERE id = $1", [claims.sub]);
  if (!rows[0]) {
    res.status(401).json({ message: "Admin account is no longer active." });
    return false;
  }
  req.admin = { id: String(rows[0].id), email: rows[0].email };
  return true;
}

function mapReview(row) {
  return {
    _id: String(row.id),
    name: row.name,
    service: row.service,
    rating: row.rating,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
  };
}

function slugifyInsight(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/g, "");
}

function sanitizeInsightBody(value) {
  if (typeof value !== "string" || value.length > 60000) {
    fail(400, "Article content is required and must be no more than 60,000 characters.");
  }
  const content = sanitizeHtml(value, {
    allowedTags: [
      "h2", "h3", "h4", "p", "div", "br", "hr", "strong", "b", "em", "i", "u", "s",
      "ul", "ol", "li", "blockquote", "a", "img", "pre", "code", "sup", "sub",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      code: ["class"],
      p: ["style"],
      div: ["style"],
      h2: ["style"],
      h3: ["style"],
      h4: ["style"],
      blockquote: ["style"],
    },
    allowedStyles: {
      p: { "text-align": [/^(left|center|right|justify)$/] },
      div: { "text-align": [/^(left|center|right|justify)$/] },
      h2: { "text-align": [/^(left|center|right|justify)$/] },
      h3: { "text-align": [/^(left|center|right|justify)$/] },
      h4: { "text-align": [/^(left|center|right|justify)$/] },
      blockquote: { "text-align": [/^(left|center|right|justify)$/] },
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attributes) => ({
        tagName,
        attribs: {
          ...attributes,
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
    },
  }).trim();
  const text = sanitizeHtml(content, { allowedTags: [], allowedAttributes: {} }).trim();
  if (!text) fail(400, "Add some written content to the article.");
  return content;
}

function normalizeInsightImageUrl(value) {
  const imageUrl = optionalText(value, 2048);
  if (!imageUrl) return "";
  if (/[\u0000-\u0020\\]/.test(imageUrl) || imageUrl.startsWith("//")) {
    fail(400, "Cover image must be an HTTPS URL or a site-relative path.");
  }
  if (imageUrl.startsWith("/")) return imageUrl;
  try {
    const url = new URL(imageUrl);
    if (url.protocol !== "https:" || url.username || url.password) {
      fail(400, "Cover image must use HTTPS or a site-relative path.");
    }
  } catch (error) {
    if (error.status) throw error;
    fail(400, "Cover image must be a valid HTTPS URL or a site-relative path.");
  }
  return imageUrl;
}

function normalizeInsightInput(body, authorFallback) {
  const title = requiredText(body.title, "Title", 180);
  const slugSource = typeof body.slug === "string" && body.slug.trim() ? body.slug : title;
  const slug = slugifyInsight(slugSource);
  if (!slug) fail(400, "Add a URL-friendly article slug.");
  const status = body.status || "draft";
  if (!["draft", "published"].includes(status)) {
    fail(400, "Article status must be draft or published.");
  }
  if (body.featured !== undefined && typeof body.featured !== "boolean") {
    fail(400, "Featured must be true or false.");
  }
  let publishAt = null;
  if (body.publishAt !== undefined && body.publishAt !== null && body.publishAt !== "") {
    if (typeof body.publishAt !== "string"
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(body.publishAt)
      || Number.isNaN(Date.parse(body.publishAt))) {
      fail(400, "Publish date must include a valid date, time, and timezone.");
    }
    publishAt = new Date(body.publishAt).toISOString();
  }
  const tags = body.tags === undefined ? [] : body.tags;
  if (!Array.isArray(tags) || tags.length > 10
    || tags.some((tag) => typeof tag !== "string" || tag.trim().length > 32)) {
    fail(400, "Use up to 10 tags, each no longer than 32 characters.");
  }
  const coverImageUrl = normalizeInsightImageUrl(body.coverImageUrl);
  const coverImageAlt = optionalText(body.coverImageAlt, 180);
  if (coverImageUrl && !coverImageAlt) {
    fail(400, "Add descriptive alt text for the cover image.");
  }
  const excerpt = requiredText(body.excerpt, "Excerpt", 400);
  return {
    title,
    slug,
    excerpt,
    content: sanitizeInsightBody(body.content),
    category: requiredText(body.category, "Category", 60),
    tags: [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))],
    coverImageUrl,
    coverImageAlt,
    author: optionalText(body.author, 100, authorFallback || "Varam Life Reset"),
    status,
    featured: body.featured === true,
    seoTitle: optionalText(body.seoTitle, 180, title),
    seoDescription: optionalText(body.seoDescription, 320, excerpt),
    publishAt,
  };
}

function mapInsight(row, includeContent = false) {
  const content = row.content || "";
  const textSource = content.replace(/<\/(?:h[2-4]|p|div|li|blockquote|pre)>|<br\s*\/?>/gi, " ");
  const plainText = sanitizeHtml(textSource, { allowedTags: [], allowedAttributes: {} });
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  return {
    _id: String(row.id),
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    ...(includeContent ? { content } : {}),
    category: row.category,
    tags: row.tags || [],
    coverImageUrl: row.cover_image_url,
    coverImageAlt: row.cover_image_alt,
    author: row.author,
    status: row.status,
    featured: row.featured,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    publishAt: row.publish_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    readMinutes: Math.max(1, Math.ceil(wordCount / 220)),
  };
}

function mapEnquiry(row) {
  return {
    _id: String(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone,
    subject: row.subject,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapAppointment(row) {
  return {
    _id: String(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone,
    service: row.service,
    date: row.session_date,
    time: row.start_time,
    durationMinutes: row.duration_minutes,
    mode: row.mode,
    status: row.status,
    paymentStatus: row.payment_status,
    hasPaymentScreenshot: Boolean(row.has_payment_screenshot ?? row.payment_screenshot),
    meetingLink: row.meeting_link || "",
    confirmationSentAt: row.confirmation_sent_at || null,
    source: row.source,
    createdAt: row.created_at,
  };
}

function readPaymentScreenshot(value) {
  if (typeof value !== "string") fail(400, "Upload a payment screenshot before submitting the booking.");
  const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) fail(400, "Use a PNG, JPG, or WebP payment screenshot.");
  const [, mimeType, encoded] = match;
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.length > 3 * 1024 * 1024) fail(400, "Payment screenshots must be 3 MB or smaller.");
  const signatures = {
    "image/png": bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/jpeg": bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    "image/webp": bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
  };
  if (!signatures[mimeType]) fail(400, "The uploaded file does not match its image type.");
  return { bytes, mimeType };
}

function requireConfirmationEmail() {
  if (!smtpTransport || !(process.env.EMAIL_FROM || process.env.SMTP_USER)) {
    fail(503, "Payment can be verified after Gmail SMTP credentials are configured in the backend environment.");
  }
}

async function emailBookingConfirmation(appointment) {
  requireConfirmationEmail();
  await smtpTransport.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: appointment.email,
    subject: "Your Varam Life Reset session is confirmed",
    text: [
      `Hello ${appointment.name},`,
      "",
      `Your ${appointment.service} session is confirmed for ${appointment.date} at ${appointment.time}.`,
      `Session format: ${appointment.mode}.`,
      appointment.meetingLink ? `Meeting link: ${appointment.meetingLink}` : "",
      "",
      "Warmly,",
      "Varam Life Reset",
    ].filter(Boolean).join("\n"),
  });
}

function mapSlot(row) {
  return {
    _id: String(row.id),
    date: row.session_date,
    time: row.start_time,
    durationMinutes: row.duration_minutes,
    mode: row.mode,
    label: row.label,
    status: row.status,
  };
}

function slotFitsAvailability(settings, date, time, duration) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const hours = settings.weeklyHours.find((item) => item.day === day);
  if (!hours?.open) return false;
  const start = timeToMinutes(time);
  if (start < timeToMinutes(hours.startTime) || start + duration > timeToMinutes(hours.endTime)) return false;
  return !settings.blockedRanges.some((range) => (
    range.date === date
      && start < timeToMinutes(range.endTime)
      && start + duration > timeToMinutes(range.startTime)
  ));
}

function timeToMinutes(value) {
  const [hour, minute] = value.slice(0, 5).split(":").map(Number);
  return hour * 60 + minute;
}

function minutesToTime(value) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

function isFutureSlot(date, time, timezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const currentDateTime = `${parts.find((part) => part.type === "year").value}-${parts.find((part) => part.type === "month").value}-${parts.find((part) => part.type === "day").value}T${parts.find((part) => part.type === "hour").value}:${parts.find((part) => part.type === "minute").value}`;
  return `${date}T${time.slice(0, 5)}` > currentDateTime;
}

function weeklySlotTimes(settings, date, duration) {
  if (!settings.sessionDurations.includes(duration)) return [];
  const hours = settings.weeklyHours.find((item) => item.day === new Date(`${date}T12:00:00Z`).getUTCDay());
  if (!hours?.open) return [];
  const interval = Math.min(...settings.sessionDurations);
  const times = [];
  for (let start = timeToMinutes(hours.startTime); start + duration <= timeToMinutes(hours.endTime); start += interval) {
    const time = minutesToTime(start);
    if (slotFitsAvailability(settings, date, time, duration)) times.push(time);
  }
  return times;
}

async function getBookingSettings() {
  const { rows } = await pool.query("SELECT setting_value FROM app_settings WHERE setting_key = 'booking'");
  return rows[0]?.setting_value || defaultSettings;
}

function getPaymentInstructions(settings = {}) {
  return settings.paymentInstructions || process.env.PAYMENT_INSTRUCTIONS
    || "Please pay by UK bank transfer using the payment details provided by the practice, then upload your payment confirmation.";
}

async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.post("/api/auth/login", publicSubmissionLimit, async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const { rows } = await pool.query("SELECT id, email, password_hash FROM admins WHERE email = $1", [email]);
  const admin = rows[0];
  if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
    return res.status(401).json({ message: "Email or password is incorrect." });
  }
  const token = jwt.sign({ sub: String(admin.id), email: admin.email }, jwtSecret, { expiresIn: "12h" });
  return res.json({ token });
});

app.get("/api/auth/me", authenticate, (req, res) => {
  res.json({ email: req.admin.email });
});

app.patch("/api/auth/password", authenticate, async (req, res) => {
  const currentPassword = req.body.currentPassword;
  const newPassword = req.body.newPassword;
  if (typeof currentPassword !== "string" || !currentPassword.length
    || typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 200) {
    return res.status(400).json({ message: "Enter your current password and choose a new password with at least 12 characters." });
  }
  const { rows } = await pool.query("SELECT password_hash FROM admins WHERE id = $1", [req.admin.id]);
  if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
    return res.status(400).json({ message: "Your current password is incorrect." });
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await pool.query("UPDATE admins SET password_hash = $1 WHERE id = $2", [passwordHash, req.admin.id]);
  return res.json({ message: "Your admin password has been changed." });
});

app.get("/api/insights", async (req, res) => {
  const page = boundedInteger(req.query.page || 1, "Page", 1, 1000000);
  const limit = boundedInteger(req.query.limit || 9, "Page size", 1, 30);
  const category = optionalText(req.query.category, 60);
  const search = optionalText(req.query.q, 100);
  const conditions = ["status = 'published'", "publish_at <= NOW()"];
  const values = [];
  if (category) {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    values.push(pattern);
    conditions.push(`(title ILIKE $${values.length} OR excerpt ILIKE $${values.length}
      OR category ILIKE $${values.length} OR array_to_string(tags, ' ') ILIKE $${values.length})`);
  }
  const where = `WHERE ${conditions.join(" AND ")}`;
  const pageValues = [...values, limit + 1, (page - 1) * limit];
  const [postsResult, categoriesResult] = await Promise.all([
    pool.query(
      `SELECT id, title, slug, excerpt, content, category, tags,
              cover_image_url, cover_image_alt, author, status, featured,
              seo_title, seo_description, publish_at, created_at, updated_at
         FROM insight_posts ${where}
        ORDER BY featured DESC, publish_at DESC, id DESC
        LIMIT $${pageValues.length - 1} OFFSET $${pageValues.length}`,
      pageValues,
    ),
    pool.query(
      `SELECT DISTINCT category FROM insight_posts
        WHERE status = 'published' AND publish_at <= NOW()
        ORDER BY category`,
    ),
  ]);
  const hasMore = postsResult.rows.length > limit;
  const posts = (hasMore ? postsResult.rows.slice(0, limit) : postsResult.rows)
    .map((row) => mapInsight(row));
  return res.json({
    posts,
    categories: categoriesResult.rows.map((row) => row.category),
    hasMore,
    page,
  });
});

app.get("/api/insights/:slug", async (req, res) => {
  const slug = requiredText(req.params.slug, "Article slug", 180);
  const { rows } = await pool.query(
    `SELECT id, title, slug, excerpt, content, category, tags,
            cover_image_url, cover_image_alt, author, status, featured,
            seo_title, seo_description, publish_at, created_at, updated_at
       FROM insight_posts
      WHERE slug = $1 AND status = 'published' AND publish_at <= NOW()`,
    [slug],
  );
  if (!rows[0]) return res.status(404).json({ message: "Insight not found." });
  return res.json(mapInsight(rows[0], true));
});

app.get("/api/admin/insights", authenticate, async (req, res) => {
  const status = req.query.status || "all";
  if (!["all", "draft", "published"].includes(status)) {
    return res.status(400).json({ message: "Invalid article status filter." });
  }
  const page = boundedInteger(req.query.page || 1, "Page", 1, 1000000);
  const limit = boundedInteger(req.query.limit || 50, "Page size", 1, 100);
  const search = optionalText(req.query.q, 100);
  const conditions = [];
  const values = [];
  if (status !== "all") {
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search.replace(/[\\%_]/g, "\\$&")}%`);
    conditions.push(`(title ILIKE $${values.length} OR slug ILIKE $${values.length}
      OR excerpt ILIKE $${values.length} OR category ILIKE $${values.length}
      OR array_to_string(tags, ' ') ILIKE $${values.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  values.push(limit + 1, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT id, title, slug, excerpt, category, tags, cover_image_url,
            cover_image_alt, author, status, featured, seo_title,
            seo_description, publish_at, created_at, updated_at
       FROM insight_posts ${where}
      ORDER BY updated_at DESC, id DESC
      LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  const hasMore = rows.length > limit;
  return res.json({
    posts: (hasMore ? rows.slice(0, limit) : rows).map((row) => mapInsight(row)),
    hasMore,
    page,
  });
});

app.get("/api/admin/insights/:id", authenticate, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, title, slug, excerpt, content, category, tags,
            cover_image_url, cover_image_alt, author, status, featured,
            seo_title, seo_description, publish_at, created_at, updated_at
       FROM insight_posts WHERE id = $1`,
    [req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ message: "Insight not found." });
  return res.json(mapInsight(rows[0], true));
});

app.post("/api/admin/insights", authenticate, async (req, res) => {
  const post = normalizeInsightInput(req.body, "Varam Life Reset");
  const publishAt = post.status === "published" ? post.publishAt || new Date().toISOString() : post.publishAt;
  const { rows } = await pool.query(
    `INSERT INTO insight_posts
       (title, slug, excerpt, content, category, tags, cover_image_url,
        cover_image_alt, author, status, featured, seo_title,
        seo_description, publish_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING id, title, slug, excerpt, content, category, tags,
               cover_image_url, cover_image_alt, author, status, featured,
               seo_title, seo_description, publish_at, created_at, updated_at`,
    [
      post.title, post.slug, post.excerpt, post.content, post.category, post.tags,
      post.coverImageUrl, post.coverImageAlt, post.author, post.status, post.featured,
      post.seoTitle, post.seoDescription, publishAt,
    ],
  );
  return res.status(201).json(mapInsight(rows[0], true));
});

app.put("/api/admin/insights/:id", authenticate, async (req, res) => {
  const post = normalizeInsightInput(req.body, "Varam Life Reset");
  const publishAt = post.status === "published" ? post.publishAt || new Date().toISOString() : post.publishAt;
  const { rows } = await pool.query(
    `UPDATE insight_posts
        SET title = $1, slug = $2, excerpt = $3, content = $4, category = $5,
            tags = $6, cover_image_url = $7, cover_image_alt = $8, author = $9,
            status = $10, featured = $11, seo_title = $12, seo_description = $13,
            publish_at = $14, updated_at = NOW()
      WHERE id = $15
      RETURNING id, title, slug, excerpt, content, category, tags,
                cover_image_url, cover_image_alt, author, status, featured,
                seo_title, seo_description, publish_at, created_at, updated_at`,
    [
      post.title, post.slug, post.excerpt, post.content, post.category, post.tags,
      post.coverImageUrl, post.coverImageAlt, post.author, post.status, post.featured,
      post.seoTitle, post.seoDescription, publishAt, req.params.id,
    ],
  );
  if (!rows[0]) return res.status(404).json({ message: "Insight not found." });
  return res.json(mapInsight(rows[0], true));
});

app.delete("/api/admin/insights/:id", authenticate, async (req, res) => {
  const result = await pool.query("DELETE FROM insight_posts WHERE id = $1", [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: "Insight not found." });
  return res.status(204).end();
});

app.get("/api/reviews", async (req, res) => {
  const status = req.query.status || "approved";
  const isAdminQuery = status !== "approved";
  if (isAdminQuery && !(await authorize(req, res))) return;
  if (!["approved", "pending", "rejected", "all"].includes(status)) {
    return res.status(400).json({ message: "Invalid review status filter." });
  }
  const page = boundedInteger(req.query.page || 1, "Page", 1, 1000000);
  const limit = boundedInteger(req.query.limit || 6, "Page size", 1, 100);
  const values = [];
  let where = "";
  if (status !== "all") {
    values.push(status);
    where = "WHERE status = $1";
  }
  values.push(limit + 1, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT id, name, service, rating, description, status, created_at
       FROM reviews ${where}
      ORDER BY created_at DESC, id DESC
      LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  let summary;
  if (status === "approved" && page === 1) {
    const { rows: summaryRows } = await pool.query(
      `SELECT COUNT(*)::int AS total_reviews,
              COALESCE(AVG(rating), 0)::float8 AS average_rating
         FROM reviews
        WHERE status = 'approved'`,
    );
    summary = {
      averageRating: summaryRows[0].average_rating,
      totalReviews: summaryRows[0].total_reviews,
    };
  }
  const hasMore = rows.length > limit;
  const reviews = (hasMore ? rows.slice(0, limit) : rows).map(mapReview);
  return res.json({ reviews, hasMore, page, ...(summary ? { summary } : {}) });
});

app.post("/api/reviews", publicSubmissionLimit, async (req, res) => {
  const name = requiredText(req.body.name, "Name", 80);
  const service = requiredText(req.body.service, "Service", 160);
  const description = requiredText(req.body.description, "Review", 2000);
  const rating = boundedInteger(req.body.rating, "Rating", 1, 5);
  if (req.body.consent !== true) return res.status(400).json({ message: "Consent is required before submitting a review." });
  const { rows } = await pool.query(
    `INSERT INTO reviews (name, service, rating, description, consent)
     VALUES ($1, $2, $3, $4, TRUE)
     RETURNING id, name, service, rating, description, status, created_at`,
    [name, service, rating, description],
  );
  return res.status(201).json(mapReview(rows[0]));
});

app.patch("/api/reviews/:id", authenticate, async (req, res) => {
  const status = req.body.status;
  if (!["approved", "rejected"].includes(status)) return res.status(400).json({ message: "Status must be approved or rejected." });
  const { rows } = await pool.query(
    `UPDATE reviews SET status = $1 WHERE id = $2
     RETURNING id, name, service, rating, description, status, created_at`,
    [status, req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ message: "Review not found." });
  return res.json(mapReview(rows[0]));
});

app.delete("/api/reviews/:id", authenticate, async (req, res) => {
  const result = await pool.query("DELETE FROM reviews WHERE id = $1", [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: "Review not found." });
  return res.status(204).end();
});

app.post("/api/contact", publicSubmissionLimit, async (req, res) => {
  const name = requiredText(req.body.name, "Name", 120);
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
  const message = requiredText(req.body.message, "Message", 4000);
  if (req.body.consent !== true) return res.status(400).json({ message: "Consent is required before submitting an enquiry." });
  const { rows } = await pool.query(
    `INSERT INTO enquiries (name, email, phone, subject, message)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, phone, subject, message, status, created_at`,
    [
      name, email, optionalText(req.body.phone, 50),
      optionalText(req.body.subject, 240), message,
    ],
  );
  return res.status(201).json(mapEnquiry(rows[0]));
});

app.get("/api/enquiries", authenticate, async (req, res) => {
  const { rows } = await pool.query(
    "SELECT id, name, email, phone, subject, message, status, created_at FROM enquiries ORDER BY created_at DESC, id DESC",
  );
  return res.json(rows.map(mapEnquiry));
});

app.patch("/api/enquiries/:id", authenticate, async (req, res) => {
  if (!enquiryStatuses.includes(req.body.status)) return res.status(400).json({ message: "Invalid enquiry status." });
  const { rows } = await pool.query(
    `UPDATE enquiries SET status = $1 WHERE id = $2
     RETURNING id, name, email, phone, subject, message, status, created_at`,
    [req.body.status, req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ message: "Enquiry not found." });
  return res.json(mapEnquiry(rows[0]));
});

app.delete("/api/enquiries/:id", authenticate, async (req, res) => {
  const result = await pool.query("DELETE FROM enquiries WHERE id = $1", [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: "Enquiry not found." });
  return res.status(204).end();
});

app.get("/api/booking-options", async (req, res) => {
  const settings = await getBookingSettings();
  return res.json({
    sessionDurations: settings.sessionDurations,
    timezone: settings.timezone,
    freeServiceIds: settings.freeServiceIds || [...freeBookingServiceIds],
    paymentInstructions: getPaymentInstructions(settings),
  });
});

app.get("/api/slots", async (req, res) => {
  const date = req.query.date;
  const duration = boundedInteger(req.query.durationMinutes, "Duration", 15, 240);
  const mode = req.query.mode;
  if (mode !== undefined && !["Online", "In-person"].includes(mode)) {
    return res.status(400).json({ message: "Choose a valid session format." });
  }
  if (!validDate(date)) return res.status(400).json({ message: "Choose a valid date." });
  const settings = await getBookingSettings();
  const [slotResult, appointmentResult] = await Promise.all([
    pool.query(
      `SELECT to_char(start_time, 'HH24:MI') AS time, mode, status, capacity, booked_count
       FROM appointment_slots
      WHERE session_date = $1::date AND duration_minutes = $2
        AND ($3::text IS NULL OR mode = $3 OR mode = 'Both')
      ORDER BY (mode = $3) DESC, start_time`,
      [date, duration, mode || null],
    ),
    pool.query(
      `SELECT to_char(start_time, 'HH24:MI') AS time, duration_minutes
         FROM appointments
        WHERE session_date = $1::date AND status NOT IN ('Cancelled', 'Rejected')`,
      [date],
    ),
  ]);
  const slotsByTime = new Map();
  for (const slot of slotResult.rows) {
    const time = slot.time.slice(0, 5);
    slotsByTime.set(time, [...(slotsByTime.get(time) || []), slot]);
  }
  const appointmentRows = appointmentResult.rows;
  const candidates = new Set(weeklySlotTimes(settings, date, duration));
  for (const slot of slotResult.rows) {
    if (slot.status === "Available" && slot.booked_count < slot.capacity
      && slotFitsAvailability(settings, date, slot.time, duration)) {
      candidates.add(slot.time.slice(0, 5));
    }
  }
  const available = [...candidates].filter((time) => {
    if (!isFutureSlot(date, time, settings.timezone) || !slotFitsAvailability(settings, date, time, duration)) return false;
    const matchingSlots = slotsByTime.get(time) || [];
    const openSlots = matchingSlots.filter((slot) => slot.status === "Available" && slot.booked_count < slot.capacity);
    if (matchingSlots.length && !openSlots.length) return false;
    const capacity = openSlots[0]?.capacity ?? settings.capacityPerSlot;
    const start = timeToMinutes(time);
    const overlappingAppointments = appointmentRows.filter((appointment) => {
      const appointmentStart = timeToMinutes(appointment.time);
      return start < appointmentStart + appointment.duration_minutes
        && appointmentStart < start + duration;
    });
    if (overlappingAppointments.some((appointment) => (
      appointment.time.slice(0, 5) !== time || appointment.duration_minutes !== duration
    ))) return false;
    return overlappingAppointments.length < capacity;
  }).sort();
  return res.json(available.map((time) => ({ time })));
});

app.post("/api/bookings", publicSubmissionLimit, async (req, res) => {
  const name = requiredText(req.body.name, "Name", 120);
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
  const phone = requiredText(req.body.phone, "Phone", 50);
  const service = requiredText(req.body.service, "Service", 160);
  const serviceId = requiredText(req.body.serviceId, "Service", 80);
  if (bookingServices[serviceId] !== service) return res.status(400).json({ message: "Choose a valid service." });
  const date = req.body.date;
  const time = req.body.time;
  if (!validDate(date) || !validTime(time)) return res.status(400).json({ message: "Choose a valid booking date and time." });
  const duration = boundedInteger(req.body.durationMinutes, "Duration", 15, 240);
  const mode = ["Online", "In-person"].includes(req.body.mode) ? req.body.mode : "Online";
  if (req.body.consent !== true) return res.status(400).json({ message: "Consent is required before submitting a booking request." });
  const settings = await getBookingSettings();
  const configuredFreeServices = new Set(settings.freeServiceIds || [...freeBookingServiceIds]);
  const paymentRequired = !configuredFreeServices.has(serviceId);
  const paymentScreenshot = paymentRequired ? readPaymentScreenshot(req.body.paymentScreenshot) : null;
  if (!settings.sessionDurations.includes(duration)
    || !slotFitsAvailability(settings, date, time, duration)
    || !isFutureSlot(date, time, settings.timezone)) {
    return res.status(409).json({ message: "That time is outside the current booking availability." });
  }
  const booking = await withTransaction(async (client) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('varam_booking'), hashtext($1))",
      [date],
    );
    const { rows: matchingSlots } = await client.query(
      `SELECT id, capacity, booked_count, mode, status FROM appointment_slots
        WHERE session_date = $1::date AND start_time = $2::time
          AND duration_minutes = $3 AND (mode = $4 OR mode = 'Both')
        ORDER BY (mode = $4) DESC FOR UPDATE`,
      [date, time, duration, mode],
    );
    let slot = matchingSlots.find((item) => item.status === "Available" && item.booked_count < item.capacity);
    if (matchingSlots.length && !slot) {
      fail(409, "That time is no longer available. Please choose another slot.");
    }
    if (!slot && !weeklySlotTimes(settings, date, duration).includes(time)) {
      fail(409, "That time is no longer available. Please choose another slot.");
    }
    const { rows: dayAppointments } = await client.query(
      `SELECT to_char(start_time, 'HH24:MI') AS time, duration_minutes
         FROM appointments
        WHERE session_date = $1::date AND status NOT IN ('Cancelled', 'Rejected')
        FOR UPDATE`,
      [date],
    );
    const start = timeToMinutes(time);
    const overlappingAppointments = dayAppointments.filter((appointment) => {
      const appointmentStart = timeToMinutes(appointment.time);
      return start < appointmentStart + appointment.duration_minutes
        && appointmentStart < start + duration;
    });
    if (overlappingAppointments.some((appointment) => (
      appointment.time.slice(0, 5) !== time || appointment.duration_minutes !== duration
    ))) {
      fail(409, "That time overlaps with another appointment. Please choose another slot.");
    }
    const capacity = slot?.capacity ?? settings.capacityPerSlot;
    if (overlappingAppointments.length >= capacity) {
      fail(409, "That time is no longer available. Please choose another slot.");
    }
    if (!slot) {
      await client.query(
        `INSERT INTO appointment_slots
          (session_date, start_time, duration_minutes, mode, capacity)
         VALUES ($1::date, $2::time, $3, 'Both', $4)
         ON CONFLICT (session_date, start_time, duration_minutes, mode) DO NOTHING`,
        [date, time, duration, settings.capacityPerSlot],
      );
      const { rows } = await client.query(
        `SELECT id, capacity, booked_count, status FROM appointment_slots
          WHERE session_date = $1::date AND start_time = $2::time
            AND duration_minutes = $3 AND mode = 'Both'
          FOR UPDATE`,
        [date, time, duration],
      );
      slot = rows[0];
      if (!slot || slot.status !== "Available" || slot.booked_count >= slot.capacity) {
        fail(409, "That time is no longer available. Please choose another slot.");
      }
    }
    const { rows } = await client.query(
      `INSERT INTO appointments
        (name, email, phone, service, session_date, start_time, duration_minutes, mode, message, slot_id,
         payment_status, payment_screenshot, payment_screenshot_mime)
       VALUES ($1, $2, $3, $4, $5::date, $6::time, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id, name, email, phone, service, session_date::text AS session_date,
         to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
         payment_status, source, created_at, payment_screenshot IS NOT NULL AS has_payment_screenshot,
         meeting_link, confirmation_sent_at`,
      [
        name, email, phone, service, date, time, duration, mode,
        optionalText(req.body.message, 1000), slot.id,
        paymentRequired ? "Pending Verification" : "Not Required",
        paymentScreenshot?.bytes ?? null, paymentScreenshot?.mimeType ?? "",
      ],
    );
    await client.query(
      `UPDATE appointment_slots
          SET booked_count = booked_count + 1,
              status = CASE WHEN booked_count + 1 >= capacity THEN 'Booked' ELSE status END
        WHERE id = $1`,
      [slot.id],
    );
    return mapAppointment(rows[0]);
  });
  return res.status(201).json({ message: "Booking request received.", appointment: booking });
});

app.get("/api/appointments/settings", authenticate, async (req, res) => {
  const settings = await getBookingSettings();
  return res.json({ ...settings, paymentInstructions: getPaymentInstructions(settings) });
});

app.put("/api/appointments/settings", authenticate, async (req, res) => {
  const settings = req.body;
  if (!Array.isArray(settings.weeklyHours) || settings.weeklyHours.length !== 7
    || !Array.isArray(settings.sessionDurations) || !settings.sessionDurations.length
    || !Array.isArray(settings.blockedRanges)
    || (settings.freeServiceIds !== undefined && !Array.isArray(settings.freeServiceIds))) {
    return res.status(400).json({ message: "Booking settings are incomplete." });
  }
  const freeServiceIds = [...new Set(settings.freeServiceIds || [...freeBookingServiceIds])];
  if (freeServiceIds.some((serviceId) => typeof serviceId !== "string" || !Object.hasOwn(bookingServices, serviceId))) {
    return res.status(400).json({ message: "Choose valid services for free bookings." });
  }
  const weeklyHours = settings.weeklyHours.map((hour, index) => {
    if (Number(hour.day) !== index || typeof hour.open !== "boolean"
      || !validTime(hour.startTime) || !validTime(hour.endTime) || hour.endTime <= hour.startTime) {
      fail(400, "Each weekday needs a valid open/closed state and time range.");
    }
    return { day: index, open: hour.open, startTime: hour.startTime, endTime: hour.endTime };
  });
  const sessionDurations = [...new Set(settings.sessionDurations.map((value) => boundedInteger(value, "Session duration", 15, 240)))].sort((a, b) => a - b);
  const capacityPerSlot = boundedInteger(settings.capacityPerSlot, "Capacity", 1, 100);
  const timezone = requiredText(settings.timezone, "Timezone", 80);
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    fail(400, "Enter a valid time zone, such as Asia/Kolkata.");
  }
  const blockedRanges = settings.blockedRanges.map((range) => {
    if (!validDate(range.date) || !validTime(range.startTime) || !validTime(range.endTime) || range.endTime <= range.startTime) {
      fail(400, "Each blocked period needs a valid date and time range.");
    }
    return {
      date: range.date,
      startTime: range.startTime,
      endTime: range.endTime,
      label: optionalText(range.label, 120),
    };
  });
  const paymentInstructions = settings.paymentInstructions === undefined
    ? getPaymentInstructions()
    : requiredText(settings.paymentInstructions, "Payment instructions", 600);
  const updated = { timezone, weeklyHours, sessionDurations, capacityPerSlot, blockedRanges, freeServiceIds, paymentInstructions };
  const { rows } = await pool.query(
    `INSERT INTO app_settings (setting_key, setting_value) VALUES ('booking', $1::jsonb)
     ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value
     RETURNING setting_value`,
    [JSON.stringify(updated)],
  );
  return res.json(rows[0].setting_value);
});

app.get("/api/appointments/:id/payment-proof", authenticate, async (req, res) => {
  const { rows } = await pool.query(
    "SELECT payment_screenshot, payment_screenshot_mime FROM appointments WHERE id = $1",
    [req.params.id],
  );
  if (!rows[0]?.payment_screenshot) return res.status(404).json({ message: "Payment screenshot not found." });
  res.set({
    "Content-Type": rows[0].payment_screenshot_mime,
    "Content-Disposition": "inline; filename=payment-screenshot",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return res.send(rows[0].payment_screenshot);
});

app.get("/api/appointments", authenticate, async (req, res) => {
  const [appointmentResult, slotResult, summaryResult] = await Promise.all([
    pool.query(
      `SELECT id, name, email, phone, service, session_date::text AS session_date,
        to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
        payment_status, source, created_at, payment_screenshot IS NOT NULL AS has_payment_screenshot,
        meeting_link, confirmation_sent_at
       FROM appointments ORDER BY session_date DESC, start_time DESC, id DESC`,
    ),
    pool.query(
      `SELECT id, session_date::text AS session_date, to_char(start_time, 'HH24:MI') AS start_time,
        duration_minutes, mode, label, status
       FROM appointment_slots ORDER BY session_date, start_time`,
    ),
    pool.query(
      `SELECT
        COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
        COUNT(*) FILTER (WHERE payment_status = 'Pending Verification')::int AS payment_review,
        COUNT(*) FILTER (WHERE status = 'Confirmed' AND session_date >= CURRENT_DATE)::int AS confirmed,
        COUNT(*) FILTER (WHERE session_date = CURRENT_DATE)::int AS today_count,
        COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed
       FROM appointments`,
    ),
  ]);
  const { rows: slotCount } = await pool.query(
    "SELECT COUNT(*)::int AS available FROM appointment_slots WHERE status = 'Available' AND booked_count < capacity AND session_date >= CURRENT_DATE",
  );
  return res.json({
    appointments: appointmentResult.rows.map(mapAppointment),
    slots: slotResult.rows.map(mapSlot),
    summary: { ...summaryResult.rows[0], availableSlots: slotCount[0].available },
  });
});

app.post("/api/appointments", authenticate, async (req, res) => {
  const appointment = req.body;
  const name = requiredText(appointment.name, "Name", 120);
  const email = typeof appointment.email === "string" ? appointment.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
  const service = requiredText(appointment.service, "Service", 160);
  if (!validDate(appointment.date) || !validTime(appointment.time)) return res.status(400).json({ message: "Choose a valid appointment date and time." });
  const duration = boundedInteger(appointment.durationMinutes, "Duration", 15, 240);
  const mode = ["Online", "In-person", "Both"].includes(appointment.mode) ? appointment.mode : "Online";
  const status = appointmentStatuses.includes(appointment.status) ? appointment.status : "Confirmed";
  const { rows } = await pool.query(
    `INSERT INTO appointments
      (name, email, phone, service, session_date, start_time, duration_minutes, mode, status, payment_status, source)
     VALUES ($1, $2, $3, $4, $5::date, $6::time, $7, $8, $9, $10, 'Admin')
     RETURNING id, name, email, phone, service, session_date::text AS session_date,
       to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
       payment_status, source, created_at`,
    [
      name, email, optionalText(appointment.phone, 50), service, appointment.date, appointment.time,
      duration, mode, status, optionalText(appointment.paymentStatus, 30, "Unpaid"),
    ],
  );
  return res.status(201).json(mapAppointment(rows[0]));
});

app.post("/api/appointments/:id/verify-payment", authenticate, async (req, res) => {
  requireConfirmationEmail();
  const { rows: currentRows } = await pool.query(
    `SELECT id, name, email, service, session_date::text AS session_date,
      to_char(start_time, 'HH24:MI') AS start_time, mode, slot_id, status,
      payment_status, payment_screenshot IS NOT NULL AS has_payment_screenshot
     FROM appointments WHERE id = $1`,
    [req.params.id],
  );
  const current = currentRows[0];
  if (!current) return res.status(404).json({ message: "Appointment not found." });
  if (!current.has_payment_screenshot) return res.status(409).json({ message: "This booking has no payment screenshot to verify." });
  const meetingLink = optionalText(req.body.meetingLink, 1000);
  if (current.mode === "Online") {
    let meetingUrl;
    try { meetingUrl = new URL(meetingLink); } catch { fail(400, "Enter the online meeting link before confirming this booking."); }
    if (meetingUrl.protocol !== "https:") fail(400, "The meeting link must use HTTPS.");
  }

  const { rows } = await pool.query(
    `UPDATE appointments
        SET payment_status = 'Verified', status = 'Confirmed', meeting_link = $1, confirmation_sent_at = NULL
      WHERE id = $2
      RETURNING id, name, email, phone, service, session_date::text AS session_date,
        to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
        payment_status, source, created_at, payment_screenshot IS NOT NULL AS has_payment_screenshot,
        meeting_link, confirmation_sent_at`,
    [meetingLink, req.params.id],
  );
  const appointment = mapAppointment(rows[0]);
  try {
    await emailBookingConfirmation(appointment);
    await pool.query("UPDATE appointments SET confirmation_sent_at = NOW() WHERE id = $1", [req.params.id]);
    appointment.confirmationSentAt = new Date().toISOString();
  } catch (error) {
    console.error("Booking confirmation email failed:", error.message);
    return res.status(502).json({ message: "Payment is verified and the booking is confirmed, but the confirmation email could not be sent. Check Gmail SMTP settings and use Resend confirmation." });
  }
  return res.json(appointment);
});

app.post("/api/appointments/:id/confirm-free", authenticate, async (req, res) => {
  requireConfirmationEmail();
  const { rows: currentRows } = await pool.query(
    `SELECT id, payment_status, source, mode, status FROM appointments WHERE id = $1`,
    [req.params.id],
  );
  const current = currentRows[0];
  if (!current) return res.status(404).json({ message: "Appointment not found." });
  if (current.source !== "Website" || current.payment_status !== "Not Required") {
    return res.status(409).json({ message: "This booking is not marked as a free session." });
  }
  if (current.status !== "Pending") return res.status(409).json({ message: "Only pending free bookings can be confirmed here." });
  const meetingLink = optionalText(req.body.meetingLink, 1000);
  if (current.mode === "Online") {
    let meetingUrl;
    try { meetingUrl = new URL(meetingLink); } catch { fail(400, "Enter the online meeting link before confirming this booking."); }
    if (meetingUrl.protocol !== "https:") fail(400, "The meeting link must use HTTPS.");
  }
  const { rows } = await pool.query(
    `UPDATE appointments SET status = 'Confirmed', meeting_link = $1, confirmation_sent_at = NULL
      WHERE id = $2
      RETURNING id, name, email, phone, service, session_date::text AS session_date,
        to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
        payment_status, source, created_at, payment_screenshot IS NOT NULL AS has_payment_screenshot,
        meeting_link, confirmation_sent_at`,
    [meetingLink, req.params.id],
  );
  const appointment = mapAppointment(rows[0]);
  try {
    await emailBookingConfirmation(appointment);
    await pool.query("UPDATE appointments SET confirmation_sent_at = NOW() WHERE id = $1", [req.params.id]);
    appointment.confirmationSentAt = new Date().toISOString();
  } catch (error) {
    console.error("Free booking confirmation email failed:", error.message);
    return res.status(502).json({ message: "The free booking is confirmed, but its confirmation email could not be sent. Check Gmail SMTP settings and use Resend confirmation." });
  }
  return res.json(appointment);
});

app.post("/api/appointments/:id/resend-confirmation", authenticate, async (req, res) => {
  requireConfirmationEmail();
  const { rows } = await pool.query(
    `SELECT id, name, email, service, session_date::text AS session_date,
      to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
      payment_status, source, created_at, payment_screenshot IS NOT NULL AS has_payment_screenshot,
      meeting_link, confirmation_sent_at
     FROM appointments WHERE id = $1`,
    [req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ message: "Appointment not found." });
  if (rows[0].status !== "Confirmed" || !["Verified", "Not Required"].includes(rows[0].payment_status)) {
    return res.status(409).json({ message: "Verify payment or confirm this free booking before sending its confirmation." });
  }
  const appointment = mapAppointment(rows[0]);
  await emailBookingConfirmation(appointment);
  await pool.query("UPDATE appointments SET confirmation_sent_at = NOW() WHERE id = $1", [req.params.id]);
  return res.json({ ...appointment, confirmationSentAt: new Date().toISOString() });
});

app.patch("/api/appointments/:id", authenticate, async (req, res) => {
  if (!appointmentStatuses.includes(req.body.status)) return res.status(400).json({ message: "Invalid appointment status." });
  const appointment = await withTransaction(async (client) => {
    const { rows: currentRows } = await client.query(
      "SELECT id, status, slot_id, source, payment_status, meeting_link FROM appointments WHERE id = $1 FOR UPDATE",
      [req.params.id],
    );
    const current = currentRows[0];
    if (!current) return null;
    if (req.body.status === "Confirmed" && current.source === "Website"
      && (!["Verified", "Not Required"].includes(current.payment_status) || !current.meeting_link)) {
      fail(409, "Verify payment and add the meeting link before confirming this booking.");
    }
    const releasing = !["Cancelled", "Rejected"].includes(current.status) && ["Cancelled", "Rejected"].includes(req.body.status);
    const restoring = ["Cancelled", "Rejected"].includes(current.status) && !["Cancelled", "Rejected"].includes(req.body.status);
    if (current.slot_id && releasing) {
      await client.query(
        `UPDATE appointment_slots
            SET booked_count = GREATEST(booked_count - 1, 0),
                status = CASE WHEN status = 'Booked' THEN 'Available' ELSE status END
          WHERE id = $1`,
        [current.slot_id],
      );
    }
    if (current.slot_id && restoring) {
      const { rows: slotRows } = await client.query(
        "SELECT id, booked_count, capacity, status FROM appointment_slots WHERE id = $1 FOR UPDATE",
        [current.slot_id],
      );
      if (!slotRows[0] || slotRows[0].status === "Blocked" || slotRows[0].booked_count >= slotRows[0].capacity) {
        fail(409, "The original time slot is no longer available.");
      }
      await client.query(
        `UPDATE appointment_slots SET booked_count = booked_count + 1,
          status = CASE WHEN booked_count + 1 >= capacity THEN 'Booked' ELSE status END WHERE id = $1`,
        [current.slot_id],
      );
    }
    const { rows } = await client.query(
      `UPDATE appointments
          SET status = $1,
              payment_status = CASE
                WHEN payment_status = 'Pending Verification' AND $1 IN ('Cancelled', 'Rejected') THEN $1
                ELSE payment_status
              END
        WHERE id = $2
       RETURNING id, name, email, phone, service, session_date::text AS session_date,
         to_char(start_time, 'HH24:MI') AS start_time, duration_minutes, mode, status,
         payment_status, source, created_at`,
      [req.body.status, req.params.id],
    );
    return mapAppointment(rows[0]);
  });
  if (!appointment) return res.status(404).json({ message: "Appointment not found." });
  return res.json(appointment);
});

app.delete("/api/appointments/:id", authenticate, async (req, res) => {
  const deleted = await withTransaction(async (client) => {
    const { rows } = await client.query("DELETE FROM appointments WHERE id = $1 RETURNING slot_id, status", [req.params.id]);
    const appointment = rows[0];
    if (!appointment) return false;
    if (appointment.slot_id && !["Cancelled", "Rejected"].includes(appointment.status)) {
      await client.query(
        `UPDATE appointment_slots
            SET booked_count = GREATEST(booked_count - 1, 0),
                status = CASE WHEN status = 'Booked' THEN 'Available' ELSE status END
          WHERE id = $1`,
        [appointment.slot_id],
      );
    }
    return true;
  });
  if (!deleted) return res.status(404).json({ message: "Appointment not found." });
  return res.status(204).end();
});

app.post("/api/appointments/slots", authenticate, async (req, res) => {
  const date = req.body.date;
  const time = req.body.time;
  if (!validDate(date) || !validTime(time)) return res.status(400).json({ message: "Choose a valid slot date and time." });
  const duration = boundedInteger(req.body.durationMinutes, "Duration", 15, 240);
  const mode = ["Both", "Online", "In-person"].includes(req.body.mode) ? req.body.mode : "Both";
  const settings = await getBookingSettings();
  const { rows } = await pool.query(
    `INSERT INTO appointment_slots
      (session_date, start_time, duration_minutes, mode, label, capacity)
     VALUES ($1::date, $2::time, $3, $4, $5, $6)
     RETURNING id, session_date::text AS session_date, to_char(start_time, 'HH24:MI') AS start_time,
       duration_minutes, mode, label, status`,
    [date, time, duration, mode, optionalText(req.body.label, 120), settings.capacityPerSlot],
  );
  return res.status(201).json(mapSlot(rows[0]));
});

app.patch("/api/appointments/slots/:id", authenticate, async (req, res) => {
  if (!slotStatuses.includes(req.body.status)) return res.status(400).json({ message: "Slot status must be Available or Blocked." });
  const { rows } = await pool.query(
    `UPDATE appointment_slots SET status = $1 WHERE id = $2
     RETURNING id, session_date::text AS session_date, to_char(start_time, 'HH24:MI') AS start_time,
       duration_minutes, mode, label, status`,
    [req.body.status, req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ message: "Time slot not found." });
  return res.json(mapSlot(rows[0]));
});

app.delete("/api/appointments/slots/:id", authenticate, async (req, res) => {
  const result = await pool.query("DELETE FROM appointment_slots WHERE id = $1", [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: "Time slot not found." });
  return res.status(204).end();
});

app.use((req, res) => res.status(404).json({ message: "API route not found." }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === "23505") return res.status(409).json({ message: "That record already exists." });
  if (error.code === "22P02" || error.code === "22007" || error.code === "22008") {
    return res.status(400).json({ message: "One or more submitted values are invalid." });
  }
  console.error(error);
  return res.status(error.status || 500).json({
    message: error.status ? error.message : "The server could not complete the request.",
  });
});

async function start() {
  await initializeDatabase();
  app.listen(port, () => console.log(`Varam API listening on http://localhost:${port}`));
}

if (require.main === module) {
  start().catch(async (error) => {
    console.error("Could not start the Varam API:", error.message);
    await pool.end();
    process.exitCode = 1;
  });
}

module.exports = { app, start };
