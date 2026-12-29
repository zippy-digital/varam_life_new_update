const adminInsightList = document.querySelector("#admin-insight-list");
const adminInsightStatus = document.querySelector("#admin-insights-status");
const adminInsightEditorPanel = document.querySelector("#insight-editor-panel");
const adminInsightForm = document.querySelector("#insight-form");
const adminInsightContent = document.querySelector("#insight-content-input");
const adminInsightToolbar = document.querySelector(".insight-editor-toolbar");
const adminInsightPreview = document.querySelector("#insight-live-preview");
const adminInsightLoadMore = document.querySelector("#admin-insights-load-more");
const adminInsightSearch = document.querySelector("#admin-insight-search");
const adminInsightStatusFilter = document.querySelector("#admin-insight-status-filter");
const adminInsightPageSize = 50;
let adminInsights = [];
let adminInsightPage = 0;
let adminInsightsHaveMore = true;
let adminInsightsLoading = false;
let adminInsightRequestVersion = 0;
let editingInsightId = "";
let slugWasEdited = false;
let insightFormIsDirty = false;
let adminInsightSearchTimer;

function escapeAdminInsight(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function showAdminInsightStatus(message, isError = false) {
  adminInsightStatus.textContent = message;
  adminInsightStatus.hidden = !message;
  adminInsightStatus.classList.toggle("is-error", isError);
}

function insightEffectiveStatus(post) {
  if (post.status === "published" && post.publishAt && new Date(post.publishAt) > new Date()) return "Scheduled";
  return post.status === "published" ? "Published" : "Draft";
}

function renderAdminInsights() {
  const search = adminInsightSearch.value.trim().toLowerCase();
  const filtered = adminInsights.filter((post) => {
    const matchesSearch = !search || [post.title, post.slug, post.category, ...(post.tags || [])]
      .some((value) => String(value).toLowerCase().includes(search));
    return matchesSearch;
  });
  if (!filtered.length) {
    const emptyMessage = search
      ? "No articles match your search."
      : adminInsightStatusFilter.value === "all"
        ? "No articles yet. Create your first insight to get started."
        : `No ${adminInsightStatusFilter.value} articles found.`;
    adminInsightList.innerHTML = `<p class="admin-empty-text">${emptyMessage}</p>`;
    return;
  }
  adminInsightList.innerHTML = filtered.map((post) => {
    const state = insightEffectiveStatus(post);
    const stateClass = state.toLowerCase();
    const tags = (post.tags || []).slice(0, 4).map((tag) => `<span>${escapeAdminInsight(tag)}</span>`).join("");
    const date = post.updatedAt ? new Date(post.updatedAt).toLocaleDateString() : "Recently";
    const viewLink = state === "Published"
      ? `<a class="text-link" href="../insight.html?slug=${encodeURIComponent(post.slug)}" target="_blank" rel="noopener">View ↗</a>`
      : "";
    return `<article class="admin-insight-row" data-insight-id="${escapeAdminInsight(post._id)}">
      <div class="admin-insight-row-copy">
        <div class="admin-insight-row-meta"><span class="admin-insight-badge is-${stateClass}">${state}</span><span>${escapeAdminInsight(post.category)}</span>${post.featured ? '<span class="admin-insight-featured-mark">Featured</span>' : ""}</div>
        <h3>${escapeAdminInsight(post.title)}</h3>
        <p>${escapeAdminInsight(post.excerpt)}</p>
        <div class="admin-insight-row-bottom"><span>Updated ${escapeAdminInsight(date)}</span><div class="admin-insight-row-tags">${tags}</div></div>
      </div>
      <div class="admin-insight-row-actions">${viewLink}<button class="button button-outline" type="button" data-insight-edit>Edit</button><button class="delete-button" type="button" data-insight-delete>Delete</button></div>
    </article>`;
  }).join("");
}

async function loadAdminInsights({ reset = false } = {}) {
  if (adminInsightsLoading && !reset) return;
  if (reset) {
    adminInsightRequestVersion += 1;
    adminInsightsLoading = false;
    adminInsights = [];
    adminInsightPage = 0;
    adminInsightsHaveMore = true;
    adminInsightList.innerHTML = '<p class="admin-empty-text">Loading articles…</p>';
    adminInsightLoadMore.hidden = true;
  }
  if (!adminInsightsHaveMore) return true;
  const requestVersion = ++adminInsightRequestVersion;
  adminInsightsLoading = true;
  adminInsightLoadMore.disabled = true;
  showAdminInsightStatus("Loading articles…");
  const page = adminInsightPage + 1;
  const params = new URLSearchParams({
    status: adminInsightStatusFilter.value,
    page: String(page),
    limit: String(adminInsightPageSize),
  });
  if (adminInsightSearch.value.trim()) params.set("q", adminInsightSearch.value.trim());
  try {
    const data = await varamApi(`/admin/insights?${params}`);
    if (requestVersion !== adminInsightRequestVersion) return false;
    if (!Array.isArray(data?.posts) || typeof data.hasMore !== "boolean") {
      throw new Error("The Insights service returned an invalid response.");
    }
    data.posts.forEach((post) => {
      if (typeof post._id !== "string" || typeof post.title !== "string"
        || !["draft", "published"].includes(post.status)) {
        throw new Error("The Insights service returned an invalid article.");
      }
    });
    adminInsights.push(...data.posts);
    adminInsightPage = page;
    adminInsightsHaveMore = data.hasMore;
    adminInsightLoadMore.hidden = !adminInsightsHaveMore;
    showAdminInsightStatus("");
    renderAdminInsights();
    return true;
  } catch (error) {
    if (requestVersion !== adminInsightRequestVersion) return false;
    showAdminInsightStatus(error.message || "Could not load articles.", true);
    adminInsightLoadMore.hidden = false;
    renderAdminInsights();
    return false;
  } finally {
    if (requestVersion === adminInsightRequestVersion) {
      adminInsightsLoading = false;
      adminInsightLoadMore.disabled = false;
    }
  }
}

function slugifyAdminInsight(value) {
  return value.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/g, "");
}

function localDateTimeValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function updateInsightPreview() {
  const title = document.querySelector("#insight-title-input").value.trim() || "Your article title";
  const content = adminInsightContent.innerHTML || "<p>Start writing your article…</p>";
  adminInsightPreview.srcdoc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
    body{margin:0;padding:24px;color:#43352d;background:#fffaf0;font:16px/1.8 Georgia,serif}
    h2,h3,h4{line-height:1.3;color:#4f392e}blockquote{margin:20px 0;padding:4px 18px;border-left:3px solid #ad7561;color:#75665d}
    img{max-width:100%;height:auto}a{color:#8f5847}hr{border:0;border-top:1px solid #d7c5ad;margin:24px 0}pre{overflow:auto;padding:12px;background:#eee7dc}code{font-family:ui-monospace,monospace}
  </style></head><body><h1>${escapeAdminInsight(title)}</h1>${content}</body></html>`;
}

function updateInsightScheduleHint() {
  const status = document.querySelector("#insight-status-input").value;
  const publishAt = document.querySelector("#insight-publish-at-input").value;
  const hint = document.querySelector("#insight-schedule-hint");
  if (status !== "published") {
    hint.textContent = "Drafts stay private. Choose Publish / schedule when the article is ready.";
  } else if (publishAt && new Date(publishAt) > new Date()) {
    hint.textContent = "This article will appear publicly at the selected time.";
  } else {
    hint.textContent = "Leave blank to publish immediately. A future time schedules it automatically.";
  }
}

function updateExcerptCount() {
  const excerpt = document.querySelector("#insight-excerpt-input");
  document.querySelector("#insight-excerpt-count").textContent = `${excerpt.value.length} / 400`;
}

function updateInsightWordCount() {
  const text = (adminInsightContent.innerText || adminInsightContent.textContent || "").trim();
  const wordCount = text ? text.split(/\s+/).length : 0;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));
  document.querySelector("#insight-word-count").textContent =
    `${wordCount} ${wordCount === 1 ? "word" : "words"} · ${readMinutes} min read`;
}

function setEditorFields(post = null) {
  adminInsightForm.reset();
  document.querySelector("#insight-title-input").value = post?.title || "";
  document.querySelector("#insight-slug-input").value = post?.slug || "";
  document.querySelector("#insight-excerpt-input").value = post?.excerpt || "";
  document.querySelector("#insight-category-input").value = post?.category || "";
  document.querySelector("#insight-tags-input").value = (post?.tags || []).join(", ");
  document.querySelector("#insight-author-input").value = post?.author || "Varam Life Reset";
  document.querySelector("#insight-cover-url-input").value = post?.coverImageUrl || "";
  document.querySelector("#insight-cover-alt-input").value = post?.coverImageAlt || "";
  document.querySelector("#insight-status-input").value = post?.status || "draft";
  document.querySelector("#insight-publish-at-input").value = localDateTimeValue(post?.publishAt);
  document.querySelector("#insight-featured-input").checked = post?.featured === true;
  document.querySelector("#insight-seo-title-input").value =
    post?.seoTitle && post.seoTitle !== post.title ? post.seoTitle : "";
  document.querySelector("#insight-seo-description-input").value =
    post?.seoDescription && post.seoDescription !== post.excerpt ? post.seoDescription : "";
  adminInsightContent.innerHTML = post?.content || "";
  document.querySelector("#insight-editor-title").textContent = post ? "Edit insight" : "Create an insight";
  document.querySelector("#delete-current-insight").hidden = !post;
  const previewLink = document.querySelector("#preview-saved-insight");
  const isPublic = post?.status === "published" && (!post.publishAt || new Date(post.publishAt) <= new Date());
  previewLink.hidden = !isPublic;
  previewLink.href = isPublic ? `../insight.html?slug=${encodeURIComponent(post.slug)}` : "#";
  slugWasEdited = Boolean(post);
  insightFormIsDirty = false;
  updateExcerptCount();
  updateInsightWordCount();
  updateInsightScheduleHint();
  updateInsightPreview();
}

function openNewInsight() {
  if (!canDiscardInsightChanges()) return;
  editingInsightId = "";
  setEditorFields();
  adminInsightEditorPanel.hidden = false;
  adminInsightEditorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function openExistingInsight(id) {
  if (!canDiscardInsightChanges()) return;
  adminInsightEditorPanel.hidden = false;
  adminInsightEditorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  showAdminInsightStatus("Loading article…");
  try {
    const post = await varamApi(`/admin/insights/${encodeURIComponent(id)}`);
    setEditorFields(post);
    editingInsightId = post._id;
    showAdminInsightStatus("");
  } catch (error) {
    showAdminInsightStatus(error.message || "Could not load this article.", true);
  }
}

function canDiscardInsightChanges() {
  return adminInsightEditorPanel.hidden || !insightFormIsDirty
    || confirm("Discard your unsaved article changes?");
}

function closeInsightEditor() {
  if (!canDiscardInsightChanges()) return;
  adminInsightEditorPanel.hidden = true;
  editingInsightId = "";
  insightFormIsDirty = false;
}

function validEditorImageUrl(value) {
  const url = value.trim();
  if (url.startsWith("/") && !url.startsWith("//") && !/[\u0000-\u0020\\]/.test(url)) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? url : "";
  } catch {
    return "";
  }
}

adminInsightList.addEventListener("click", async (event) => {
  const row = event.target.closest("[data-insight-id]");
  if (!row) return;
  const id = row.dataset.insightId;
  if (event.target.closest("[data-insight-edit]")) {
    await openExistingInsight(id);
    return;
  }
  if (!event.target.closest("[data-insight-delete]")) return;
  const post = adminInsights.find((item) => item._id === id);
  if (!confirm(`Permanently delete "${post?.title || "this article"}"?`)) return;
  try {
    await varamApi(`/admin/insights/${encodeURIComponent(id)}`, { method: "DELETE" });
    adminInsights = adminInsights.filter((item) => item._id !== id);
    if (editingInsightId === id) closeInsightEditor();
    showAdminInsightStatus("Article deleted.");
    renderAdminInsights();
  } catch (error) {
    showAdminInsightStatus(error.message || "Could not delete this article.", true);
  }
});

adminInsightForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const saveButton = document.querySelector("#save-insight");
  const publishAtValue = document.querySelector("#insight-publish-at-input").value;
  const coverImageUrl = document.querySelector("#insight-cover-url-input").value.trim();
  if (coverImageUrl && !validEditorImageUrl(coverImageUrl)) {
    showAdminInsightStatus("Use a secure HTTPS image URL or a site-relative image path.", true);
    return;
  }
  const body = {
    title: document.querySelector("#insight-title-input").value,
    slug: document.querySelector("#insight-slug-input").value,
    excerpt: document.querySelector("#insight-excerpt-input").value,
    content: adminInsightContent.innerHTML,
    category: document.querySelector("#insight-category-input").value,
    tags: document.querySelector("#insight-tags-input").value.split(",").map((tag) => tag.trim()).filter(Boolean),
    author: document.querySelector("#insight-author-input").value,
    coverImageUrl,
    coverImageAlt: document.querySelector("#insight-cover-alt-input").value,
    status: document.querySelector("#insight-status-input").value,
    publishAt: publishAtValue ? new Date(publishAtValue).toISOString() : null,
    featured: document.querySelector("#insight-featured-input").checked,
    seoTitle: document.querySelector("#insight-seo-title-input").value,
    seoDescription: document.querySelector("#insight-seo-description-input").value,
  };
  saveButton.disabled = true;
  showAdminInsightStatus("Saving article…");
  try {
    const post = await varamApi(
      editingInsightId ? `/admin/insights/${encodeURIComponent(editingInsightId)}` : "/admin/insights",
      { method: editingInsightId ? "PUT" : "POST", body },
    );
    editingInsightId = post._id;
    setEditorFields(post);
    insightFormIsDirty = false;
    const listLoaded = await loadAdminInsights({ reset: true });
    if (!listLoaded) return;
    showAdminInsightStatus(post.status === "published" && new Date(post.publishAt) > new Date()
      ? "Article scheduled successfully."
      : post.status === "published" ? "Article published successfully." : "Draft saved successfully.");
  } catch (error) {
    showAdminInsightStatus(error.message || "Could not save this article.", true);
  } finally {
    saveButton.disabled = false;
  }
});

document.querySelector("#new-insight").addEventListener("click", openNewInsight);
document.querySelector("#close-insight-editor").addEventListener("click", closeInsightEditor);
document.querySelector("#delete-current-insight").addEventListener("click", async () => {
  if (!editingInsightId) return;
  const post = adminInsights.find((item) => item._id === editingInsightId);
  if (!confirm(`Permanently delete "${post?.title || "this article"}"?`)) return;
  try {
    await varamApi(`/admin/insights/${encodeURIComponent(editingInsightId)}`, { method: "DELETE" });
    adminInsights = adminInsights.filter((item) => item._id !== editingInsightId);
    editingInsightId = "";
    adminInsightEditorPanel.hidden = true;
    showAdminInsightStatus("Article deleted.");
    renderAdminInsights();
  } catch (error) {
    showAdminInsightStatus(error.message || "Could not delete this article.", true);
  }
});

document.querySelector("#insight-title-input").addEventListener("input", (event) => {
  if (!slugWasEdited) document.querySelector("#insight-slug-input").value = slugifyAdminInsight(event.target.value);
  updateInsightPreview();
});
document.querySelector("#insight-slug-input").addEventListener("input", () => { slugWasEdited = true; });
document.querySelector("#insight-excerpt-input").addEventListener("input", updateExcerptCount);
document.querySelector("#insight-status-input").addEventListener("change", updateInsightScheduleHint);
document.querySelector("#insight-publish-at-input").addEventListener("input", updateInsightScheduleHint);
document.querySelector("#admin-insight-status-filter").addEventListener("change", () => loadAdminInsights({ reset: true }));
document.querySelector("#admin-insight-search").addEventListener("input", () => {
  clearTimeout(adminInsightSearchTimer);
  adminInsightSearchTimer = setTimeout(() => loadAdminInsights({ reset: true }), 250);
});
adminInsightLoadMore.addEventListener("click", () => loadAdminInsights());

adminInsightToolbar.addEventListener("mousedown", (event) => event.preventDefault());
adminInsightToolbar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-command]");
  if (!button) return;
  adminInsightContent.focus();
  const value = button.dataset.value ? `<${button.dataset.value}>` : null;
  document.execCommand(button.dataset.command, false, value);
  updateInsightPreview();
  insightFormIsDirty = true;
});

document.querySelector("#insight-insert-link").addEventListener("mousedown", (event) => event.preventDefault());
document.querySelector("#insight-insert-link").addEventListener("click", () => {
  const href = prompt("Enter a secure web address, email link, or site-relative path:");
  if (!href) return;
  const safeHref = href.startsWith("/") && !href.startsWith("//")
    ? href
    : /^(https:\/\/|mailto:)/i.test(href) ? href : "";
  if (!safeHref) {
    showAdminInsightStatus("Links must use HTTPS, mailto, or a site-relative path.", true);
    return;
  }
  adminInsightContent.focus();
  document.execCommand("createLink", false, safeHref);
  updateInsightPreview();
  insightFormIsDirty = true;
});

document.querySelector("#insight-insert-image").addEventListener("mousedown", (event) => event.preventDefault());
document.querySelector("#insight-insert-image").addEventListener("click", () => {
  const enteredUrl = prompt("Enter a secure image URL or site-relative path:");
  if (!enteredUrl) return;
  const imageUrl = validEditorImageUrl(enteredUrl);
  if (!imageUrl) {
    showAdminInsightStatus("Images must use HTTPS or a site-relative path.", true);
    return;
  }
  const alt = prompt("Describe the image for accessibility:");
  if (!alt?.trim()) {
    showAdminInsightStatus("Add a short description for the image.", true);
    return;
  }
  const imageMarkup = `<img src="${escapeAdminInsight(imageUrl)}" alt="${escapeAdminInsight(alt.trim())}">`;
  adminInsightContent.focus();
  document.execCommand("insertHTML", false, imageMarkup);
  updateInsightPreview();
  insightFormIsDirty = true;
});

adminInsightContent.addEventListener("input", () => {
  insightFormIsDirty = true;
  updateInsightWordCount();
  updateInsightPreview();
});
adminInsightContent.addEventListener("paste", (event) => {
  event.preventDefault();
  const text = event.clipboardData.getData("text/plain");
  document.execCommand("insertText", false, text);
  insightFormIsDirty = true;
  updateInsightWordCount();
  updateInsightPreview();
});
adminInsightForm.addEventListener("input", (event) => {
  if (event.target !== adminInsightContent) insightFormIsDirty = true;
});

async function startAdminInsights() {
  try {
    await varamApi("/auth/me");
    await loadAdminInsights({ reset: true });
  } catch (error) {
    localStorage.removeItem("varam_admin_token");
    showAdminInsightStatus(error.message || "Please sign in as an admin.", true);
    setTimeout(() => { location.href = "login.html"; }, 800);
  }
}

startAdminInsights();
