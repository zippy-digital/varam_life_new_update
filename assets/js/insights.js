const insightsList = document.querySelector("#insights-list");
const insightsStatus = document.querySelector("#insights-status");
const insightsFeatured = document.querySelector("#insights-featured");
const insightsCategories = document.querySelector("#insights-categories");
const insightsLoadMore = document.querySelector("#insights-load-more");
const insightsSearch = document.querySelector("#insights-search");
const insightsPageSize = 9;
let insights = [];
let insightCategories = [];
let selectedInsightCategory = "";
let insightPage = 0;
let hasMoreInsights = true;
let isLoadingInsights = false;
let insightRequestVersion = 0;
let searchTimer;

function showInsightsStatus(message) {
  insightsStatus.textContent = message;
  insightsStatus.hidden = !message;
}

function renderInsightCategories() {
  const categories = ["", ...insightCategories];
  insightsCategories.innerHTML = categories.map((category) => {
    const active = selectedInsightCategory === category;
    return `<button class="insights-category-chip${active ? " is-active" : ""}" type="button" data-category="${varamInsightUi.escape(category)}" aria-pressed="${active}">${category ? varamInsightUi.escape(category) : "All topics"}</button>`;
  }).join("");
}

function renderPublicInsights() {
  const featured = insights.find((post) => post.featured);
  insightsFeatured.hidden = !featured;
  insightsFeatured.innerHTML = featured ? varamInsightUi.featured(featured) : "";
  const remaining = insights.filter((post) => post !== featured);
  insightsList.innerHTML = remaining.map((post) => varamInsightUi.card(post)).join("");
  if (!insights.length) {
    insightsList.innerHTML = `<div class="insights-empty"><span aria-hidden="true">✳</span><h3>No published insights yet</h3><p>New reflections and practical ideas will appear here soon.</p></div>`;
  }
}

async function loadInsights({ reset = false } = {}) {
  if (isLoadingInsights && !reset) return;
  if (reset) {
    insightRequestVersion += 1;
    isLoadingInsights = false;
    insightPage = 0;
    hasMoreInsights = true;
    insights = [];
    insightsFeatured.hidden = true;
    insightsList.innerHTML = "";
    insightsLoadMore.hidden = true;
  }
  if (!hasMoreInsights) return;
  const requestVersion = ++insightRequestVersion;
  isLoadingInsights = true;
  insightsLoadMore.disabled = true;
  showInsightsStatus(insightPage ? "Loading more insights…" : "Loading insights…");
  const params = new URLSearchParams({
    page: String(insightPage + 1),
    limit: String(insightsPageSize),
  });
  if (selectedInsightCategory) params.set("category", selectedInsightCategory);
  const search = insightsSearch.value.trim();
  if (search) params.set("q", search);
  try {
    const data = await varamApi(`/insights?${params}`);
    if (requestVersion !== insightRequestVersion) return;
    if (!Array.isArray(data?.posts) || !Array.isArray(data.categories) || typeof data.hasMore !== "boolean") {
      throw new Error("The Insights service returned an invalid response.");
    }
    data.posts.forEach((post) => {
      if (typeof post.slug !== "string" || typeof post.title !== "string"
        || typeof post.excerpt !== "string" || typeof post.category !== "string") {
        throw new Error("The Insights service returned an invalid article.");
      }
    });
    insightCategories = data.categories;
    renderInsightCategories();
    insights.push(...data.posts);
    insightPage += 1;
    hasMoreInsights = data.hasMore;
    insightsLoadMore.hidden = !hasMoreInsights;
    insightsLoadMore.textContent = "Load more insights";
    showInsightsStatus(insights.length ? `${insights.length} insight${insights.length === 1 ? "" : "s"} shown` : "");
    renderPublicInsights();
  } catch (error) {
    if (requestVersion !== insightRequestVersion) return;
    showInsightsStatus(error.message || "Insights could not be loaded. Please try again.");
    insightsLoadMore.hidden = false;
    insightsLoadMore.textContent = "Try again";
  } finally {
    if (requestVersion === insightRequestVersion) {
      isLoadingInsights = false;
      insightsLoadMore.disabled = false;
    }
  }
}

insightsCategories.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  selectedInsightCategory = button.dataset.category;
  renderInsightCategories();
  loadInsights({ reset: true });
});

insightsSearch.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadInsights({ reset: true }), 250);
});

insightsLoadMore.addEventListener("click", () => {
  if (hasMoreInsights) loadInsights();
  else loadInsights({ reset: true });
});

loadInsights({ reset: true });
