const serviceInfo = {
  "initial-consultation-assessment": {
    title: "Initial Consultation / Assessment Session",
    image: "images/service-initial-consultation-new.png",
    imageAlt: "Therapist welcoming a client from a calm home office",
    summary: "A free 30-minute introductory meeting to explore what brings you to therapy, discuss your goals, and see whether working together feels right.",
    homeSummary: "A dedicated 30-minute free introductory meeting to explore your needs, discuss goals, and establish a safe working agreement.",
    details: [
      "A dedicated 30-minute free introductory meeting to explore what brings you to therapy, discuss your history and goals, explain how an integrative approach works, and establish a safe working agreement while assessing compatibility of the therapeutic alliance.",
    ],
    fee: "Nil",
    feeNote: "30 minutes",
    action: "Book your free session now",
    actionType: "booking",
    durationMinutes: 30,
  },
  "short-term-solution-focused-counselling": {
    title: "Short-Term, Solution-Focused Counselling (e.g., 6–12 sessions)",
    image: "images/home-service-short-term-counselling.png",
    imageAlt: "Client speaking with a therapist during an online counselling session",
    summary: "Structured, goal-oriented support for a specific challenge, combining practical coping tools with reflective listening.",
    homeSummary: "Goal-oriented support for immediate challenges like anxiety, stress or life transitions.",
    details: [
      "A short-term, structured and goal-oriented approach for working with a specific challenge, usually over 6–12 sessions. Support combines practical coping tools with reflective listening.",
    ],
    fee: "GBP 90 per session",
    feeNote: "Concessional rates may vary case by case.",
    action: "Book your session now",
    actionType: "booking",
  },
  "open-ended-integrative-psychotherapy": {
    title: "Open-Ended / Long-Term Integrative Psychotherapy",
    image: "images/home-service-integrative-psychotherapy.png",
    imageAlt: "Client taking notes during an online therapy session",
    summary: "Ongoing weekly integrative therapy without a fixed end date.",
    homeSummary: "In-depth weekly therapy to explore deeper patterns and foster lasting change.",
    details: [
      "Ongoing weekly integrative therapy without a fixed end date, with the work and pace shaped over time around what feels important to explore.",
    ],
    fee: "GBP 90 per session",
    feeNote: "Concessional rates may vary case by case.",
    action: "Book your session now",
    actionType: "booking",
  },
  "single-session-therapy": {
    title: "Single-Session Therapy (SST) / One-Off Consultations",
    image: "images/service-single-session-new.png",
    imageAlt: "Client having a focused online therapy session at home",
    summary: "A focused, standalone consultation for one-off support around a specific concern.",
    homeSummary: "A focused session to gain clarity on a specific dilemma or decision.",
    details: [
      "A focused, standalone consultation for a specific concern or question, without a commitment to ongoing therapy.",
    ],
    fee: "GBP 150 per session",
    feeNote: "Concessional rates may vary case by case.",
    action: "Book your session now",
    actionType: "booking",
  },
  "psychoeducational-skills-workshops": {
    title: "Psychoeducational & Skills Workshops",
    image: "images/service-skills-workshop-new.png",
    imageAlt: "Participant practising a grounding exercise in an online workshop",
    summary: "A six-week series of workshops exploring practical skills and themes, delivered in weekly two-hour sessions.",
    homeSummary: "Structured workshops (6 sessions, 2 hours each) on practical tools like stress management, boundaries and self-compassion.",
    details: [
      "A structured, time-limited series of six weekly two-hour sessions exploring practical skills and themes. The fee is announced for each cohort.",
    ],
    fee: "Announced for each cohort",
    feeNote: "",
    action: "Book your session now",
    actionType: "booking",
  },
  "themed-support-groups": {
    title: "Themed Support Groups",
    image: "images/service-themed-support-group-new.png",
    imageAlt: "People sharing a supportive conversation in an online group",
    summary: "Closed, gently facilitated groups for people navigating a shared experience, with start dates announced based on registrations.",
    homeSummary: "Support groups for shared experiences like grief, parenting or addiction recovery.",
    details: [
      "Closed, gently facilitated groups bring together people navigating a shared experience.",
      "Start dates will be announced based on registrations.",
    ],
    fee: "GBP 75 per session",
    feeNote: "Concessional rates may vary case by case.",
    action: "Express your interest now",
    actionType: "interest",
  },
  "experiential-interpersonal-process-groups": {
    title: "Experiential & Interpersonal Process Groups",
    image: "images/service-interpersonal-group-new.png",
    imageAlt: "Therapist facilitating an online support group conversation",
    summary: "A no-fixed-agenda group focused on here-and-now relational patterns and how we relate to others.",
    homeSummary: "A safe space to explore your relational patterns and try new ways of connecting.",
    details: [
      "Unlike groups with a fixed agenda, these groups focus on the here-and-now and explore relational patterns as they emerge.",
      "It is recommended that close associates do not attend the same group.",
    ],
    fee: "GBP 75 per session",
    feeNote: "Concessional rates may vary case by case.",
    action: "Express your interest now",
    actionType: "interest",
  },
};

function contactHref(serviceId, service) {
  const params = new URLSearchParams({ service: serviceId });
  if (service.actionType === "booking") params.set("tab", "booking");
  if (service.durationMinutes) params.set("duration", String(service.durationMinutes));
  return `contact.html?${params}`;
}

const homeServicesGrid = document.querySelector("#home-services-grid");
if (homeServicesGrid) {
  Object.entries(serviceInfo).slice(0, 3).forEach(([serviceId, service]) => {
    const card = document.createElement("article");
    card.className = "home-service-card";

    const art = document.createElement("div");
    art.className = "home-service-card-art";
    art.dataset.service = serviceId;
    const illustration = document.createElement("img");
    illustration.src = service.image;
    illustration.alt = service.imageAlt;
    illustration.loading = "lazy";
    illustration.decoding = "async";
    art.append(illustration);

    const copy = document.createElement("div");
    copy.className = "home-service-card-copy";
    const title = document.createElement("h3");
    const titleLink = document.createElement("a");
    titleLink.href = `service.html?service=${encodeURIComponent(serviceId)}`;
    titleLink.textContent = service.title;
    title.append(titleLink);

    const summary = document.createElement("p");
    summary.textContent = service.homeSummary;
    const fee = document.createElement("p");
    fee.className = "home-service-card-fee";
    fee.textContent = `Fee: ${service.fee}`;
    const action = document.createElement("a");
    action.className = "home-service-card-action";
    action.href = contactHref(serviceId, service);
    action.textContent = `${service.action} ↗`;

    copy.append(title, summary, fee, action);
    card.append(art, copy);
    homeServicesGrid.append(card);
  });

  const moreCard = document.createElement("a");
  moreCard.className = "home-service-more-card";
  moreCard.href = "services.html";
  moreCard.setAttribute("aria-label", "View all services");
  moreCard.innerHTML = '<span class="home-service-more-eyebrow">FIND THE SUPPORT YOU NEED</span><strong>View more services</strong><span class="home-service-more-arrow" aria-hidden="true">↗</span><span class="home-service-more-copy">Explore all therapy and support options.</span>';
  homeServicesGrid.append(moreCard);
}

const servicesGrid = document.querySelector("#services-grid");
if (servicesGrid) {
  Object.entries(serviceInfo).forEach(([serviceId, service], index) => {
    const card = document.createElement("a");
    card.className = "service-card service-card-link";
    card.href = `service.html?service=${encodeURIComponent(serviceId)}`;

    const art = document.createElement("img");
    art.className = "service-card-image";
    art.src = service.image;
    art.alt = service.imageAlt;
    art.loading = "lazy";
    art.decoding = "async";

    const copy = document.createElement("div");
    copy.className = "service-card-copy";
    const number = document.createElement("span");
    number.className = "service-number service-card-index";
    number.textContent = String(index + 1).padStart(2, "0");

    const title = document.createElement("h3");
    title.textContent = service.title;
    const summary = document.createElement("p");
    summary.textContent = service.summary;
    const fee = document.createElement("p");
    fee.className = "service-card-fee";
    fee.textContent = service.fee;
    const link = document.createElement("span");
    link.className = "text-link";
    link.textContent = "Explore service ↗";

    copy.append(number, title, summary, fee, link);
    card.append(art, copy);
    servicesGrid.append(card);
  });
}

const serviceTitle = document.querySelector("#service-title");
if (serviceTitle) {
  const serviceId = new URLSearchParams(location.search).get("service");
  const service = serviceInfo[serviceId];
  const description = document.querySelector("#service-description");
  const content = document.querySelector("#service-content");
  const fee = document.querySelector("#service-fee");
  const feeNote = document.querySelector("#service-fee-note");
  const action = document.querySelector("#service-action");
  const image = document.querySelector("#service-detail-image");

  if (!service) {
    document.title = "Service not found | Varam Life Reset";
    serviceTitle.textContent = "Service not found";
    description.textContent = "This service may have been removed or is not currently available.";
    fee.closest(".service-detail-fee").hidden = true;
    action.hidden = true;
    image.hidden = true;
  } else {
    document.title = `${service.title} | Varam Life Reset`;
    serviceTitle.textContent = service.title;
    image.hidden = false;
    image.src = service.image;
    image.alt = service.imageAlt;
    description.textContent = service.summary;
    service.details.forEach((detail) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = detail;
      content.append(paragraph);
    });
    fee.textContent = service.fee;
    feeNote.textContent = service.feeNote;
    feeNote.hidden = !service.feeNote;
    action.href = contactHref(serviceId, service);
    action.textContent = `${service.action} ↗`;
  }
}
