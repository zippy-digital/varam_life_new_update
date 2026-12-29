const inAdmin = location.pathname.includes("/admin/");
const root = inAdmin ? "../" : "";

const navigation = [
  ["Home", "index.html"],
  ["About", "about.html"],
  ["Meet the Therapist", "therapist.html"],
  ["Services", "services.html"],
  ["My Approach", "approach.html"],
  ["Insights", "insights.html"],
  ["Contact", "contact.html"],
];

const serviceNavigation = [
  ["Initial Consultation", "initial-consultation-assessment"],
  ["Short-Term Counselling", "short-term-solution-focused-counselling"],
  ["Long-Term Psychotherapy", "open-ended-integrative-psychotherapy"],
  ["Single-Session Therapy", "single-session-therapy"],
  ["Skills Workshops", "psychoeducational-skills-workshops"],
  ["Themed Support Groups", "themed-support-groups"],
  ["Interpersonal Process Groups", "experiential-interpersonal-process-groups"],
];

const header = document.querySelector("[data-site-header]");
if (header) {
  const homePage = document.querySelector(".home-page");
  header.innerHTML = `
    <header class="site-header${homePage ? " is-transparent" : ""}">
      <a href="${root}index.html" class="brand" aria-label="Varam home">
        <img class="site-brand-logo site-brand-logo-default" src="${root}images/varam-logo.svg" alt="">
        <img class="site-brand-logo site-brand-logo-light" src="${root}images/varam-logo-light.png?v=2" alt="" aria-hidden="true">
      </a>
      <button class="mobile-toggle" type="button" aria-label="Open navigation" aria-expanded="false"><span aria-hidden="true">☰</span></button>
      <nav class="nav-links" aria-label="Main navigation">
        ${navigation.map(([label, path]) => path === "services.html"
          ? `<div class="nav-service-menu"><div class="nav-service-main"><a href="${root}${path}">${label}</a><button type="button" class="nav-service-toggle" aria-label="Browse Services" aria-expanded="false">⌄</button></div><div class="nav-service-dropdown"><a href="${root}services.html">All services</a>${serviceNavigation.map(([serviceLabel, serviceId]) => `<a href="${root}service.html?service=${serviceId}">${serviceLabel}</a>`).join("")}</div></div>`
          : `<a href="${root}${path}">${label}</a>`).join("")}
        <a class="nav-cta" href="${root}contact.html?tab=booking">Book a Session <span aria-hidden="true">↗</span></a>
      </nav>
    </header>`;
  const toggle = header.querySelector(".mobile-toggle");
  const links = header.querySelector(".nav-links");
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!expanded));
    toggle.setAttribute("aria-label", expanded ? "Open navigation" : "Close navigation");
    links.classList.toggle("open", !expanded);
  });
  const serviceToggle = header.querySelector(".nav-service-toggle");
  serviceToggle.addEventListener("click", () => {
    const menu = serviceToggle.closest(".nav-service-menu");
    const expanded = menu.classList.toggle("is-open");
    serviceToggle.setAttribute("aria-expanded", String(expanded));
  });

  const headerRevealItems = [...header.querySelectorAll(".brand, .mobile-toggle, .nav-links > *")];
  if (headerRevealItems.length && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });

    headerRevealItems.forEach((item, index) => {
      item.classList.add("home-reveal");
      item.style.setProperty("--home-reveal-delay", `${Math.min(index % 8 * 65, 325)}ms`);
      revealObserver.observe(item);
    });
    document.documentElement.classList.add("home-animations-ready");
  }

  if (homePage) {
    const siteHeader = header.querySelector(".site-header");
    const homeHero = homePage.querySelector(".home-hero");
    const updateHomeHeader = () => {
      siteHeader.classList.toggle(
        "is-transparent",
        homeHero.getBoundingClientRect().bottom > siteHeader.getBoundingClientRect().bottom,
      );
    };
    updateHomeHeader();
    window.addEventListener("scroll", updateHomeHeader, { passive: true });
    window.addEventListener("resize", updateHomeHeader);
  }
}

const footer = document.querySelector("[data-site-footer]");
if (footer) {
  footer.innerHTML = `
    <footer class="site-footer">
      <div class="site-footer-glow" aria-hidden="true"></div>
      <div class="site-footer-inner">
        <section class="site-footer-banner">
          <div class="site-footer-banner-copy"><span class="eyebrow light">ROOTS IN THE MUD · HEART IN THE SUN</span><h2>Take your first step, at your own pace.</h2></div>
          <div class="site-footer-banner-actions"><a class="site-footer-cta" href="${root}contact.html?tab=booking"><span>Book a Session</span> ↗</a><a class="site-footer-ghost" href="${root}services.html">Explore our services ↗</a></div>
        </section>
        <div class="site-footer-grid">
          <div class="site-footer-brand-col"><a href="${root}index.html" class="brand footer-brand" aria-label="Varam home"><img class="site-brand-logo" src="${root}images/varam-logo-light.png?v=2" alt="Varam logo"></a><p class="site-footer-tagline">A compassionate space to pause, understand your inner world, and begin again.</p></div>
          <div class="site-footer-col"><h3>Explore</h3><ul>${navigation.map(([label, path]) => `<li><a href="${root}${path}">${label}</a></li>`).join("")}</ul></div>
          <div class="site-footer-col"><h3>Get in Touch</h3><ul><li><a href="tel:+447796948495">+44 77969 48495</a></li><li><a href="mailto:hello@varamlifereset.com">hello@varamlifereset.com</a></li><li><a href="${root}contact.html">Request a Session</a></li><li><a href="${root}admin/login.html">Admin Portal</a></li></ul></div>
          <div class="site-footer-col"><h3>Social Media</h3><ul>
            <li><a class="site-footer-social-link" href="https://www.linkedin.com/in/dr-rashikkha-ra-iyer-90a96a102?originalSubdomain=uk" target="_blank" rel="noopener noreferrer"><svg class="site-footer-social-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="5" y="17.5" fill="currentColor" font-family="Arial, sans-serif" font-size="13" font-weight="700">in</text></svg><span>LinkedIn</span><span aria-hidden="true">↗</span></a></li>
            <li><a class="site-footer-social-link" href="https://www.instagram.com/aaria_ra_iyer/" target="_blank" rel="noopener noreferrer"><svg class="site-footer-social-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="2" width="20" height="20" rx="5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="18" cy="6.3" r="1.2" fill="currentColor"/></svg><span>Instagram</span><span aria-hidden="true">↗</span></a></li>
            <li><a class="site-footer-social-link" href="https://www.facebook.com/varamlifereset/" target="_blank" rel="noopener noreferrer"><svg class="site-footer-social-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="9" y="18" fill="currentColor" font-family="Arial, sans-serif" font-size="17" font-weight="700">f</text></svg><span>Facebook</span><span aria-hidden="true">↗</span></a></li>
          </ul></div>
        </div>
        <div class="site-footer-accreditations" aria-label="Professional accreditations">
          <img class="site-footer-accreditation-ncps" src="${root}images/accreditation-ncps-psa.jpg" alt="NCPS Accredited member and Professional Standards Authority accredited register badges" loading="lazy" decoding="async">
          <img src="${root}images/accreditation-bacp-psa.jpg" alt="BACP Registered Member 402346 and Professional Standards Authority accredited register badges" loading="lazy" decoding="async">
        </div>
        <div class="site-footer-bottom"><small>© ${new Date().getFullYear()} Varam Life Reset. All rights reserved.</small><span class="site-footer-note">Therapy is the deepest form of self-care you could offer yourself.</span><button type="button" class="site-footer-top-btn" onclick="window.scrollTo({top:0,behavior:'smooth'})">Back to top ↑</button></div>
      </div>
    </footer>`;
}

document.querySelectorAll("[data-year]").forEach((el) => {
  el.textContent = new Date().getFullYear();
});

if (!inAdmin) {
  let bookingModalPromise;

  const loadBookingModal = () => {
    if (window.VaramBooking) return Promise.resolve();
    if (!bookingModalPromise) {
      bookingModalPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = `${root}assets/js/booking-modal.js?v=day-night-4`;
        script.onload = resolve;
        script.onerror = () => reject(new Error("The booking window could not be loaded."));
        document.head.append(script);
      });
    }
    return bookingModalPromise;
  };

  const showBookingFallback = () => {
    const bookingTab = document.querySelector('[data-mode="booking"]');
    if (bookingTab) {
      bookingTab.dataset.allowBookingFallback = "true";
      bookingTab.click();
      delete bookingTab.dataset.allowBookingFallback;
    }
  };

  document.addEventListener("click", (event) => {
    const bookingTab = event.target.closest?.('[data-mode="booking"]');
    if (bookingTab?.dataset.allowBookingFallback === "true") return;

    const link = event.target.closest?.("a[href]");
    let targetUrl;
    if (link) {
      try {
        targetUrl = new URL(link.href, location.href);
      } catch {
        targetUrl = null;
      }
    }
    const isBookingLink = targetUrl
      && targetUrl.origin === location.origin
      && targetUrl.pathname.endsWith("/contact.html")
      && targetUrl.searchParams.get("tab") === "booking";
    if (!bookingTab && !isBookingLink) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    const params = isBookingLink ? targetUrl.searchParams : new URLSearchParams(location.search);
    loadBookingModal()
      .then(() => window.VaramBooking.open({
        serviceId: params.get("service"),
        durationMinutes: params.get("duration"),
      }))
      .catch(() => {
        if (isBookingLink && !bookingTab) {
          location.assign(targetUrl.href);
        } else {
          showBookingFallback();
        }
      });
  }, true);

  loadBookingModal().catch(() => {
    if (location.pathname.endsWith("/contact.html") && new URLSearchParams(location.search).get("tab") === "booking") {
      showBookingFallback();
    }
  });
}
