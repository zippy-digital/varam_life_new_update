const enquiryForm = document.querySelector("#enquiry-form");
const bookingForm = document.querySelector("#booking-form");
const contactParams = new URLSearchParams(location.search);
const statusMessage = (element, text, isError = false) => {
  element.textContent = text;
  element.hidden = false;
  element.classList.toggle("contact-error-banner", isError);
};

const requestedService = [...bookingForm.elements.service.options].find(
  (option) => option.dataset.serviceId === contactParams.get("service"),
);
if (requestedService) {
  bookingForm.elements.service.value = requestedService.value;
  document.querySelector("#enquiry-subject").value = requestedService.textContent;
}

document.querySelector("[data-today]").textContent = new Date().toLocaleDateString("en-US", {
  month: "short", day: "numeric", year: "numeric",
});

document.querySelectorAll("[data-mode]").forEach((tab) => tab.addEventListener("click", () => {
  const booking = tab.dataset.mode === "booking";
  document.querySelectorAll("[data-mode]").forEach((item) => {
    item.classList.toggle("is-active", item === tab);
    item.setAttribute("aria-selected", String(item === tab));
  });
  enquiryForm.hidden = booking;
  bookingForm.hidden = !booking;
}));

document.querySelectorAll("[data-topic]").forEach((button) => button.addEventListener("click", () => {
  const subject = document.querySelector("#enquiry-subject");
  subject.value = subject.value === button.dataset.topic ? "" : button.dataset.topic;
  document.querySelectorAll("[data-topic]").forEach((item) => item.classList.toggle("is-active", item === button && subject.value));
}));

enquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.querySelector("#enquiry-status");
  status.hidden = true;
  const payload = Object.fromEntries(new FormData(enquiryForm));
  payload.subject = payload.subject.trim()
    ? `${payload.subject.trim()} (Preferred: ${payload.replyPreference})`
    : `Preferred reply: ${payload.replyPreference}`;
  delete payload.replyPreference;
  payload.consent = enquiryForm.elements.consent.checked;
  try {
    await varamApi("/contact", { method: "POST", body: payload });
    statusMessage(status, "Thank you for reaching out. Your enquiry has been received.");
    enquiryForm.reset();
  } catch (error) {
    statusMessage(status, error.message || "Unable to send right now. Please try again.", true);
  }
});

const dateInput = document.querySelector("#booking-date");
const durationInput = document.querySelector("#booking-duration");
const timeInput = document.querySelector("#booking-time");
const paymentScreenshotInput = document.querySelector("#booking-payment-screenshot");
let freeServiceIds = ["initial-consultation-assessment"];

function updatePaymentFields() {
  const selectedOption = bookingForm.elements.service.selectedOptions[0];
  const free = freeServiceIds.includes(selectedOption?.dataset.serviceId);
  document.querySelector(".booking-payment-note").hidden = free;
  paymentScreenshotInput.closest("label").hidden = free;
  paymentScreenshotInput.required = !free;
}

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the payment screenshot. Please choose it again."));
    reader.readAsDataURL(file);
  });
}
dateInput.min = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
dateInput.value = dateInput.min;

async function loadBookingOptions() {
  try {
    const options = await varamApi("/booking-options");
    document.querySelector("#booking-payment-instructions").textContent = options.paymentInstructions;
    freeServiceIds = options.freeServiceIds || [];
    updatePaymentFields();
    durationInput.replaceChildren(...options.sessionDurations.map((duration) => {
      const option = document.createElement("option");
      option.value = duration;
      option.textContent = duration >= 60 ? `${duration / 60} hour${duration > 60 ? "s" : ""}` : `${duration} minutes`;
      return option;
    }));
    if (!options.sessionDurations.length) throw new Error("Online booking is not set up yet. Please contact us directly.");
    const requestedDuration = Number(contactParams.get("duration"));
    durationInput.value = options.sessionDurations.includes(requestedDuration)
      ? requestedDuration
      : options.sessionDurations[0];
    await loadSlots();
  } catch (error) {
    const status = document.querySelector("#booking-status");
    statusMessage(status, error.message, true);
  }
}

async function loadSlots() {
  timeInput.innerHTML = '<option value="">Loading available times…</option>';
  try {
    const slots = await varamApi(`/slots?date=${encodeURIComponent(dateInput.value)}&durationMinutes=${encodeURIComponent(durationInput.value)}&mode=${encodeURIComponent(bookingForm.elements.mode.value)}`);
    timeInput.innerHTML = "";
    if (!slots.length) {
      timeInput.innerHTML = '<option value="">No times available for this date</option>';
      return;
    }
    timeInput.add(new Option("Choose a time", ""));
    slots.forEach((slot) => timeInput.add(new Option(slot.time, slot.time)));
  } catch (error) {
    timeInput.innerHTML = '<option value="">Could not load available times</option>';
    statusMessage(document.querySelector("#booking-status"), error.message, true);
  }
}

dateInput.addEventListener("change", loadSlots);
durationInput.addEventListener("change", loadSlots);
bookingForm.elements.mode.addEventListener("change", loadSlots);
bookingForm.elements.service.addEventListener("change", updatePaymentFields);
updatePaymentFields();

bookingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.querySelector("#booking-status");
  status.hidden = true;
  const payload = Object.fromEntries(new FormData(bookingForm));
  const selectedService = bookingForm.elements.service.selectedOptions[0];
  payload.serviceId = selectedService.dataset.serviceId;
  const freeBooking = freeServiceIds.includes(payload.serviceId);
  payload.durationMinutes = Number(payload.durationMinutes);
  payload.consent = bookingForm.elements.consent.checked;
  try {
    if (!freeServiceIds.includes(payload.serviceId)) {
      const screenshot = paymentScreenshotInput.files[0];
      if (!screenshot) throw new Error("Upload a payment screenshot before submitting the booking.");
      if (screenshot.size > 3 * 1024 * 1024) throw new Error("Payment screenshots must be 3 MB or smaller.");
      payload.paymentScreenshot = await fileAsDataUrl(screenshot);
    }
    delete payload.paymentScreenshotFile;
    await varamApi("/bookings", { method: "POST", body: payload });
    statusMessage(status, freeBooking
      ? "Your free booking request has been received. The practice will review it and email your confirmation and meeting link."
      : "Your booking request and payment screenshot have been received. The practice will verify payment and email your confirmation and meeting link.");
    bookingForm.reset();
    dateInput.value = dateInput.min;
    await loadSlots();
  } catch (error) {
    statusMessage(status, error.message || "Could not submit the booking request.", true);
    await loadSlots();
  }
});

const bookingTab = document.querySelector('[data-mode="booking"]');
bookingTab.addEventListener("click", loadBookingOptions);
