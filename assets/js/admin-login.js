const form = document.querySelector("#admin-login-form");
const errorOutput = document.querySelector("#login-error");
document.querySelector("#toggle-password").addEventListener("click", (event) => {
  const input = form.elements.password;
  const showing = input.type === "text";
  input.type = showing ? "password" : "text";
  event.currentTarget.textContent = showing ? "Show" : "Hide";
  event.currentTarget.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorOutput.hidden = true;
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    const data = await varamApi("/auth/login", {
      method: "POST",
      body: { email: form.elements.email.value, password: form.elements.password.value },
    });
    localStorage.setItem("varam_admin_token", data.token);
    location.href = "dashboard.html";
  } catch (error) {
    errorOutput.textContent = error.message || "Sign-in failed. Please verify your email and password.";
    errorOutput.hidden = false;
  } finally {
    submit.disabled = false;
  }
});
