const insightStatus = document.querySelector("#insight-detail-status");
const insightArticle = document.querySelector("#insight-detail");
const insightRelated = document.querySelector("#insight-related");
const insightRelatedList = document.querySelector("#insight-related-list");
const insightRelatedStatus = document.querySelector("#insight-related-status");
let currentInsight;

function setInsightStatus(message, isError = false) {
  insightStatus.textContent = message;
  insightStatus.classList.toggle("is-error", isError);
  insightStatus.hidden = !message;
}

function setMetaContent(selector, attribute, value) {
  let meta = document.querySelector(`meta[${attribute}="${selector}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, selector);
    document.head.append(meta);
  }
  meta.content = value;
}

function renderInsight(post) {
  currentInsight = post;
  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.excerpt;
  document.title = `${title} | Varam Life Reset`;
  setMetaContent("description", "name", description);
  setMetaContent("og:title", "property", title);
  setMetaContent("og:description", "property", description);
  if (post.coverImageUrl) setMetaContent("og:image", "property", new URL(post.coverImageUrl, location.href).href);
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.append(canonical);
  }
  canonical.href = `${location.origin}${location.pathname}?slug=${encodeURIComponent(post.slug)}`;

  document.querySelector("#insight-category").textContent = post.category;
  document.querySelector("#insight-title").textContent = post.title;
  document.querySelector("#insight-excerpt").textContent = post.excerpt;
  document.querySelector("#insight-meta").textContent =
    `${post.author || "Varam Life Reset"} · ${varamInsightUi.formatDate(post.publishAt)} · ${Number(post.readMinutes) || 1} min read`;
  const cover = document.querySelector("#insight-cover");
  if (post.coverImageUrl) {
    cover.src = post.coverImageUrl;
    cover.alt = post.coverImageAlt || "";
    cover.hidden = false;
    cover.addEventListener("error", () => { cover.hidden = true; }, { once: true });
  }
  document.querySelector("#insight-body").innerHTML = post.content;
  document.querySelector("#insight-tags").innerHTML = (post.tags || []).map((tag) => (
    `<span class="insight-tag">${varamInsightUi.escape(tag)}</span>`
  )).join("");
  insightArticle.hidden = false;
  setInsightStatus("");
}

async function loadRelatedInsights(post) {
  try {
    const params = new URLSearchParams({ category: post.category, limit: "4" });
    const data = await varamApi(`/insights?${params}`);
    if (!Array.isArray(data?.posts)) throw new Error("Related insights could not be loaded.");
    const related = data.posts.filter((item) => item.slug !== post.slug).slice(0, 3);
    if (!related.length) return;
    insightRelatedList.innerHTML = related.map((item) => varamInsightUi.card(item)).join("");
    insightRelatedStatus.hidden = true;
    insightRelated.hidden = false;
  } catch (error) {
    insightRelatedStatus.textContent = error.message || "Related insights could not be loaded.";
    insightRelatedStatus.hidden = false;
    insightRelated.hidden = false;
  }
}

async function startInsightPage() {
  const slug = new URLSearchParams(location.search).get("slug");
  if (!slug) {
    setInsightStatus("Choose an article from the Insights page to read.", true);
    return;
  }
  try {
    const post = await varamApi(`/insights/${encodeURIComponent(slug)}`);
    if (typeof post?.content !== "string" || typeof post.title !== "string") {
      throw new Error("The article could not be displayed.");
    }
    renderInsight(post);
    loadRelatedInsights(post);
  } catch (error) {
    setInsightStatus(error.message || "This insight could not be found.", true);
  }
}

document.querySelector("#insight-share").addEventListener("click", async () => {
  if (!currentInsight) return;
  const shareData = {
    title: currentInsight.title,
    text: currentInsight.excerpt,
    url: location.href,
  };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
      setInsightStatus("Article shared.");
    } else {
      await navigator.clipboard.writeText(location.href);
      setInsightStatus("Article link copied to your clipboard.");
    }
  } catch (error) {
    if (error.name !== "AbortError") setInsightStatus("Copy this article link to share: " + location.href, true);
  }
});

startInsightPage();
