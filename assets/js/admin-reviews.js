const adminReviewList = document.querySelector("#admin-review-list");
const adminReviewStatus = document.querySelector("#admin-reviews-status");
const adminLoadMoreButton = document.querySelector("#admin-load-more");
const adminReviewPageSize = 100;
let adminReviews = [];
let adminReviewPage = 0;
let adminHasMoreReviews = true;
let loadingAdminReviews = false;

function escapeAdminReviewText(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function showAdminReviewStatus(message, isError = false) {
  adminReviewStatus.textContent = message;
  adminReviewStatus.hidden = !message;
  adminReviewStatus.classList.toggle("is-error", isError);
}

function validateAdminReview(review) {
  const rating = Number(review.rating);
  if (typeof review._id !== "string" || !review._id.trim()
    || ![review.name, review.service, review.description].every((value) => typeof value === "string" && value.trim())
    || !Number.isInteger(rating) || rating < 1 || rating > 5
    || !["pending", "approved", "rejected"].includes(review.status)) {
    throw new Error("The reviews service returned an invalid review.");
  }
}

function renderAdminReviews() {
  const filter = document.querySelector("#review-status-filter").value;
  const filtered = adminReviews.filter((review) => filter === "all" || review.status === filter);
  adminReviewList.innerHTML = filtered.length ? filtered.map((review) => {
    const rating = Number(review.rating);
    const date = review.createdAt ? new Date(review.createdAt).toLocaleDateString() : "Date unavailable";
    return `<article class="admin-review-card" data-review-id="${escapeAdminReviewText(review._id)}">
      <div class="admin-review-top">
        <div>
          <strong>${escapeAdminReviewText(review.name)}</strong>
          <span class="admin-review-stars" aria-label="${rating} out of 5 stars">${"★".repeat(rating)}${"☆".repeat(5 - rating)}</span>
        </div>
        <span class="admin-review-badge is-${escapeAdminReviewText(review.status)}">${escapeAdminReviewText(review.status)}</span>
      </div>
      <p class="admin-review-description">${escapeAdminReviewText(review.description)}</p>
      <p class="admin-review-meta">${escapeAdminReviewText(review.service)} · ${escapeAdminReviewText(date)}</p>
      <div class="admin-review-actions">
        ${review.status !== "approved" ? '<button type="button" class="button button-dark" data-review-action="approved">Approve</button>' : ""}
        ${review.status !== "rejected" ? '<button type="button" class="button button-outline" data-review-action="rejected">Reject</button>' : ""}
        <button type="button" class="delete-button" data-review-delete>Delete</button>
      </div>
    </article>`;
  }).join("") : '<p class="admin-empty-text">No reviews match this status.</p>';

  adminReviewList.querySelectorAll("[data-review-action]").forEach((button) => {
    button.addEventListener("click", async () => {
      const card = button.closest("[data-review-id]");
      button.disabled = true;
      try {
        await varamApi(`/reviews/${encodeURIComponent(card.dataset.reviewId)}`, {
          method: "PATCH",
          body: { status: button.dataset.reviewAction },
        });
        const review = adminReviews.find((item) => item._id === card.dataset.reviewId);
        review.status = button.dataset.reviewAction;
        showAdminReviewStatus(`Review ${button.dataset.reviewAction}.`);
        renderAdminReviews();
      } catch (error) {
        button.disabled = false;
        showAdminReviewStatus(error.message || "Could not update this review.", true);
      }
    });
  });

  adminReviewList.querySelectorAll("[data-review-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      const card = button.closest("[data-review-id]");
      if (!confirm("Permanently delete this review?")) return;
      button.disabled = true;
      try {
        await varamApi(`/reviews/${encodeURIComponent(card.dataset.reviewId)}`, { method: "DELETE" });
        adminReviews = adminReviews.filter((review) => review._id !== card.dataset.reviewId);
        showAdminReviewStatus("Review deleted.");
        renderAdminReviews();
      } catch (error) {
        button.disabled = false;
        showAdminReviewStatus(error.message || "Could not delete this review.", true);
      }
    });
  });
}

async function loadAdminReviews() {
  if (loadingAdminReviews || !adminHasMoreReviews) return;
  loadingAdminReviews = true;
  adminLoadMoreButton.disabled = true;
  showAdminReviewStatus(adminReviewPage === 0 ? "Loading reviews…" : "Loading more reviews…");
  try {
    const page = adminReviewPage + 1;
    const data = await varamApi(`/reviews?status=all&page=${page}&limit=${adminReviewPageSize}`);
    if (!Array.isArray(data?.reviews) || typeof data.hasMore !== "boolean") {
      throw new Error("The reviews service returned an invalid response.");
    }
    data.reviews.forEach(validateAdminReview);
    adminReviews.push(...data.reviews);
    adminReviewPage = page;
    adminHasMoreReviews = data.hasMore;
    adminLoadMoreButton.hidden = !adminHasMoreReviews;
    showAdminReviewStatus("");
    renderAdminReviews();
  } catch (error) {
    showAdminReviewStatus(error.message || "Could not load reviews.", true);
    adminLoadMoreButton.hidden = false;
  } finally {
    loadingAdminReviews = false;
    adminLoadMoreButton.disabled = false;
  }
}

async function startAdminReviews() {
  try {
    await varamApi("/auth/me");
    await loadAdminReviews();
  } catch (error) {
    localStorage.removeItem("varam_admin_token");
    showAdminReviewStatus(error.message || "Please sign in as an admin.", true);
    setTimeout(() => { location.href = "login.html"; }, 800);
  }
}

document.querySelector("#review-status-filter").addEventListener("change", renderAdminReviews);
adminLoadMoreButton.addEventListener("click", loadAdminReviews);
startAdminReviews();
