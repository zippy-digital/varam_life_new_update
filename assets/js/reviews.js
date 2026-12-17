const reviewsList = document.querySelector("#public-reviews");
const reviewsStatus = document.querySelector("#reviews-status");
const loadMoreReviewsButton = document.querySelector("#load-more-reviews");
const reviewsSentinel = document.querySelector("#reviews-sentinel");
const reviewsAverage = document.querySelector("#reviews-average");
const reviewsAverageStars = document.querySelector("#reviews-average-stars");
const reviewsCount = document.querySelector("#reviews-count");
const reviewsCountLabel = document.querySelector("#reviews-count-label");
const reviewDialog = document.querySelector("#review-dialog");
const reviewForm = document.querySelector("#review-form");
const reviewFormStatus = document.querySelector("#review-form-status");
const reviewPageSize = 6;
let reviewPage = 0;
let hasMoreReviews = true;
let loadingReviews = false;
let loadedRatingTotal = 0;
let loadedReviewCount = 0;
let hasServerReviewSummary = false;

function escapeReviewText(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function renderReview(review) {
  if (![review.name, review.service, review.description].every((value) => typeof value === "string" && value.trim())) {
    throw new Error("A review is missing required content.");
  }
  const rating = Number(review.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("A review contains an invalid rating.");
  }
  return `<article class="home-review-card" aria-label="Review by ${escapeReviewText(review.name)}, rated ${rating} out of 5 stars">
    <div class="home-review-brand"><img src="images/lotus-mark.svg" alt=""><span>Varam Life Reset</span></div>
    <p class="home-review-description">${escapeReviewText(review.description)}</p>
    <div class="home-review-footer">
      <div class="home-review-footer-person">
        <strong class="home-review-name">${escapeReviewText(review.name)}</strong>
        <span class="home-review-service">${escapeReviewText(review.service)}</span>
      </div>
      <span class="home-review-website">varamlifereset.com</span>
    </div>
  </article>`;
}

function updateReviewsSummary(average, count) {
  reviewsAverage.textContent = count ? average.toFixed(1) : "—";
  reviewsAverageStars.textContent = "★★★★★";
  reviewsAverageStars.style.setProperty("--review-rating-fill", `${count ? (average / 5) * 100 : 0}%`);
  reviewsAverageStars.setAttribute("aria-label", count ? `${average.toFixed(1)} out of 5 stars` : "No reviews yet");
  reviewsCount.textContent = String(count);
  reviewsCountLabel.textContent = count === 1 ? "review" : "reviews";
}

function setReviewsStatus(message, isError = false) {
  reviewsStatus.textContent = message;
  reviewsStatus.hidden = !message;
  reviewsStatus.classList.toggle("is-error", isError);
}

async function loadReviews() {
  if (loadingReviews || !hasMoreReviews) return;
  loadingReviews = true;
  loadMoreReviewsButton.disabled = true;
  setReviewsStatus(reviewPage === 0 ? "Loading reviews…" : "Loading more reviews…");
  try {
    const page = reviewPage + 1;
    const data = await varamApi(`/reviews?status=approved&page=${page}&limit=${reviewPageSize}`);
    if (!Array.isArray(data?.reviews) || typeof data.hasMore !== "boolean") {
      throw new Error("The reviews service returned an invalid response.");
    }
    if (data.hasMore && data.reviews.length === 0) {
      throw new Error("The reviews service returned an empty page with more results available.");
    }
    const rendered = data.reviews.map(renderReview).join("");
    if (page === 1 && data.summary !== undefined) {
      const { averageRating, totalReviews } = data.summary;
      if (!Number.isFinite(averageRating) || averageRating < 0 || averageRating > 5 ||
          !Number.isInteger(totalReviews) || totalReviews < 0 ||
          (totalReviews === 0 && averageRating !== 0)) {
        throw new Error("The reviews service returned an invalid rating summary.");
      }
      hasServerReviewSummary = true;
      updateReviewsSummary(averageRating, totalReviews);
    } else if (!hasServerReviewSummary) {
      loadedRatingTotal += data.reviews.reduce((total, review) => total + Number(review.rating), 0);
      loadedReviewCount += data.reviews.length;
      updateReviewsSummary(
        loadedReviewCount ? loadedRatingTotal / loadedReviewCount : 0,
        loadedReviewCount,
      );
    }
    if (reviewPage === 0) {
      reviewsList.innerHTML = rendered || '<p class="home-reviews-empty">No reviews have been published yet.</p>';
      reviewsList.append(reviewsSentinel);
    } else if (rendered) {
      reviewsList.insertAdjacentHTML("beforeend", rendered);
      reviewsList.append(reviewsSentinel);
    }
    reviewPage = page;
    hasMoreReviews = data.hasMore;
    setReviewsStatus("");
    loadMoreReviewsButton.hidden = !hasMoreReviews;
    loadMoreReviewsButton.textContent = "Load more reviews";
  } catch (error) {
    setReviewsStatus(error.message || "Could not load reviews. Please try again.", true);
    loadMoreReviewsButton.hidden = false;
    loadMoreReviewsButton.textContent = "Try loading reviews again";
  } finally {
    loadingReviews = false;
    loadMoreReviewsButton.disabled = false;
  }
}

document.querySelector("#open-review-form").addEventListener("click", () => {
  reviewFormStatus.hidden = true;
  reviewDialog.showModal();
});
document.querySelector("#close-review-form").addEventListener("click", () => reviewDialog.close());
loadMoreReviewsButton.addEventListener("click", loadReviews);

if ("IntersectionObserver" in window) {
  const reviewObserver = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) loadReviews();
  }, { root: reviewsList, rootMargin: "0px 180px 0px 0px" });
  reviewObserver.observe(reviewsSentinel);
}

reviewForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  reviewFormStatus.hidden = true;
  reviewFormStatus.classList.remove("is-error");
  const submitButton = reviewForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  const payload = Object.fromEntries(new FormData(reviewForm));
  payload.name = payload.name.trim();
  payload.description = payload.description.trim();
  payload.rating = Number(payload.rating);
  payload.consent = reviewForm.elements.consent.checked;
  try {
    await varamApi("/reviews", { method: "POST", body: payload });
    reviewForm.reset();
    reviewFormStatus.textContent = "Thank you. Your review has been submitted and will appear after admin approval.";
    reviewFormStatus.hidden = false;
  } catch (error) {
    reviewFormStatus.textContent = error.message || "Could not submit your review. Please try again.";
    reviewFormStatus.classList.add("is-error");
    reviewFormStatus.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
});

loadReviews();
