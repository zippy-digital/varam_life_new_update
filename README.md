# Varam Life Reset — HTML version

This folder is a separate, hand-authored HTML/CSS/JavaScript version of the Varam site. It does not use React or Vite.

## Pages

- `index.html` — Home
- `about.html` — About
- `services.html` and `service.html` — Services and service details
- `approach.html` — My Approach
- `therapist.html` — Meet the Therapist
- `contact.html` — Enquiry and booking
- `admin/login.html`, `admin/dashboard.html`, `admin/appointments.html`, `admin/availability.html` — Admin pages
- `admin/reviews.html` — Admin review moderation
- `insights.html` and `insight.html` — Published articles and article details
- `admin/insights.html` — Blog writing, draft, scheduling, and publishing workspace

## Run locally

From this directory, start a static server:

```sh
python3 -m http.server 5173
```

Open `http://localhost:5173`. To use contact, booking, reviews, Insights, or admin features, also run the existing API server on port `5001`. The API must allow the static site's origin through its `CLIENT_URL` CORS setting. The default API address is `http://localhost:5001/api`; deployments use `/api`. Set `window.VARAM_API_BASE` before `assets/js/api.js` loads to use another API address.

The API source and PostgreSQL setup are in this folder's [`server/README.md`](./server/README.md). Create an admin account with `npm run create-admin` before signing into the admin pages.

## Booking flow

The site's “Book a Session” links open a shared calendar and time-slot dialog without navigating away. Visitors choose a date, duration, and session format, then enter their service and contact details. Available start times are generated from the admin-managed weekly hours, durations, capacity, and blocked periods; manually added slots are also supported. Bookings reserve capacity and prevent overlapping appointments. If today has no remaining times, the dialog selects the next day with availability. The scenic dialog shifts from morning through sunset to night based on the selected session time, and the displayed clock and timezone follow the booking settings.

## Reviews API

The website's review UI expects the API to provide:

- `POST /reviews` — accept `name`, `service`, `rating` (1–5), `description`, and `consent: true`; create the review with `status: "pending"`.
- `GET /reviews?status=approved&page=1&limit=6` — return `{ reviews, hasMore, summary }` on page 1, containing only approved reviews, newest first. The summary includes the average rating and total approved review count; the homepage appends pages as visitors scroll.
- `GET /reviews?status=all&page=1&limit=100` — admin-only; return `{ reviews, hasMore }` across pending, approved, and rejected reviews.
- `PATCH /reviews/:id` — admin-only; accept `{ status: "approved" | "rejected" }`.
- `DELETE /reviews/:id` — admin-only; permanently remove a review.

Admin routes must require the existing bearer-token authentication. The API should validate and constrain all submitted fields, require consent, and never publish a review until an administrator approves it.

## Insights and blog

Administrators can create and edit articles in `admin/insights.html`. The editor supports formatted text, headings, lists, quotes, links, and inline images; it also includes categories, tags, accessible cover images, featured articles, drafts, scheduled publishing, and SEO title/description fields. Article HTML is sanitized by the API before it is stored or returned.

- `GET /insights?page=1&limit=9` — return published articles, available categories, and pagination; optional `q` and `category` filters are supported.
- `GET /insights/:slug` — return one published article.
- `GET /admin/insights?status=all&page=1&limit=50` — admin-only article list; status may be `all`, `draft`, or `published`.
- `GET /admin/insights/:id` — admin-only article detail.
- `POST /admin/insights` and `PUT /admin/insights/:id` — admin-only article creation and editing.
- `DELETE /admin/insights/:id` — admin-only permanent deletion.

Set status to `published` and choose a future publish date/time to schedule an article. It will become public automatically when that time is reached; drafts remain private.
