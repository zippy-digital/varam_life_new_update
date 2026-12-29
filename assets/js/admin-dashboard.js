const statusEl = document.querySelector("#dashboard-status");
const enquiriesRoot = document.querySelector("#enquiry-list");
const scheduleRoot = document.querySelector("#schedule-list");
let enquiries = [];
let appointments = [];
let selectedStatus = "All";

function showStatus(text) {
  statusEl.textContent = text;
  statusEl.hidden = !text;
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}
function renderEnquiries() {
  const query = document.querySelector("#enquiry-search").value.trim().toLowerCase();
  const filtered = enquiries.filter((item) => {
    const matchesStatus = selectedStatus === "All" || item.status === selectedStatus;
    const text = `${item.name} ${item.email} ${item.subject || ""} ${item.message || ""}`.toLowerCase();
    return matchesStatus && text.includes(query);
  });
  enquiriesRoot.innerHTML = filtered.length ? filtered.map((item) => `
    <article class="admin-enquiry-card" data-id="${escapeHtml(item._id)}">
      <div class="admin-enquiry-head"><div><h3>${escapeHtml(item.name)}</h3><div class="admin-enquiry-meta"><a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a>${item.phone ? ` · ${escapeHtml(item.phone)}` : ""} · ${new Date(item.createdAt).toLocaleDateString()}</div></div>
      <div class="admin-enquiry-controls"><select aria-label="Enquiry status"><option${item.status === "New" ? " selected" : ""}>New</option><option${item.status === "In Progress" ? " selected" : ""}>In Progress</option><option${item.status === "Closed" ? " selected" : ""}>Closed</option></select><button type="button" class="delete-button" data-delete="${escapeHtml(item._id)}">Delete</button></div></div>
      <p>${escapeHtml(item.subject || "General enquiry")}</p><p>${escapeHtml(item.message)}</p>
    </article>`).join("") : '<p class="admin-empty-text">No client enquiries match your filter.</p>';
  enquiriesRoot.querySelectorAll("select").forEach((select) => select.addEventListener("change", async (event) => {
    const id = event.target.closest("[data-id]").dataset.id;
    try {
      await varamApi(`/enquiries/${encodeURIComponent(id)}`, { method: "PATCH", body: { status: event.target.value } });
      showStatus(`Enquiry marked as ${event.target.value}.`);
      await loadDashboard();
    } catch (error) { showStatus(error.message); }
  }));
  enquiriesRoot.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", async () => {
    if (!confirm("Delete this enquiry?")) return;
    try {
      await varamApi(`/enquiries/${encodeURIComponent(button.dataset.delete)}`, { method: "DELETE" });
      showStatus("Enquiry deleted.");
      await loadDashboard();
    } catch (error) { showStatus(error.message); }
  }));
}
function renderSchedule() {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = appointments.filter((item) => item.date >= today && ["Pending", "Confirmed", "Rescheduled"].includes(item.status)).slice(0, 6);
  scheduleRoot.innerHTML = upcoming.length ? upcoming.map((item) => `
    <article class="admin-row"><div><strong>${escapeHtml(item.name)}</strong><p>${escapeHtml(item.service)} · ${escapeHtml(item.date)} at ${escapeHtml(item.time)} · ${escapeHtml(item.status)}</p></div><a href="appointments.html">Open appointments</a></article>`).join("") : '<p class="admin-empty-text">No upcoming appointments.</p>';
}
async function loadDashboard() {
  try {
    const [account, enquiryData, appointmentData] = await Promise.all([
      varamApi("/auth/me"),
      varamApi("/enquiries"),
      varamApi("/appointments"),
    ]);
    document.querySelector("#account-email").textContent = account.email;
    enquiries = Array.isArray(enquiryData) ? enquiryData : [];
    appointments = appointmentData.appointments || [];
    const summary = appointmentData.summary || {};
    document.querySelector("#new-count").textContent = enquiries.filter((item) => item.status === "New").length;
    document.querySelector("#all-count").textContent = `${enquiries.length} total messages`;
    document.querySelector("#pending-count").textContent = summary.pending || 0;
    document.querySelector("#confirmed-count").textContent = `${summary.confirmed || 0} confirmed upcoming`;
    document.querySelector("#slots-count").textContent = summary.availableSlots || 0;
    document.querySelector("#today-count").textContent = `${summary.todayCount || 0} sessions today`;
    renderEnquiries();
    renderSchedule();
  } catch (error) {
    localStorage.removeItem("varam_admin_token");
    showStatus(error.message || "Please sign in as an admin.");
    setTimeout(() => { location.href = "login.html"; }, 800);
  }
}
document.querySelector("#enquiry-search").addEventListener("input", renderEnquiries);
document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
  selectedStatus = button.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach((item) => item.classList.toggle("is-active", item === button));
  renderEnquiries();
}));
document.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
  const showEnquiries = button.dataset.tab === "enquiries";
  document.querySelector("#enquiries-panel").hidden = !showEnquiries;
  scheduleRoot.closest("section").hidden = showEnquiries;
  document.querySelectorAll("[data-tab]").forEach((item) => item.classList.toggle("is-active", item === button));
}));
document.querySelector("#logout").addEventListener("click", () => {
  localStorage.removeItem("varam_admin_token");
  location.href = "login.html";
});
const passwordDialog = document.querySelector("#change-password-dialog");
const passwordForm = document.querySelector("#change-password-form");
const passwordStatus = document.querySelector("#password-change-status");
document.querySelector("#change-password").addEventListener("click", () => {
  passwordForm.reset();
  passwordStatus.hidden = true;
  passwordDialog.showModal();
});
document.querySelector("#close-password-dialog").addEventListener("click", () => passwordDialog.close());
passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = passwordForm.querySelector('[type="submit"]');
  passwordStatus.hidden = true;
  if (passwordForm.elements.newPassword.value !== passwordForm.elements.confirmPassword.value) {
    passwordStatus.textContent = "The new passwords do not match.";
    passwordStatus.hidden = false;
    return;
  }
  submit.disabled = true;
  try {
    const result = await varamApi("/auth/password", {
      method: "PATCH",
      body: {
        currentPassword: passwordForm.elements.currentPassword.value,
        newPassword: passwordForm.elements.newPassword.value,
      },
    });
    passwordDialog.close();
    showStatus(result.message || "Your password has been changed.");
    passwordForm.reset();
  } catch (error) {
    passwordStatus.textContent = error.message || "Could not change the password.";
    passwordStatus.hidden = false;
  } finally { submit.disabled = false; }
});
loadDashboard();
