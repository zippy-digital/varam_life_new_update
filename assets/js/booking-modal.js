(() => {
  let timeZone = "Asia/Kolkata";
  let paymentOptionsPromise;
  let freeServiceIds = ["initial-consultation-assessment"];
  const serviceOptions = [
    ["Initial Consultation / Assessment Session", "initial-consultation-assessment"],
    ["Short-Term, Solution-Focused Counselling (e.g., 6–12 sessions)", "short-term-solution-focused-counselling"],
    ["Open-Ended / Long-Term Integrative Psychotherapy", "open-ended-integrative-psychotherapy"],
    ["Single-Session Therapy (SST) / One-Off Consultations", "single-session-therapy"],
    ["Psychoeducational & Skills Workshops", "psychoeducational-skills-workshops"],
    ["Themed Support Groups", "themed-support-groups"],
    ["Experiential & Interpersonal Process Groups", "experiential-interpersonal-process-groups"],
  ];

  document.body.insertAdjacentHTML("beforeend", `
    <dialog class="session-booking-dialog" id="session-booking-dialog" aria-label="Book a session">
      <div class="session-booking-scene" data-time-of-day="day">
        <div class="session-booking-stars" aria-hidden="true"></div>
        <div class="session-booking-landscape" aria-hidden="true">
          <span class="session-booking-orb"></span>
          <span class="session-booking-ridge"></span>
          <span class="session-booking-water"></span>
        </div>
        <aside class="session-booking-clock" aria-live="polite">
          <span class="session-booking-clock-date" id="session-booking-clock-date"></span>
          <span class="session-booking-clock-time"><strong id="session-booking-clock-time"></strong><small id="session-booking-clock-period"></small></span>
          <span class="session-booking-clock-zone" id="session-booking-clock-zone">VARĀM · IST</span>
          <span class="session-booking-scene-label" id="session-booking-scene-label"></span>
        </aside>
        <section class="session-booking-panel">
          <header class="session-booking-header">
            <div>
              <span class="session-booking-kicker">A MOMENT FOR YOU</span>
              <h2>Book a session</h2>
              <p>Choose a time that feels right. We’ll take it one step at a time.</p>
            </div>
            <button class="session-booking-close" id="session-booking-close" type="button" aria-label="Close booking window">×</button>
          </header>
          <div class="session-booking-stepper" aria-label="Booking steps">
            <span class="is-current" data-booking-progress="schedule"><b>1</b> Day &amp; time</span>
            <span data-booking-progress="details"><b>2</b> Your details</span>
          </div>

          <section class="session-booking-step" data-booking-step="schedule">
            <div class="session-booking-schedule">
              <section class="session-booking-calendar" aria-label="Choose a session date">
                <div class="session-booking-section-title">
                  <span>YOUR CALENDAR</span>
                  <h3>Pick a day</h3>
                </div>
                <div class="session-booking-month">
                  <button class="session-booking-icon-button" id="session-booking-previous" type="button" aria-label="Previous month">‹</button>
                  <h4 id="session-booking-month-label"></h4>
                  <button class="session-booking-icon-button" id="session-booking-next" type="button" aria-label="Next month">›</button>
                </div>
                  <div class="session-booking-calendar-grid" id="session-booking-calendar"></div>
                  <p class="session-booking-hint" id="session-booking-timezone-hint">Times are shown in India Standard Time (IST).</p>
              </section>
              <section class="session-booking-times" aria-label="Available session times">
                <div class="session-booking-section-title">
                  <span>AVAILABLE SESSIONS</span>
                  <h3 id="session-booking-selected-date"></h3>
                </div>
                <div class="session-booking-preferences">
                  <label>
                    <span>Session length</span>
                    <select id="session-booking-duration" aria-label="Session length" disabled></select>
                  </label>
                  <label>
                    <span>Session format</span>
                    <select id="session-booking-mode" aria-label="Session format">
                      <option value="Online">Online</option>
                      <option value="In-person">In-person</option>
                    </select>
                  </label>
                </div>
                <p class="session-booking-status" id="session-booking-slots-status" role="status" aria-live="polite">Choose a date to see available times.</p>
                <div class="session-booking-time-options" id="session-booking-time-options"></div>
              </section>
            </div>
            <div class="session-booking-action-row">
              <span id="session-booking-selection-hint">Select a date and time to continue.</span>
              <button class="session-booking-primary" id="session-booking-continue" type="button" disabled>Continue <span aria-hidden="true">→</span></button>
            </div>
          </section>

          <form class="session-booking-step session-booking-details" id="session-booking-details" data-booking-step="details" hidden>
            <button class="session-booking-back" id="session-booking-back" type="button">← Change date or time</button>
            <div class="session-booking-selected-summary" id="session-booking-summary"></div>
            <div class="session-booking-fields">
              <label class="session-booking-field session-booking-field-full">
                <span>What kind of support are you looking for? *</span>
                <select name="service" id="session-booking-service" required>
                  ${serviceOptions.map(([label, id]) => `<option value="${label}" data-service-id="${id}">${label}</option>`).join("")}
                </select>
              </label>
              <label class="session-booking-field">
                <span>Your name *</span>
                <input name="name" autocomplete="name" maxlength="120" required>
              </label>
              <label class="session-booking-field">
                <span>Email address *</span>
                <input name="email" type="email" autocomplete="email" required>
              </label>
              <label class="session-booking-field">
                <span>Phone number *</span>
                <input name="phone" type="tel" autocomplete="tel" maxlength="50" required>
              </label>
              <label class="session-booking-field session-booking-field-full">
                <span>Anything you’d like us to know? <small>Optional</small></span>
                <textarea name="message" rows="3" maxlength="1000"></textarea>
              </label>
              <div class="session-booking-field session-booking-field-full session-booking-payment-note">
                <span>Payment and verification</span>
                <p id="session-booking-payment-instructions">Please pay by UK bank transfer using the payment details provided by the practice, then upload your payment confirmation.</p>
              </div>
              <label class="session-booking-field session-booking-field-full">
                <span>Payment screenshot *</span>
                <input name="paymentScreenshotFile" type="file" accept="image/png,image/jpeg,image/webp" required>
                <small>PNG, JPG or WebP, up to 3 MB. Your booking is confirmed after the practice verifies payment.</small>
              </label>
            </div>
            <label class="session-booking-consent">
              <input type="checkbox" name="consent" required>
              <span>I agree to be contacted about this session request.</span>
            </label>
            <p class="session-booking-status session-booking-error" id="session-booking-form-status" role="status" aria-live="polite" hidden></p>
            <div class="session-booking-action-row session-booking-submit-row">
              <span>Your request is private and handled with care.</span>
              <button class="session-booking-primary" id="session-booking-submit" type="submit">Request this session <span aria-hidden="true">↗</span></button>
            </div>
          </form>

          <section class="session-booking-success" id="session-booking-success" data-booking-step="success" hidden>
            <span class="session-booking-success-mark" aria-hidden="true">✓</span>
            <span class="session-booking-kicker">YOUR NEXT STEP IS TAKEN</span>
            <h3>Thank you for reaching out.</h3>
            <p>Your booking request has been received. The practice will verify any required payment and email your confirmation and meeting link.</p>
            <button class="session-booking-primary" id="session-booking-done" type="button">Done</button>
          </section>
        </section>
        <span class="session-booking-landscape-caption" aria-hidden="true">PAUSE · REFLECT · RESET</span>
      </div>
    </dialog>
  `);

  const dialog = document.querySelector("#session-booking-dialog");
  const scene = dialog.querySelector(".session-booking-scene");
  const calendar = document.querySelector("#session-booking-calendar");
  const monthLabel = document.querySelector("#session-booking-month-label");
  const selectedDateLabel = document.querySelector("#session-booking-selected-date");
  const durationInput = document.querySelector("#session-booking-duration");
  const modeInput = document.querySelector("#session-booking-mode");
  const timeOptions = document.querySelector("#session-booking-time-options");
  const slotStatus = document.querySelector("#session-booking-slots-status");
  const selectionHint = document.querySelector("#session-booking-selection-hint");
  const continueButton = document.querySelector("#session-booking-continue");
  const detailsForm = document.querySelector("#session-booking-details");
  const detailsStatus = document.querySelector("#session-booking-form-status");
  const serviceInput = document.querySelector("#session-booking-service");
  const submitButton = document.querySelector("#session-booking-submit");
  let selectedDate = "";
  let selectedTime = "";
  let monthCursor;
  let availableSlots = [];
  let slotRequest = 0;
  let clockTimer;
  let apiPromise;

  const pad = (value) => String(value).padStart(2, "0");
  const dateKey = (year, month, day) => `${year}-${pad(month + 1)}-${pad(day)}`;
  const dateFromKey = (value) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day, 12);
  };
  const istParts = (date = new Date()) => Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(date).map(({ type, value }) => [type, value]),
  );
  const todayKey = () => {
    const parts = istParts();
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const displayDate = (key, options = { weekday: "long", month: "long", day: "numeric" }) => (
    new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(new Date(`${key}T12:00:00Z`))
  );
  const timeZoneLabel = () => {
    try {
      return new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "short" })
        .formatToParts(new Date())
        .find((part) => part.type === "timeZoneName")?.value || timeZone;
    } catch {
      return timeZone;
    }
  };
  const timeLabel = (time) => {
    const [hour, minute] = time.slice(0, 5).split(":").map(Number);
    return `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`;
  };
  const sceneForHour = (hour) => {
    if (hour >= 5 && hour < 10) return "morning";
    if (hour >= 10 && hour < 16) return "day";
    if (hour >= 16 && hour < 20) return "sunset";
    return "night";
  };
  const setScene = (hour) => {
    const timeOfDay = sceneForHour(hour);
    scene.dataset.timeOfDay = timeOfDay;
    document.querySelector("#session-booking-scene-label").textContent = {
      morning: "A fresh morning",
      day: "A little space in your day",
      sunset: "A softer evening",
      night: "A quiet moment tonight",
    }[timeOfDay];
  };
  const updateClock = () => {
    const now = new Date();
    const parts = istParts(now);
    const hour = Number(parts.hour);
    const timeParts = new Intl.DateTimeFormat("en-US", {
      timeZone, hour: "numeric", minute: "2-digit", hour12: true,
    }).formatToParts(now);
    document.querySelector("#session-booking-clock-date").textContent = displayDate(todayKey(), {
      weekday: "long", month: "long", day: "numeric",
    });
    document.querySelector("#session-booking-clock-time").textContent = timeParts
      .filter((part) => part.type === "hour" || part.type === "minute")
      .map((part) => part.value)
      .join(":");
    document.querySelector("#session-booking-clock-period").textContent = timeParts
      .find((part) => part.type === "dayPeriod")?.value || "";
    document.querySelector("#session-booking-clock-zone").textContent = `VARĀM · ${timeZoneLabel()}`;
    document.querySelector("#session-booking-timezone-hint").textContent = `Times are shown in ${timeZone} (${timeZoneLabel()}).`;
    if (!selectedTime) setScene(hour);
  };

  async function ensureApi() {
    if (typeof window.varamApi === "function") return;
    if (!apiPromise) {
      apiPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = `${location.pathname.includes("/admin/") ? "../" : ""}assets/js/api.js`;
        script.onload = resolve;
        script.onerror = () => reject(new Error("The booking service could not be reached. Please try again."));
        document.head.append(script);
      });
    }
    await apiPromise;
    if (typeof window.varamApi !== "function") {
      throw new Error("The booking service could not be reached. Please try again.");
    }
  }

  function fileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not read the payment screenshot. Please choose it again."));
      reader.readAsDataURL(file);
    });
  }

  function updatePaymentFields() {
    const selectedServiceId = serviceInput.selectedOptions[0]?.dataset.serviceId;
    const free = freeServiceIds.includes(selectedServiceId);
    document.querySelector(".session-booking-payment-note").hidden = free;
    detailsForm.elements.paymentScreenshotFile.closest("label").hidden = free;
    detailsForm.elements.paymentScreenshotFile.required = !free;
  }

  async function loadPaymentInstructions() {
    if (!paymentOptionsPromise) paymentOptionsPromise = window.varamApi("/booking-options");
    const options = await paymentOptionsPromise;
    document.querySelector("#session-booking-payment-instructions").textContent = options.paymentInstructions;
    freeServiceIds = options.freeServiceIds || [];
    updatePaymentFields();
  }

  function renderCalendar() {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    monthLabel.textContent = new Intl.DateTimeFormat("en-IN", {
      month: "long", year: "numeric",
    }).format(monthCursor);
    const firstWeekday = new Date(year, month, 1).getDay();
    const dayCount = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let index = 0; index < firstWeekday; index += 1) cells.push('<span class="session-booking-calendar-empty" aria-hidden="true"></span>');
    for (let day = 1; day <= dayCount; day += 1) {
      const key = dateKey(year, month, day);
      const disabled = key < todayKey();
      const selected = key === selectedDate;
      cells.push(`<button type="button" data-session-date="${key}" aria-label="${displayDate(key)}"${selected ? ' aria-pressed="true" class="is-selected"' : ' aria-pressed="false"'}${disabled ? " disabled" : ""}>${day}</button>`);
    }
    while (cells.length % 7) cells.push('<span class="session-booking-calendar-empty" aria-hidden="true"></span>');
    calendar.innerHTML = `${["S", "M", "T", "W", "T", "F", "S"].map((day) => `<span class="session-booking-weekday" aria-hidden="true">${day}</span>`).join("")}${cells.join("")}`;
    const [currentYear, currentMonth] = todayKey().split("-").map(Number);
    document.querySelector("#session-booking-previous").disabled = (
      year < currentYear || (year === currentYear && month <= currentMonth - 1)
    );
  }

  function renderTimes() {
    timeOptions.replaceChildren();
    if (!availableSlots.length) return;
    availableSlots.forEach((slot) => {
      const time = slot.time.slice(0, 5);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "session-booking-time-option";
      button.classList.toggle("is-selected", time === selectedTime);
      button.setAttribute("aria-pressed", String(time === selectedTime));
      button.dataset.sessionTime = time;
      button.innerHTML = `<span>${timeLabel(time)}</span><small>${durationInput.value} min</small>`;
      timeOptions.append(button);
    });
  }

  function updateSelection() {
    selectedDateLabel.textContent = selectedDate ? displayDate(selectedDate) : "Choose a date";
    continueButton.disabled = !selectedDate || !selectedTime;
    selectionHint.textContent = selectedTime
      ? `${displayDate(selectedDate, { month: "short", day: "numeric" })} · ${timeLabel(selectedTime)} IST`
      : "Select a date and time to continue.";
    renderCalendar();
    renderTimes();
  }

  async function loadSlots(autoAdvance = false) {
    const requestId = ++slotRequest;
    selectedTime = "";
    availableSlots = [];
    setScene(Number(istParts().hour));
    updateSelection();
    slotStatus.textContent = "Checking available times…";
    try {
      await ensureApi();
      await loadPaymentInstructions();
      const fetchSlots = (date) => {
        const query = new URLSearchParams({
          date,
          durationMinutes: durationInput.value,
          mode: modeInput.value,
        });
        return window.varamApi(`/slots?${query}`);
      };
      let slots = await fetchSlots(selectedDate);
      if (requestId !== slotRequest || !dialog.open) return;
      let nextAvailableDate = false;
      if (autoAdvance && !slots.length) {
        const startingDate = dateFromKey(selectedDate);
        for (let offset = 1; offset <= 14; offset += 1) {
          const candidateDate = new Date(startingDate);
          candidateDate.setDate(candidateDate.getDate() + offset);
          const candidateKey = dateKey(candidateDate.getFullYear(), candidateDate.getMonth(), candidateDate.getDate());
          const candidateSlots = await fetchSlots(candidateKey);
          if (requestId !== slotRequest || !dialog.open) return;
          if (candidateSlots.length) {
            selectedDate = candidateKey;
            monthCursor = dateFromKey(candidateKey);
            slots = candidateSlots;
            nextAvailableDate = true;
            break;
          }
        }
      }
      availableSlots = slots;
      slotStatus.textContent = nextAvailableDate
        ? `No availability today. Showing the next available day: ${displayDate(selectedDate)}.`
        : slots.length
          ? `${slots.length} time${slots.length === 1 ? "" : "s"} available`
          : "No available times on this day. Please choose another date.";
      updateSelection();
    } catch (error) {
      if (requestId !== slotRequest || !dialog.open) return;
      slotStatus.textContent = error.message || "Unable to load session times.";
    }
  }

  function setStep(step) {
    dialog.querySelectorAll("[data-booking-step]").forEach((panel) => {
      panel.hidden = panel.dataset.bookingStep !== step;
    });
    dialog.querySelectorAll("[data-booking-progress]").forEach((item) => {
      const current = item.dataset.bookingProgress === step;
      item.classList.toggle("is-current", current);
      item.classList.toggle("is-complete", step === "success" || (step === "details" && item.dataset.bookingProgress === "schedule"));
    });
    const panel = dialog.querySelector(`[data-booking-step="${step}"]`);
    panel?.scrollTo?.({ top: 0 });
  }

  function updateSummary() {
    const mode = modeInput.value;
    const duration = Number(durationInput.value);
    document.querySelector("#session-booking-summary").textContent = (
      `${displayDate(selectedDate, { weekday: "short", month: "long", day: "numeric" })} · ${timeLabel(selectedTime)} ${timeZoneLabel()} · ${duration} min · ${mode}`
    );
  }

  async function loadDurations(requestedDuration, autoAdvance = false) {
    durationInput.disabled = true;
    modeInput.disabled = true;
    slotStatus.textContent = "Loading session options…";
    try {
      await ensureApi();
      const options = await window.varamApi("/booking-options");
      if (!Array.isArray(options.sessionDurations) || !options.sessionDurations.length) {
        throw new Error("Online booking is not set up yet. Please contact us directly.");
      }
      if (typeof options.timezone === "string" && options.timezone !== timeZone) {
        new Intl.DateTimeFormat("en", { timeZone: options.timezone }).format(new Date());
        timeZone = options.timezone;
        selectedDate = todayKey();
        monthCursor = dateFromKey(selectedDate);
        updateClock();
        updateSelection();
      }
      durationInput.replaceChildren(...options.sessionDurations.map((duration) => (
        new Option(duration >= 60
          ? `${duration / 60} hour${duration > 60 ? "s" : ""}`
          : `${duration} minutes`, String(duration))
      )));
      durationInput.value = options.sessionDurations.includes(Number(requestedDuration))
        ? String(requestedDuration)
        : String(options.sessionDurations[0]);
      durationInput.disabled = false;
      modeInput.disabled = false;
      await loadSlots(autoAdvance);
    } catch (error) {
      slotStatus.textContent = error.message || "Unable to load booking options.";
    }
  }

  function open({ serviceId = "", durationMinutes = "" } = {}) {
    selectedDate = todayKey();
    selectedTime = "";
    monthCursor = dateFromKey(selectedDate);
    availableSlots = [];
    detailsForm.reset();
    detailsStatus.hidden = true;
    detailsStatus.textContent = "";
    const serviceOption = [...serviceInput.options].find((option) => option.dataset.serviceId === serviceId);
    if (serviceOption) serviceInput.value = serviceOption.value;
    updatePaymentFields();
    modeInput.value = "Online";
    setStep("schedule");
    updateSelection();
    updateClock();
    if (!dialog.open) dialog.showModal();
    clearInterval(clockTimer);
    clockTimer = setInterval(updateClock, 60_000);
    loadDurations(durationMinutes, true);
  }

  document.querySelector("#session-booking-close").addEventListener("click", () => dialog.close());
  document.querySelector("#session-booking-done").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    clearInterval(clockTimer);
    slotRequest += 1;
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  calendar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-session-date]");
    if (!button || button.disabled || button.dataset.sessionDate === selectedDate) return;
    selectedDate = button.dataset.sessionDate;
    updateSelection();
    loadSlots();
  });
  document.querySelector("#session-booking-previous").addEventListener("click", () => {
    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1);
    renderCalendar();
  });
  document.querySelector("#session-booking-next").addEventListener("click", () => {
    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1);
    renderCalendar();
  });
  timeOptions.addEventListener("click", (event) => {
    const button = event.target.closest("[data-session-time]");
    if (!button) return;
    selectedTime = button.dataset.sessionTime;
    setScene(Number(selectedTime.split(":")[0]));
    updateSelection();
  });
  durationInput.addEventListener("change", loadSlots);
  modeInput.addEventListener("change", loadSlots);
  continueButton.addEventListener("click", () => {
    if (!selectedTime) return;
    updateSummary();
    setStep("details");
    serviceInput.focus();
  });
  document.querySelector("#session-booking-back").addEventListener("click", () => setStep("schedule"));
  serviceInput.addEventListener("change", updatePaymentFields);

  detailsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!detailsForm.reportValidity() || !selectedTime) return;
    detailsStatus.hidden = true;
    submitButton.disabled = true;
    submitButton.textContent = "Sending request…";
    const payload = Object.fromEntries(new FormData(detailsForm));
    const selectedServiceId = serviceInput.selectedOptions[0].dataset.serviceId;
    payload.serviceId = selectedServiceId;
    payload.date = selectedDate;
    payload.time = selectedTime;
    payload.durationMinutes = Number(durationInput.value);
    payload.mode = modeInput.value;
    payload.consent = detailsForm.elements.consent.checked;
    try {
      if (!freeServiceIds.includes(selectedServiceId)) {
        const screenshot = detailsForm.elements.paymentScreenshotFile.files[0];
        if (!screenshot) throw new Error("Upload a payment screenshot before submitting the booking.");
        if (screenshot.size > 3 * 1024 * 1024) throw new Error("Payment screenshots must be 3 MB or smaller.");
        payload.paymentScreenshot = await fileAsDataUrl(screenshot);
      }
      delete payload.paymentScreenshotFile;
      await ensureApi();
      await window.varamApi("/bookings", { method: "POST", body: payload });
      setStep("success");
    } catch (error) {
      detailsStatus.textContent = error.message || "Could not submit the booking request.";
      detailsStatus.hidden = false;
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = 'Request this session <span aria-hidden="true">↗</span>';
    }
  });

  window.VaramBooking = { open };

  const params = new URLSearchParams(location.search);
  if (location.pathname.endsWith("/contact.html") && params.get("tab") === "booking") {
    open({ serviceId: params.get("service"), durationMinutes: params.get("duration") });
  }
})();
