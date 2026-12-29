const feedback = document.querySelector("#appointments-status");
const appointmentList = document.querySelector("#appointment-list");
const slotList = document.querySelector("#slot-list");
let appointments = [];
let slots = [];
let activeTab = "appointments";
const escapeText = (text = "") => String(text).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
function message(text) {
  feedback.textContent = text;
  feedback.hidden = !text;
}
async function load() {
  try {
    await varamApi("/auth/me");
    const data = await varamApi("/appointments");
    appointments = data.appointments || [];
    slots = data.slots || [];
    const summary = data.summary || {};
    for (const [id, value] of Object.entries({
      "pending-count": summary.pending || 0,
      "payment-review-count": summary.payment_review || 0,
      "confirmed-count": summary.confirmed || 0,
      "today-count": summary.todayCount || 0,
      "completed-count": summary.completed || 0,
      "available-count": summary.availableSlots || 0,
    })) document.getElementById(id).textContent = value;
    render();
  } catch (error) {
    localStorage.removeItem("varam_admin_token");
    message(error.message || "Please sign in as an admin.");
    setTimeout(() => { location.href = "login.html"; }, 800);
  }
}
function render() {
  const query = document.querySelector("#appointment-search").value.toLowerCase();
  const filter = document.querySelector("#status-filter").value;
  const matches = appointments.filter((item) => {
    const words = `${item.name} ${item.email} ${item.phone || ""} ${item.service}`.toLowerCase();
    return (filter === "All" || item.status === filter) && words.includes(query);
  });
  appointmentList.innerHTML = matches.length ? matches.map((item) => `
    <article class="appt-row-card" data-appointment="${escapeText(item._id)}">
      <div class="appt-row-top"><strong>${escapeText(item.name)}</strong><span class="appt-badge">${escapeText(item.status)}</span></div>
      <div class="appt-row-meta"><span>${escapeText(item.service)}</span> · <span>${escapeText(item.date)} at ${escapeText(item.time)}</span> · <span>${escapeText(item.mode)}</span></div>
      <div class="appt-row-meta"><a href="mailto:${escapeText(item.email)}">${escapeText(item.email)}</a> · ${escapeText(item.phone || "")} · ${escapeText(item.paymentStatus || "Unpaid")}</div>
      ${item.hasPaymentScreenshot ? `<div class="appt-payment-review"><button type="button" class="button button-outline" data-view-proof>View payment screenshot</button><img class="appt-payment-proof-preview" data-proof-preview alt="Uploaded payment screenshot" hidden>${item.paymentStatus === "Verified" && item.status === "Confirmed" ? `<p>${item.confirmationSentAt ? "Confirmation email sent." : "Confirmation email is not marked as sent."} ${item.meetingLink ? `<a href="${escapeText(item.meetingLink)}" target="_blank" rel="noopener noreferrer">Meeting link ↗</a>` : ""}</p><button type="button" class="button button-outline" data-resend-confirmation>Resend confirmation</button>` : item.status === "Pending" ? `<label>Meeting link${item.mode === "Online" ? " *" : ""}<input type="url" data-meeting-link placeholder="https://…"${item.mode === "Online" ? " required" : ""}></label><button type="button" class="button button-dark" data-verify-payment>Verify payment and email confirmation</button>` : ""}</div>` : item.paymentStatus === "Not Required" ? `<div class="appt-payment-review"><p>Free session · no payment proof required.</p>${item.status === "Confirmed" ? `<p>${item.confirmationSentAt ? "Confirmation email sent." : "Confirmation email is not marked as sent."} ${item.meetingLink ? `<a href="${escapeText(item.meetingLink)}" target="_blank" rel="noopener noreferrer">Meeting link ↗</a>` : ""}</p><button type="button" class="button button-outline" data-resend-confirmation>Resend confirmation</button>` : item.status === "Pending" ? `<label>Meeting link${item.mode === "Online" ? " *" : ""}<input type="url" data-meeting-link placeholder="https://…"${item.mode === "Online" ? " required" : ""}></label><button type="button" class="button button-dark" data-confirm-free>Confirm free booking and email client</button>` : `<p>Free session · ${escapeText(item.status)}.</p>`}</div>` : ""}
      <label>Update status <select data-status><option${item.status === "Pending" ? " selected" : ""}>Pending</option><option${item.status === "Confirmed" ? " selected" : ""}>Confirmed</option><option${item.status === "Rescheduled" ? " selected" : ""}>Rescheduled</option><option${item.status === "Completed" ? " selected" : ""}>Completed</option><option${item.status === "Cancelled" ? " selected" : ""}>Cancelled</option><option${item.status === "Rejected" ? " selected" : ""}>Rejected</option></select></label>
      <button type="button" class="delete-button" data-delete-appointment="${escapeText(item._id)}">Delete appointment</button>
    </article>`).join("") : '<p class="appt-empty-msg">No appointments match your current filters.</p>';
  slotList.innerHTML = slots.length ? slots.map((slot) => `
    <article class="admin-row" data-slot="${escapeText(slot._id)}"><div><strong>${escapeText(slot.date)} · ${escapeText(slot.time)}</strong><p>${escapeText(slot.durationMinutes)} minutes · ${escapeText(slot.mode)} · ${escapeText(slot.status)}</p></div><div><button class="button button-outline" data-toggle-slot>${slot.status === "Blocked" ? "Unblock" : "Block"}</button> <button class="delete-button" data-delete-slot>Delete</button></div></article>`).join("") : '<p class="appt-empty-msg">No time slots have been created.</p>';
  appointmentList.querySelectorAll("[data-status]").forEach((select) => select.addEventListener("change", async (event) => {
    const id = event.target.closest("[data-appointment]").dataset.appointment;
    try { await varamApi(`/appointments/${encodeURIComponent(id)}`, { method: "PATCH", body: { status: event.target.value } }); message("Appointment updated."); await load(); }
    catch (error) { message(error.message); }
  }));
  appointmentList.querySelectorAll("[data-delete-appointment]").forEach((button) => button.addEventListener("click", async () => {
    if (!confirm("Delete this appointment permanently?")) return;
    try { await varamApi(`/appointments/${encodeURIComponent(button.dataset.deleteAppointment)}`, { method: "DELETE" }); message("Appointment deleted and slot released."); await load(); }
    catch (error) { message(error.message); }
  }));
  appointmentList.querySelectorAll("[data-view-proof]").forEach((button) => button.addEventListener("click", async () => {
    const row = button.closest("[data-appointment]");
    const preview = row.querySelector("[data-proof-preview]");
    try {
      const token = localStorage.getItem("varam_admin_token");
      const response = await fetch(`${window.VARAM_API_BASE}/appointments/${encodeURIComponent(row.dataset.appointment)}/payment-proof`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Could not load the payment screenshot.");
      const reader = new FileReader();
      const screenshotBlob = await response.blob();
      const screenshotData = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not display the payment screenshot."));
        reader.readAsDataURL(screenshotBlob);
      });
      preview.src = screenshotData;
      preview.hidden = false;
    } catch (error) { message(error.message); }
  }));
  appointmentList.querySelectorAll("[data-verify-payment]").forEach((button) => button.addEventListener("click", async () => {
    const row = button.closest("[data-appointment]");
    const link = row.querySelector("[data-meeting-link]");
    if (link.required && !link.value.trim()) { link.reportValidity(); return; }
    try {
      await varamApi(`/appointments/${encodeURIComponent(row.dataset.appointment)}/verify-payment`, {
        method: "POST", body: { meetingLink: link.value.trim() },
      });
      message("Payment verified, booking confirmed, and confirmation email sent.");
      await load();
    } catch (error) { message(error.message); }
  }));
  appointmentList.querySelectorAll("[data-confirm-free]").forEach((button) => button.addEventListener("click", async () => {
    const row = button.closest("[data-appointment]");
    const link = row.querySelector("[data-meeting-link]");
    if (link.required && !link.value.trim()) { link.reportValidity(); return; }
    try {
      await varamApi(`/appointments/${encodeURIComponent(row.dataset.appointment)}/confirm-free`, {
        method: "POST", body: { meetingLink: link.value.trim() },
      });
      message("Free booking confirmed and confirmation email sent.");
      await load();
    } catch (error) { message(error.message); }
  }));
  appointmentList.querySelectorAll("[data-resend-confirmation]").forEach((button) => button.addEventListener("click", async () => {
    const id = button.closest("[data-appointment]").dataset.appointment;
    try {
      await varamApi(`/appointments/${encodeURIComponent(id)}/resend-confirmation`, { method: "POST" });
      message("Booking confirmation email sent again.");
      await load();
    } catch (error) { message(error.message); }
  }));
  slotList.querySelectorAll("[data-toggle-slot]").forEach((button) => button.addEventListener("click", async () => {
    const row = button.closest("[data-slot]");
    const slot = slots.find((item) => item._id === row.dataset.slot);
    try { await varamApi(`/appointments/slots/${encodeURIComponent(slot._id)}`, { method: "PATCH", body: { status: slot.status === "Blocked" ? "Available" : "Blocked" } }); message("Time slot updated."); await load(); }
    catch (error) { message(error.message); }
  }));
  slotList.querySelectorAll("[data-delete-slot]").forEach((button) => button.addEventListener("click", async () => {
    const id = button.closest("[data-slot]").dataset.slot;
    try { await varamApi(`/appointments/slots/${encodeURIComponent(id)}`, { method: "DELETE" }); message("Time slot removed."); await load(); }
    catch (error) { message(error.message); }
  }));
}
document.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
  activeTab = button.dataset.tab;
  document.querySelector("#appointment-panel").hidden = activeTab !== "appointments";
  document.querySelector("#slot-panel").hidden = activeTab !== "slots";
  document.querySelectorAll(".appt-tab").forEach((item) => item.classList.toggle("is-active", item === button));
}));
document.querySelector("#appointment-search").addEventListener("input", render);
document.querySelector("#status-filter").addEventListener("change", render);
document.querySelector("#slot-form").elements.date.value = new Date().toLocaleDateString("en-CA");
document.querySelector("#slot-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  values.durationMinutes = Number(values.durationMinutes);
  try { await varamApi("/appointments/slots", { method: "POST", body: values }); message("Time slot added."); event.currentTarget.reset(); await load(); }
  catch (error) { message(error.message); }
});
const dialog = document.querySelector("#new-appointment-dialog");
document.querySelector("#show-new-appointment").addEventListener("click", () => dialog.showModal());
document.querySelector("#close-appointment").addEventListener("click", () => dialog.close());
document.querySelector("#new-appointment-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  values.durationMinutes = Number(values.durationMinutes);
  values.status = "Confirmed";
  values.paymentStatus = "Unpaid";
  values.source = "Admin";
  try { await varamApi("/appointments", { method: "POST", body: values }); dialog.close(); message("New appointment created."); event.currentTarget.reset(); await load(); }
  catch (error) { message(error.message); }
});
load();
