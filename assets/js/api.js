window.VARAM_API_BASE = window.VARAM_API_BASE || (
  location.hostname === "localhost" || location.hostname === "127.0.0.1"
    ? "http://localhost:5001/api"
    : "/api"
);

window.varamApi = async function varamApi(path, options = {}) {
  const token = localStorage.getItem("varam_admin_token");
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${window.VARAM_API_BASE}${path}`, {
    ...options,
    headers,
    body: options.body && typeof options.body !== "string" && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
};
