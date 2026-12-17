window.varamInsightUi = {
  escape(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
  },
  formatDate(value) {
    if (!value) return "Recently";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Recently"
      : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" }).format(date);
  },
  image(post, className) {
    return post.coverImageUrl
      ? `<img class="${className}" src="${this.escape(post.coverImageUrl)}" alt="${this.escape(post.coverImageAlt || "")}" loading="lazy">`
      : `<div class="${className} insight-card-placeholder" aria-hidden="true"><span>✳</span><small>Varam Life Reset</small></div>`;
  },
  card(post) {
    const escape = this.escape;
    return `<article class="insight-card">
      <a class="insight-card-image-link" href="insight.html?slug=${encodeURIComponent(post.slug)}" tabindex="-1" aria-hidden="true">
        ${this.image(post, "insight-card-image")}
      </a>
      <div class="insight-card-copy">
        <div class="insight-card-meta"><span class="insight-category">${escape(post.category)}</span><span>${Number(post.readMinutes) || 1} min read</span></div>
        <h3><a href="insight.html?slug=${encodeURIComponent(post.slug)}">${escape(post.title)}</a></h3>
        <p>${escape(post.excerpt)}</p>
        <div class="insight-card-bottom"><time datetime="${escape(post.publishAt || "")}">${this.formatDate(post.publishAt)}</time><a class="text-link" href="insight.html?slug=${encodeURIComponent(post.slug)}">Read insight <span aria-hidden="true">↗</span></a></div>
      </div>
    </article>`;
  },
  featured(post) {
    const escape = this.escape;
    return `<div class="insights-featured-inner">
      <div class="insights-featured-copy">
        <span class="insights-featured-label">FEATURED INSIGHT</span>
        <span class="insight-category">${escape(post.category)}</span>
        <h2><a href="insight.html?slug=${encodeURIComponent(post.slug)}">${escape(post.title)}</a></h2>
        <p>${escape(post.excerpt)}</p>
        <div class="insight-card-bottom"><span>${this.formatDate(post.publishAt)} · ${Number(post.readMinutes) || 1} min read</span><a class="button button-dark" href="insight.html?slug=${encodeURIComponent(post.slug)}">Read article ↗</a></div>
      </div>
      <a class="insights-featured-image-link" href="insight.html?slug=${encodeURIComponent(post.slug)}" tabindex="-1" aria-hidden="true">
        ${this.image(post, "insights-featured-image")}
      </a>
    </div>`;
  },
  homeCard(post, index) {
    const escape = this.escape;
    const slug = encodeURIComponent(post.slug);
    const featuredClass = index === 0
      ? " home-insight-card-featured"
      : index === 3
        ? " home-insight-card-featured-alt"
        : " home-insight-card-standard";
    return `<article class="home-insight-card${featuredClass}">
      <div class="home-insight-brand"><img src="images/lotus-mark.svg" alt="" aria-hidden="true"><span>${escape(post.category)}</span></div>
      <div class="home-insight-copy">
        <h3><a href="insight.html?slug=${slug}">${escape(post.title)}</a></h3>
        <p>${escape(post.excerpt)}</p>
        <div class="home-insight-bottom">
          <time datetime="${escape(post.publishAt || "")}">${escape(this.formatDate(post.publishAt))}</time>
          <a href="insight.html?slug=${slug}">Read insight <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </article>`;
  },
};
