/* main.js - page logic. Each page has an init function listed in PAGES below.
   Everything talks to the Django REST API through the API helper in api.js. */

/* ================= shared UI pieces ================= */

function seatState(e) {
  if (e.available_seats === 0) return "full";
  if (e.available_seats <= 10 || e.available_seats / e.max_participants <= 0.15) return "warn";
  return "ok";
}

function seatBadge(e) {
  const state = seatState(e);
  if (state === "full") return `<span class="badge text-bg-danger">Full</span>`;
  if (state === "warn") return `<span class="badge text-bg-warning">${e.available_seats} left</span>`;
  return `<span class="badge text-bg-success">${e.available_seats} seats left</span>`;
}

function seatMeter(e, withLabel = true) {
  const booked = e.max_participants - e.available_seats;
  const pct = Math.round((booked / e.max_participants) * 100);
  const state = seatState(e);
  return `<div>
    ${withLabel ? `<div class="d-flex justify-content-between small text-secondary mb-1">
      <span>${e.available_seats} of ${e.max_participants} seats available</span><span>${pct}% booked</span></div>` : ""}
    <div class="seat-meter ${state === "ok" ? "" : state}" role="img" aria-label="${pct}% of seats booked"><div style="width:${pct}%"></div></div>
  </div>`;
}

function emptyState(title, text, extra = "") {
  return `<div class="empty-box"><div class="fw-semibold fs-5 mb-1">${esc(title)}</div><div class="mb-3">${esc(text)}</div>${extra}</div>`;
}

function eventCard(e, mine) {
  const [, month, day] = dateParts(e.date);
  let action;
  if (mine.has(e.id)) {
    action = `<button class="btn btn-success btn-sm flex-fill" disabled><i class="bi bi-check-circle me-1"></i>Registered</button>`;
  } else if (e.available_seats === 0) {
    action = `<button class="btn btn-secondary btn-sm flex-fill" disabled>Event Full</button>`;
  } else {
    action = `<button class="btn btn-primary btn-sm flex-fill" data-register="${e.id}"><i class="bi bi-pencil-square me-1"></i>Register</button>`;
  }
  return `<div class="col"><article class="card event-card h-100 shadow-sm"><div class="card-body d-flex flex-column gap-2">
    <div class="d-flex align-items-center gap-3">
      <div class="date-stub"><span class="d">${day}</span><span class="m">${MONTHS[month - 1]}</span></div>
      <div class="flex-grow-1 small text-secondary">${fmtWeekday(e.date)} &middot; ${fmtTime(e.time)}</div>
      ${seatBadge(e)}
    </div>
    <h3 class="h5 mb-0">${esc(e.name)}</h3>
    <p class="text-secondary small line-clamp-3 mb-1">${esc(e.description)}</p>
    <ul class="list-unstyled small mb-2 event-meta">
      <li><i class="bi bi-calendar3"></i><span>${fmtDate(e.date)}</span></li>
      <li><i class="bi bi-clock"></i><span>${fmtTime(e.time)}</span></li>
      <li><i class="bi bi-geo-alt"></i><span>${esc(e.location)}</span></li>
    </ul>
    ${seatMeter(e)}
    <div class="d-flex gap-2 mt-auto pt-2">
      <a class="btn btn-outline-primary btn-sm flex-fill" href="/events/${e.id}/">View Details</a>${action}
    </div>
  </div></article></div>`;
}

/* Set of event ids the logged-in user is registered for (empty if logged out). */
async function myEventIds() {
  if (!API.user()) return new Set();
  try {
    const regs = await API.get("/my-registrations/");
    return new Set(regs.filter((r) => r.status === "Confirmed").map((r) => r.event.id));
  } catch (e) {
    return new Set();
  }
}

/* Form error helpers (Bootstrap's is-invalid / invalid-feedback). */
function clearErrors(form, alertSelector = "#form-alert") {
  form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
  const alertBox = $(alertSelector);
  if (alertBox) { alertBox.classList.add("d-none"); alertBox.textContent = ""; }
}
function fieldError(form, name, message) {
  const input = form.elements[name];
  if (!input) return false;
  input.classList.add("is-invalid");
  const fb = input.parentElement.querySelector(".invalid-feedback");
  if (fb) fb.textContent = message;
  return true;
}
function showFormErrors(form, error, alertSelector = "#form-alert") {
  const general = [];
  const data = error.data;
  if (data && typeof data === "object" && !data.detail) {
    for (const [field, msgs] of Object.entries(data)) {
      const text = Array.isArray(msgs) ? msgs.join(" ") : String(msgs);
      if (!fieldError(form, field, text)) general.push(text);
    }
  } else {
    general.push(error.message);
  }
  if (general.length) {
    const box = $(alertSelector);
    box.textContent = general.join(" ");
    box.classList.remove("d-none");
  }
  const firstBad = form.querySelector(".is-invalid");
  if (firstBad) firstBad.focus();
}

/* ================= page: home ================= */
async function homePage() {
  const user = API.user();
  const registerBtn = $("#hero-register");
  if (user) registerBtn.setAttribute("href", "/events/");

  const [events, mine] = await Promise.all([API.get("/events/"), myEventIds()]);
  const upcoming = events.filter((e) => e.date >= todayISO());
  const list = (upcoming.length ? upcoming : events).slice(0, 3);
  $("#home-events").innerHTML = list.length
    ? list.map((e) => eventCard(e, mine)).join("")
    : `<div class="col-12">${emptyState("No events yet", "Check back soon.")}</div>`;
  $("#stat-events").textContent = events.length;
  $("#stat-seats").textContent = events.reduce((sum, e) => sum + e.available_seats, 0);
}

/* ================= page: events ================= */
let EVENTS_CACHE = [];
let MY_EVENT_IDS = new Set();

async function eventsPage() {
  [EVENTS_CACHE, MY_EVENT_IDS] = await Promise.all([API.get("/events/"), myEventIds()]);
  renderEventGrid();
  const box = $("#search");
  if (!box.dataset.bound) {
    box.dataset.bound = "1";
    box.addEventListener("input", renderEventGrid);
  }
}

function renderEventGrid() {
  const q = $("#search").value.trim().toLowerCase();
  const list = EVENTS_CACHE.filter((e) => `${e.name} ${e.description} ${e.location}`.toLowerCase().includes(q));
  $("#events-grid").innerHTML = list.length
    ? list.map((e) => eventCard(e, MY_EVENT_IDS)).join("")
    : `<div class="col-12">${emptyState("No events match", "Try a different search.")}</div>`;
}

/* ================= page: event details ================= */
async function eventDetailPage() {
  const id = Number($("#event-root").dataset.eventId);
  const root = $("#event-content");

  let e;
  try {
    e = await API.get(`/events/${id}/`);
  } catch (err) {
    root.innerHTML = emptyState("Event not found", "It may have been removed.",
      `<a class="btn btn-primary" href="/events/">Back to events</a>`);
    return;
  }

  const user = API.user();
  let registration = null;
  if (user) {
    try {
      const regs = await API.get("/my-registrations/");
      registration = regs.find((r) => r.event.id === id && r.status === "Confirmed") || null;
    } catch (err) { /* treated as logged out */ }
  }

  let panel;
  if (registration) {
    panel = `<h2 class="h5">You're registered</h2>
      <p class="text-secondary small">Registered on ${fmtDateTime(registration.registered_at)}. Your seat is confirmed.</p>
      <div class="alert alert-success py-2"><i class="bi bi-check-circle me-1"></i>Status: Confirmed</div>
      <button class="btn btn-outline-danger w-100" data-cancel="${registration.id}">Cancel Registration</button>`;
  } else if (e.available_seats === 0) {
    panel = `<h2 class="h5">Event full</h2>
      <p class="text-secondary small">All ${e.max_participants} seats are taken. If someone cancels, a seat opens up here.</p>
      <a class="btn btn-outline-primary w-100" href="/events/">Browse other events</a>`;
  } else if (!API.user()) {
    panel = `<h2 class="h5">Register for this event</h2>
      <p class="text-secondary small">Log in or create an account to reserve one of the ${e.available_seats} remaining seats.</p>
      <a class="btn btn-primary w-100 mb-2" href="/login/?next=${encodeURIComponent(location.pathname)}">Log in</a>
      <a class="btn btn-outline-primary w-100" href="/signup/?next=${encodeURIComponent(location.pathname)}">Create account</a>`;
  } else {
    panel = `<h2 class="h5">Register for this event</h2>
      <form id="register-form" novalidate>
        <div class="alert alert-danger d-none" id="register-alert" role="alert"></div>
        <div class="mb-3"><label class="form-label" for="reg-name">Full Name</label>
          <input class="form-control" id="reg-name" value="${esc(user.full_name)}" readonly></div>
        <div class="mb-3"><label class="form-label" for="reg-email">Email</label>
          <input class="form-control" id="reg-email" value="${esc(user.email)}" readonly></div>
        <button class="btn btn-primary w-100" type="submit">Confirm Registration</button>
        <p class="text-secondary small mt-2 mb-0">One seat per person. You can cancel from My Registrations.</p>
      </form>`;
  }

  document.title = `${e.name} | Event Registration System`;
  root.innerHTML = `<div class="row g-4">
    <div class="col-lg-8">
      <h1 class="fw-bold mb-3">${esc(e.name)}</h1>
      <p class="fs-5 text-secondary">${esc(e.description)}</p>
      <div class="row g-3 my-3">
        <div class="col-sm-4"><div class="fact"><small>Date</small><b>${fmtWeekday(e.date)}, ${fmtDate(e.date)}</b></div></div>
        <div class="col-sm-4"><div class="fact"><small>Time</small><b>${fmtTime(e.time)}</b></div></div>
        <div class="col-sm-4"><div class="fact"><small>Location</small><b>${esc(e.location)}</b></div></div>
      </div>
      <div class="card panel-card p-3">${seatMeter(e)}</div>
    </div>
    <div class="col-lg-4"><div class="card panel-card sticky-panel"><div class="card-body p-4">${panel}</div></div></div>
  </div>`;

  const form = $("#register-form");
  if (form) {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        const res = await API.post("/register/", { event: id });
        toast(res.message);
        await eventDetailPage();
      } catch (err) {
        const box = $("#register-alert");
        box.textContent = err.message;
        box.classList.remove("d-none");
        toast(err.message, "danger");
        btn.disabled = false;
      }
    });
  }
}

/* ================= page: sign up ================= */
function signupPage() {
  if (API.user()) { location.href = "/events/"; return; }
  const next = new URLSearchParams(location.search).get("next");
  if (next) $("#to-login").href = "/login/?next=" + encodeURIComponent(next);

  const form = $("#signup-form");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    clearErrors(form);
    const data = Object.fromEntries(new FormData(form));
    if (data.password !== data.confirm_password) {
      fieldError(form, "confirm_password", "Passwords do not match.");
      form.elements.confirm_password.focus();
      return;
    }
    try {
      const res = await API.post("/signup/", data);
      API.save(res.token, res.user);
      flash(`Welcome, ${res.user.full_name.split(" ")[0]}! Your account is ready.`);
      location.href = safeNext("/events/");
    } catch (err) {
      showFormErrors(form, err);
    }
  });
}

/* ================= page: log in ================= */
function loginPage() {
  if (API.user()) { location.href = "/events/"; return; }
  const next = new URLSearchParams(location.search).get("next");
  if (next) $("#to-signup").href = "/signup/?next=" + encodeURIComponent(next);

  const form = $("#login-form");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    clearErrors(form);
    try {
      const res = await API.post("/login/", Object.fromEntries(new FormData(form)));
      API.save(res.token, res.user);
      flash(`Welcome back, ${res.user.full_name.split(" ")[0]}.`);
      location.href = safeNext(res.user.is_staff ? "/dashboard/" : "/events/");
    } catch (err) {
      showFormErrors(form, err);
    }
  });
}

/* ================= page: my registrations ================= */
async function myRegistrationsPage() {
  if (!API.user()) { location.href = "/login/?next=/my-registrations/"; return; }
  const regs = await API.get("/my-registrations/");
  const confirmed = regs.filter((r) => r.status === "Confirmed").length;
  $("#my-subtitle").textContent = `${confirmed} confirmed · signed in as ${API.user().email}`;

  if (!regs.length) {
    $("#my-list").innerHTML = emptyState("No registrations yet", "Pick an event and reserve your seat.",
      `<a class="btn btn-primary" href="/events/">View Events</a>`);
    return;
  }
  $("#my-list").innerHTML = `<div class="row g-3">${regs.map((r) => {
    const e = r.event, ok = r.status === "Confirmed", [, month, day] = dateParts(e.date);
    return `<div class="col-12"><div class="card reg-card shadow-sm ${ok ? "" : "cancelled"}"><div class="card-body">
      <div class="row align-items-center g-3">
        <div class="col-auto"><div class="date-stub"><span class="d">${day}</span><span class="m">${MONTHS[month - 1]}</span></div></div>
        <div class="col">
          <h2 class="h5 mb-1"><a class="text-decoration-none" href="/events/${e.id}/">${esc(e.name)}</a></h2>
          <div class="small text-secondary"><i class="bi bi-calendar3"></i> ${fmtWeekday(e.date)}, ${fmtDate(e.date)}
            &middot; <i class="bi bi-clock"></i> ${fmtTime(e.time)}
            &middot; <i class="bi bi-geo-alt"></i> ${esc(e.location)}</div>
          <div class="small text-secondary mt-1">Registered on ${fmtDateTime(r.registered_at)} &middot; ID #${r.id}</div>
        </div>
        <div class="col-12 col-md-auto d-flex align-items-center gap-2">
          <span class="badge ${ok ? "text-bg-success" : "text-bg-danger"}">${r.status}</span>
          ${ok ? `<button class="btn btn-outline-danger btn-sm" data-cancel="${r.id}">Cancel Registration</button>` : ""}
        </div>
      </div></div></div></div>`;
  }).join("")}</div>`;
}

/* ================= page: admin dashboard ================= */
let DASH_EVENTS = [];
let eventModal = null;
let partsModal = null;

async function dashboardPage() {
  const user = API.user();
  if (!user) { location.href = "/login/?next=/dashboard/"; return; }
  if (!user.is_staff) {
    $("#dash-root").innerHTML = emptyState("Admins only", "Log in with an admin account to manage events.",
      `<a class="btn btn-primary" href="/login/?next=/dashboard/">Log in as admin</a>`);
    return;
  }
  $("#btn-add-event").classList.remove("d-none");
  if (!eventModal) {
    eventModal = new bootstrap.Modal($("#eventModal"));
    partsModal = new bootstrap.Modal($("#partsModal"));
    $("#btn-add-event").addEventListener("click", () => openEventForm(null));
    $("#event-form").addEventListener("submit", saveEvent);
    $("#dash-root").addEventListener("click", onDashClick);
  }
  await loadDashboard();
}

async function loadDashboard() {
  DASH_EVENTS = await API.get("/events/");
  const booked = DASH_EVENTS.reduce((n, e) => n + (e.max_participants - e.available_seats), 0);
  const capacity = DASH_EVENTS.reduce((n, e) => n + e.max_participants, 0);
  const full = DASH_EVENTS.filter((e) => e.available_seats === 0).length;

  const rows = DASH_EVENTS.map((e) => `<tr>
    <td><div class="fw-semibold">${esc(e.name)}</div><div class="small text-secondary">${esc(e.location)}</div></td>
    <td class="text-nowrap">${fmtDate(e.date)}<div class="small text-secondary">${fmtTime(e.time)}</div></td>
    <td style="min-width:160px">${seatMeter(e, false)}<div class="small text-secondary mt-1">${e.max_participants - e.available_seats} / ${e.max_participants} booked</div></td>
    <td class="text-nowrap">
      <button class="btn btn-sm btn-outline-secondary" data-parts="${e.id}"><i class="bi bi-people"></i> Participants</button>
      <button class="btn btn-sm btn-outline-primary" data-edit="${e.id}"><i class="bi bi-pencil"></i> Edit</button>
      <button class="btn btn-sm btn-outline-danger" data-delete="${e.id}"><i class="bi bi-trash"></i> Delete</button>
    </td></tr>`).join("");

  $("#dash-root").innerHTML = `
    <div class="row g-3 mb-4">
      <div class="col-sm-4"><div class="stat-tile"><small>Events</small><b>${DASH_EVENTS.length}</b></div></div>
      <div class="col-sm-4"><div class="stat-tile"><small>Seats booked</small><b>${booked}<span class="fs-6 text-secondary"> / ${capacity}</span></b></div></div>
      <div class="col-sm-4"><div class="stat-tile"><small>Fully booked</small><b>${full}</b></div></div>
    </div>
    ${DASH_EVENTS.length ? `<div class="table-responsive bg-white border rounded-3">
      <table class="table align-middle mb-0"><thead class="table-light"><tr><th>Event</th><th>Date</th><th>Seats</th><th>Actions</th></tr></thead>
      <tbody>${rows}</tbody></table></div>` : emptyState("No events", "Add the first one with the Add Event button.")}`;
}

function onDashClick(ev) {
  const edit = ev.target.closest("[data-edit]");
  const del = ev.target.closest("[data-delete]");
  const parts = ev.target.closest("[data-parts]");
  if (edit) openEventForm(Number(edit.dataset.edit));
  if (del) deleteEvent(Number(del.dataset.delete));
  if (parts) showParticipants(Number(parts.dataset.parts));
}

function openEventForm(id) {
  const form = $("#event-form");
  clearErrors(form, "#event-form-alert");
  form.reset();
  const e = id ? DASH_EVENTS.find((x) => x.id === id) : null;
  $("#eventModalTitle").textContent = e ? "Edit event" : "Add event";
  form.elements.id.value = e ? e.id : "";
  form.elements.name.value = e ? e.name : "";
  form.elements.description.value = e ? e.description : "";
  form.elements.date.value = e ? e.date : "";
  form.elements.time.value = e ? e.time.slice(0, 5) : "10:00";
  form.elements.location.value = e ? e.location : "";
  form.elements.max_participants.value = e ? e.max_participants : 50;
  eventModal.show();
}

async function saveEvent(ev) {
  ev.preventDefault();
  const form = ev.target;
  clearErrors(form, "#event-form-alert");
  const raw = Object.fromEntries(new FormData(form));
  const id = raw.id;
  const payload = {
    name: raw.name, description: raw.description, date: raw.date, time: raw.time,
    location: raw.location, max_participants: Number(raw.max_participants),
  };
  try {
    if (id) await API.put(`/events/${id}/`, payload);
    else await API.post("/events/", payload);
    eventModal.hide();
    toast(id ? "Event updated." : "Event added.");
    await loadDashboard();
  } catch (err) {
    showFormErrors(form, err, "#event-form-alert");
  }
}

async function deleteEvent(id) {
  const e = DASH_EVENTS.find((x) => x.id === id);
  if (!confirm(`Delete "${e.name}"? All its registrations will be deleted too.`)) return;
  try {
    await API.del(`/events/${id}/`);
    toast("Event deleted.");
    await loadDashboard();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function showParticipants(id) {
  const e = DASH_EVENTS.find((x) => x.id === id);
  $("#partsModalTitle").textContent = `Participants: ${e.name}`;
  $("#parts-body").innerHTML = `<div class="text-center py-4"><div class="spinner-border" role="status"></div></div>`;
  partsModal.show();
  try {
    const list = await API.get(`/events/${id}/participants/`);
    $("#parts-body").innerHTML = list.length
      ? `<div class="table-responsive"><table class="table table-sm align-middle"><thead><tr>
          <th>Reg ID</th><th>Name</th><th>Email</th><th>Registered</th><th>Status</th></tr></thead><tbody>
          ${list.map((r) => `<tr><td>#${r.id}</td><td>${esc(r.user_name)}</td><td>${esc(r.user_email)}</td>
            <td>${fmtDateTime(r.registered_at)}</td>
            <td><span class="badge ${r.status === "Confirmed" ? "text-bg-success" : "text-bg-danger"}">${r.status}</span></td></tr>`).join("")}
          </tbody></table></div>
          <p class="small text-secondary mb-0">Seats shown as booked on the dashboard can also include walk-in seats that have no account.</p>`
      : `<p class="text-secondary mb-0">No one has registered yet.</p>`;
  } catch (err) {
    $("#parts-body").innerHTML = `<div class="alert alert-danger mb-0">${esc(err.message)}</div>`;
  }
}

/* ================= global click handlers (register / cancel buttons) ================= */
document.addEventListener("click", async (ev) => {
  const reg = ev.target.closest("[data-register]");
  if (reg) {
    if (!API.user()) {
      location.href = "/login/?next=" + encodeURIComponent(location.pathname);
      return;
    }
    reg.disabled = true;
    try {
      const res = await API.post("/register/", { event: Number(reg.dataset.register) });
      toast(res.message);
      await reloadPage();
    } catch (err) {
      toast(err.message, "danger");
      reg.disabled = false;
    }
    return;
  }

  const cancel = ev.target.closest("[data-cancel]");
  if (cancel) {
    if (!confirm("Cancel this registration? Your seat will be released.")) return;
    cancel.disabled = true;
    try {
      const res = await API.del(`/registrations/${cancel.dataset.cancel}/`);
      toast(res.message);
      await reloadPage();
    } catch (err) {
      toast(err.message, "danger");
      cancel.disabled = false;
    }
  }
});

/* ================= start-up ================= */
const PAGES = {
  home: homePage,
  events: eventsPage,
  event_detail: eventDetailPage,
  signup: signupPage,
  login: loginPage,
  my_registrations: myRegistrationsPage,
  dashboard: dashboardPage,
};

async function reloadPage() {
  const init = PAGES[document.body.dataset.page];
  if (init) await init();
}

document.addEventListener("DOMContentLoaded", async () => {
  renderNavbar();
  showFlash();
  try {
    await reloadPage();
  } catch (err) {
    if (err.status === 401) {
      location.href = "/login/?next=" + encodeURIComponent(location.pathname);
    } else {
      toast(err.message, "danger");
    }
  }
});
