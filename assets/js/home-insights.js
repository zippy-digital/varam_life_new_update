(() => {
  const list = document.querySelector("#home-insights-grid");
  const status = document.querySelector("#home-insights-status");
  if (!list || !status) return;

  async function loadHomeInsights() {
    try {
      const data = await window.varamApi("/insights?page=1&limit=4");
      if (!Array.isArray(data?.posts)) throw new Error("Published insights could not be loaded.");

      list.innerHTML = data.posts
        .map((post, index) => window.varamInsightUi.homeCard(post, index))
        .join("");

      status.textContent = data.posts.length
        ? ""
        : "New reflections and practical ideas will appear here soon.";
      status.hidden = data.posts.length > 0;
    } catch (error) {
      status.textContent = error.message || "Published insights could not be loaded.";
      status.hidden = false;
    }
  }

  loadHomeInsights();
})();
