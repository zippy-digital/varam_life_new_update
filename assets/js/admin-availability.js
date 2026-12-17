const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DURATIONS = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240];
const statusElement = document.querySelector("#availability-status");
let settings;
const setStatus = (text) => { statusElement.textContent = text; };
const escapeText = (text = "") => String(text).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
function render() {
  document.querySelector("#weekly-hours").innerHTML = settings.weeklyHours.slice().sort((a, b) => a.day - b.day).map((hour) => `
    <div class="avail-day-row ${hour.open ? "is-open" : "is-closed"}" data-day="${hour.day}">
      <div class="avail-day-identity"><label class="avail-switch"><input type="checkbox" data-open ${hour.open ? "checked" : ""}><span class="avail-switch-track"></span></label><div class="avail-day-title"><strong>${DAYS[hour.day]}</strong><span>${hour.open ? "Open" : "Unavailable"}</span></div></div>
      <div class="avail-day-times"><label class="avail-time-box"><span>Opens</span><input type="time" data-start value="${escapeText(hour.startTime)}" ${hour.open ? "" : "disabled"}></label><span class="avail-time-dash">to</span><label class="avail-time-box"><span>Closes</span><input type="time" data-end value="${escapeText(hour.endTime)}" ${hour.open ? "" : "disabled"}></label></div>
    </div>`).join("");
  document.querySelector("#durations").innerHTML = DURATIONS.map((duration) => `
    <label class="avail-duration-chip ${settings.sessionDurations.includes(duration) ? "is-active" : ""}"><input type="checkbox" value="${duration}" ${settings.sessionDurations.includes(duration) ? "checked" : ""}>${duration >= 60 ? `${duration / 60} hr${duration > 60 ? "s" : ""}` : `${duration} min`}</label>`).join("");
  document.querySelector("#capacity").value = settings.capacityPerSlot;
  document.querySelector("#timezone").value = settings.timezone;
  document.querySelector("#open-days").textContent = `${settings.weeklyHours.filter((hour) => hour.open).length} / 7`;
  document.querySelector("#duration-count").textContent = settings.sessionDurations.length;
  document.querySelector("#duration-summary").textContent = settings.sessionDurations.map((value) => `${value} min`).join(" · ") || "None selected";
  document.querySelector("#capacity-summary").textContent = settings.capacityPerSlot;
  document.querySelector("#block-count").textContent = settings.blockedRanges.length;
  document.querySelector("#timezone-summary").textContent = settings.timezone;
  document.querySelector("#blocked-ranges").innerHTML = settings.blockedRanges.map((range, index) => `
    <article class="admin-row"><div><strong>${escapeText(range.date)} · ${escapeText(range.startTime)}–${escapeText(range.endTime)}</strong><p>${escapeText(range.label || "Unavailable")}</p></div><button type="button" class="delete-button" data-remove-block="${index}">Remove</button></article>`).join("") || '<p class="admin-empty-text">No date-specific blocks.</p>';
  document.querySelectorAll("[data-day]").forEach((row) => row.querySelector("[data-open]").addEventListener("change", (event) => {
    settings.weeklyHours[Number(row.dataset.day)].open = event.target.checked;
    render();
  }));
  document.querySelectorAll("[data-day]").forEach((row) => {
    row.querySelector("[data-start]").addEventListener("change", (event) => { settings.weeklyHours[Number(row.dataset.day)].startTime = event.target.value; });
    row.querySelector("[data-end]").addEventListener("change", (event) => { settings.weeklyHours[Number(row.dataset.day)].endTime = event.target.value; });
  });
  document.querySelectorAll("#durations input").forEach((input) => input.addEventListener("change", () => {
    settings.sessionDurations = [...document.querySelectorAll("#durations input:checked")].map((item) => Number(item.value)).sort((a, b) => a - b);
    render();
  }));
  document.querySelectorAll("[data-remove-block]").forEach((button) => button.addEventListener("click", () => {
    settings.blockedRanges.splice(Number(button.dataset.removeBlock), 1);
    render();
  }));
}
async function load() {
  try {
    await varamApi("/auth/me");
    settings = await varamApi("/appointments/settings");
    settings = {
      timezone: "Asia/Kolkata",
      weeklyHours: DAYS.map((_, day) => ({ day, open: false, startTime: "09:00", endTime: "17:00" })),
      sessionDurations: [30, 60],
      capacityPerSlot: 1,
      blockedRanges: [],
      ...settings,
    };
    render();
    setStatus("");
  } catch (error) {
    localStorage.removeItem("varam_admin_token");
    setStatus(error.message || "Please sign in as an admin to manage booking availability.");
    document.querySelector("#availability-form").hidden = true;
  }
}
document.querySelector("#weekday-preset").addEventListener("click", () => {
  const monday = settings.weeklyHours.find((hour) => hour.day === 1);
  settings.weeklyHours.forEach((hour) => {
    if (hour.day >= 1 && hour.day <= 5) Object.assign(hour, { open: true, startTime: monday.startTime, endTime: monday.endTime });
  });
  render();
  setStatus("Applied Monday hours to all weekdays. Save changes to publish.");
});
document.querySelector("#add-block").addEventListener("click", () => {
  const date = document.querySelector("#block-date").value;
  const startTime = document.querySelector("#block-start").value;
  const endTime = document.querySelector("#block-end").value;
  if (!date || !startTime || !endTime || endTime <= startTime) {
    setStatus("Choose a date and a valid start and end time.");
    return;
  }
  settings.blockedRanges.push({ date, startTime, endTime, label: document.querySelector("#block-label").value });
  document.querySelector("#block-date").value = "";
  document.querySelector("#block-label").value = "";
  render();
  setStatus("Blocked period added to draft. Save changes to publish.");
});
document.querySelector("#availability-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!settings.sessionDurations.length) { setStatus("Select at least one session duration."); return; }
  settings.capacityPerSlot = Number(document.querySelector("#capacity").value);
  settings.timezone = document.querySelector("#timezone").value;
  try {
    settings = await varamApi("/appointments/settings", { method: "PUT", body: settings });
    render();
    setStatus("Booking hours, durations, capacity, and blocked periods saved.");
  } catch (error) { setStatus(error.message || "Could not save booking availability."); }
});
load();
