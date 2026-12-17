(() => {
  const home = document.querySelector(".home-page");
  if (!home || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });

  const revealGroups = [
    [".site-header .brand", ".site-header .mobile-toggle", ".site-header .nav-links > *"],
    [".home-hero-copy > *", ".home-hero-image"],
    [".home-therapist-desk-heading", ".home-therapist-portrait", ".home-therapist-desk-copy > p", ".home-therapist-desk-links > *"],
    [".home-services-heading > *", ".home-services-intro > *", ".home-service-card", ".home-services-all"],
    [".home-insights-header > *", ".home-insight-card"],
    [".home-reviews-header > *", ".home-reviews-summary", ".home-reviews-list > *:not(.home-reviews-sentinel)", ".home-reviews-pagination > *"],
    [".home-promise .about-promise-inner > *"],
    [".site-footer-banner-copy", ".site-footer-banner-actions", ".site-footer-grid > *", ".site-footer-bottom > *"],
  ];
  let revealIndex = 0;

  function observeReveal(element) {
    if (element.classList.contains("home-reveal")) return;
    element.classList.add("home-reveal");
    element.style.setProperty("--home-reveal-delay", `${Math.min(revealIndex % 8 * 65, 325)}ms`);
    revealIndex += 1;
    observer.observe(element);
  }

  revealGroups.flat().forEach((selector) => {
    document.querySelectorAll(selector).forEach(observeReveal);
  });
  document.documentElement.classList.add("home-animations-ready");

  const reviewsList = home.querySelector("#public-reviews");
  if (reviewsList) {
    const reviewObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches(".home-review-card")) observeReveal(node);
          node.querySelectorAll(".home-review-card").forEach(observeReveal);
        });
      });
    });
    reviewObserver.observe(reviewsList, { childList: true });
  }

  const insightsList = home.querySelector("#home-insights-grid");
  if (insightsList) {
    const insightObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches(".home-insight-card")) observeReveal(node);
          node.querySelectorAll(".home-insight-card").forEach(observeReveal);
        });
      });
    });
    insightObserver.observe(insightsList, { childList: true });
  }
})();
