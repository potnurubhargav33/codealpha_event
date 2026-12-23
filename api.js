/* api.js - shared helpers: API client, login session, formatting, toasts, navbar.
   Loaded on every page before main.js. */

const $ = (selector, root = document) => root.querySelector(selector);

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/* Turn a DRF error body into one readable sentence. */
function extractMessage(data) {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.join(" ");
  if (data.detail) return Array.isArray(data.detail) ? data.detail.join(" ") : String(data.detail);
  return Object.entries(data)
    .map(([field, msgs]) => {
      const text = Array.isArray(msgs) ? msgs.join(" ") : String(msgs);
      return field === "non_field_errors" ? text : `${field.replace(/_/g, " ")}: ${text}`;
    })
    .join(" ");
}

const API = {
  TOKEN_KEY: "ers_token",
  USER_KEY: "ers_user",

  token() { return localStorage.getItem(this.TOKEN_KEY); },
  user() {
    try { return JSON.parse(localStorage.getItem(this.USER_KEY)); } catch (e) { return null; }
  },
  save(token, user) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  async request(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (this.token()) headers["Authorization"] = "Token " + this.token();

    let response;
    try {
      response = await fetch("/api" + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new ApiError("Cannot reach the server. Is it running?", 0, null);
    }

    let data = null;
    if (response.status !== 204) {
      try { data = await response.json(); } catch (e) { data = null; }
    }
    if (!response.ok) {
      if (response.status === 401 && this.token()) this.clear(); // stale or invalid token
      throw new ApiError(extractMessage(data) || "Something went wrong.", response.status, data);
    }
    return data;
  },

  get(path) { return this.request("GET", path); },
  post(path, body) { return this.request("POST", path, body || {}); },
  put(path, body) { return this.request("PUT", path, body); },
  del(path) { return this.request("DELETE", path); },
};

/* ---------- small formatting helpers ---------- */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}
function dateParts(iso) { return iso.split("-").map(Number); }          // "2027-01-22" -> [2027, 1, 22]
function fmtDate(iso) { const [y, m, d] = dateParts(iso); return `${d} ${MONTHS[m - 1]} ${y}`; }
function fmtWeekday(iso) { const [y, m, d] = dateParts(iso); return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; }
function fmtTime(t) {
  let [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${suffix}`;
}
function fmtDateTime(isoDateTime) { return fmtDate(isoDateTime.slice(0, 10)); }
function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}
function safeNext(fallback) {
  const next = new URLSearchParams(location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/* ---------- toast messages ---------- */
function toast(message, type = "success") {
  const box = $("#toast-box");
  const el = document.createElement("div");
  el.className = `toast align-items-center text-bg-${type} border-0`;
  el.setAttribute("role", "alert");
  el.innerHTML = `<div class="d-flex"><div class="toast-body"></div>
    <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button></div>`;
  el.querySelector(".toast-body").textContent = message;
  box.appendChild(el);
  el.addEventListener("hidden.bs.toast", () => el.remove());
  new bootstrap.Toast(el, { delay: 4500 }).show();
}
/* A message that should appear after the next page load (e.g. after a redirect). */
function flash(message, type = "success") {
  sessionStorage.setItem("ers_flash", JSON.stringify({ message, type }));
}
function showFlash() {
  const raw = sessionStorage.getItem("ers_flash");
  if (!raw) return;
  sessionStorage.removeItem("ers_flash");
  try { const f = JSON.parse(raw); toast(f.message, f.type); } catch (e) { /* ignore */ }
}

/* ---------- navbar ---------- */
function renderNavbar() {
  const user = API.user();
  const page = document.body.dataset.page;
  const links = [
    ["/", "Home", "home"],
    ["/events/", "Events", "events"],
    ["/my-registrations/", "My Registrations", "my_registrations"],
  ];
  if (user && user.is_staff) links.push(["/dashboard/", "Admin Dashboard", "dashboard"]);

  $("#nav-links").innerHTML = links.map(([href, label, key]) =>
    `<li class="nav-item"><a class="nav-link ${page === key || (key === "events" && page === "event_detail") ? "active" : ""}" href="${href}">${label}</a></li>`
  ).join("");

  $("#nav-auth").innerHTML = user
    ? `<span class="text-white-50 small d-none d-lg-inline"><i class="bi bi-person-circle me-1"></i>${esc(user.full_name)}</span>
       <button class="btn btn-outline-light btn-sm" id="btn-logout">Log out</button>`
    : `<a class="btn btn-outline-light btn-sm" href="/login/">Log in</a>
       <a class="btn btn-accent btn-sm" href="/signup/">Sign up</a>`;

  const logout = $("#btn-logout");
  if (logout) {
    logout.addEventListener("click", async () => {
      try { await API.post("/logout/"); } catch (e) { /* token may already be invalid */ }
      API.clear();
      flash("You have been logged out.");
      location.href = "/";
    });
  }
}
