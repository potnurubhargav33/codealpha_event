# Event Registration System (TechNova 2027 Tech Fest)

A complete event registration web app.

- **Backend:** Python, Django, Django REST Framework, SQLite
- **Frontend:** HTML5, CSS3, JavaScript, Bootstrap 5 (the Django server also serves the pages, so you only run one command)

## 1. Project structure

```
event_registration_system/
├── README.md
├── backend/
│   ├── manage.py                     <- Django command-line tool
│   ├── requirements.txt              <- Python packages to install
│   ├── config/                       <- project settings
│   │   ├── settings.py
│   │   ├── urls.py                   <- API routes + page routes
│   │   ├── wsgi.py / asgi.py
│   ├── accounts/                     <- User model, signup, login, logout
│   │   ├── models.py  serializers.py  views.py  urls.py  admin.py  tests.py
│   │   └── migrations/
│   └── events/                       <- Event + Registration models and API
│       ├── models.py  serializers.py  views.py  urls.py  admin.py  tests.py
│       ├── services.py               <- register / cancel rules (seat counting)
│       ├── permissions.py
│       ├── management/commands/seed_events.py   <- sample data
│       └── migrations/
└── frontend/
    ├── templates/                    <- HTML pages (Bootstrap 5)
    │   ├── base.html  index.html  events.html  event_detail.html
    │   ├── signup.html  login.html  my_registrations.html  dashboard.html
    └── static/
        ├── css/style.css
        └── js/api.js  main.js        <- API calls, forms, buttons
```

## 2. Run it in VS Code (step by step)

You need **Python 3.10 or newer** (check with `python --version`). On macOS/Linux use `python3` and `pip3` if `python` is not found.

1. Unzip the project and open the `event_registration_system` folder in VS Code (**File > Open Folder**).
2. Open the terminal: **Terminal > New Terminal**.
3. Go to the backend folder:
   ```
   cd backend
   ```
4. Create a virtual environment (a private box for this project's packages):
   ```
   python -m venv venv
   ```
5. Activate it:
   - Windows (PowerShell): `venv\Scripts\Activate.ps1`
     (if PowerShell blocks it, run `Set-ExecutionPolicy -Scope Process Bypass` first)
   - Windows (Command Prompt): `venv\Scripts\activate.bat`
   - macOS / Linux: `source venv/bin/activate`

   You should now see `(venv)` at the start of the terminal line.
6. Install the packages:
   ```
   pip install -r requirements.txt
   ```
7. Create the database tables:
   ```
   python manage.py makemigrations
   python manage.py migrate
   ```
   (The migration files are already included, so `makemigrations` will say "No changes detected". That is fine.)
8. Load the sample Tech Fest data:
   ```
   python manage.py seed_events
   ```
9. Start the server:
   ```
   python manage.py runserver
   ```
10. Open **http://127.0.0.1:8000/** in your browser. Stop the server with `Ctrl + C`.

### Sample accounts (created by `seed_events`)

| Role  | Email                | Password   |
|-------|----------------------|------------|
| Admin | admin@example.com    | admin12345 |
| User  | aarav@college.edu    | demo12345  |

Aarav is already registered for two events. "Capture the Flag" starts full so you can see the full-event message.

To start over with fresh sample data: `python manage.py seed_events --reset`.

## 3. What each page does

| URL                  | Page |
|----------------------|------|
| `/`                  | Home: hero, upcoming events, View Events and Register Now buttons |
| `/events/`           | All events as cards, with search, View Details and Register buttons |
| `/events/<id>/`      | Full event details, seat meter and the registration form |
| `/signup/`           | User registration: Full Name, Email, Password, Confirm Password |
| `/login/`            | Log in |
| `/my-registrations/` | Your registrations with status and a Cancel Registration button |
| `/dashboard/`        | Admin dashboard: add, edit, delete events and view participants (admin accounts only) |
| `/admin/`            | Django's built-in admin site (same admin account) |

## 4. Rules the system enforces

- A user cannot register twice for the same event.
- A full event cannot be registered for.
- Available seats go **down by 1** on registration and **up by 1** on cancellation.
- An admin cannot lower an event's maximum below the seats already booked.
- Only admins (staff users) can create, edit and delete events or see participants.
- Passwords are stored hashed, never as plain text.

## 5. API reference

Base URL: `http://127.0.0.1:8000/api`

| Method | Endpoint                         | Who          | What it does |
|--------|----------------------------------|--------------|--------------|
| GET    | `/events/`                       | everyone     | List all events |
| GET    | `/events/<id>/`                  | everyone     | Event details |
| POST   | `/events/`                       | admin        | Create an event |
| PUT    | `/events/<id>/`                  | admin        | Update an event |
| DELETE | `/events/<id>/`                  | admin        | Delete an event |
| POST   | `/register/`                     | logged in    | Register for an event |
| GET    | `/my-registrations/`             | logged in    | Your registrations |
| DELETE | `/registrations/<id>/`           | logged in    | Cancel a registration (seat is released) |
| GET    | `/events/<id>/participants/`     | admin        | Who registered for an event |
| POST   | `/signup/`                       | everyone     | Create an account, returns a token |
| POST   | `/login/`                        | everyone     | Log in, returns a token |
| POST   | `/logout/`                       | logged in    | Delete your token |
| GET    | `/me/`                           | logged in    | Your profile |

Authentication uses a **token**. After login or signup you get `{"token": "abc123...", "user": {...}}`. Send it on protected requests as the header:

```
Authorization: Token abc123...
```

(The word is `Token`, not `Bearer`.)

## 6. Test every endpoint with Postman

Keep the server running (`python manage.py runserver`). In Postman create a new request for each row. For requests with a body choose **Body > raw > JSON**.

**Tip:** create a Postman *environment* with two variables, `base` = `http://127.0.0.1:8000/api` and `token`. Then use `{{base}}/events/` as the URL and `Token {{token}}` as the header value.

### Step 1: log in as admin and copy the token

`POST {{base}}/login/`
```json
{ "email": "admin@example.com", "password": "admin12345" }
```
Expected: `200 OK` with a `token`. Paste it into the `token` variable.

### Step 2: events (public reads)

| Request | Expected |
|---------|----------|
| `GET {{base}}/events/` | `200`, list of 8 events with `available_seats` |
| `GET {{base}}/events/1/` | `200`, one event |
| `GET {{base}}/events/999/` | `404` |

### Step 3: admin writes (add header `Authorization: Token {{token}}`)

`POST {{base}}/events/`
```json
{
  "name": "Photography Walk",
  "description": "A guided campus photo walk.",
  "date": "2027-01-23",
  "time": "07:00",
  "location": "Main Gate",
  "max_participants": 25
}
```
Expected: `201 Created`, `available_seats` is `25`. Note the new `id`.

`PUT {{base}}/events/9/` (use the new id)
```json
{
  "name": "Photography Walk (Sunrise)",
  "description": "A guided campus photo walk at sunrise.",
  "date": "2027-01-23",
  "time": "06:30",
  "location": "Main Gate",
  "max_participants": 30
}
```
Expected: `200 OK`, `available_seats` becomes `30`.

`GET {{base}}/events/1/participants/` Expected: `200`, list of participants.

`DELETE {{base}}/events/9/` Expected: `204 No Content`.

Try `POST {{base}}/events/` with a non-admin token or no token: `403` or `401`.

### Step 4: log in as a normal user

`POST {{base}}/login/`
```json
{ "email": "aarav@college.edu", "password": "demo12345" }
```
Put this token in the `token` variable.

### Step 5: registrations

| Request | Body | Expected |
|---------|------|----------|
| `POST {{base}}/register/` | `{ "event": 4 }` | `201 Created`, event 4 loses one seat |
| `POST {{base}}/register/` | `{ "event": 4 }` again | `400`, "You are already registered for this event." |
| `POST {{base}}/register/` | `{ "event": 3 }` | `400`, "Sorry, this event is full." |
| `POST {{base}}/register/` | `{ "event": 999 }` | `404`, "Event not found." |
| `GET {{base}}/my-registrations/` | | `200`, your registrations with nested event details |
| `DELETE {{base}}/registrations/<id>/` | | `200`, status `Cancelled`, seat returned |
| `DELETE {{base}}/registrations/<id>/` again | | `400`, "already cancelled" |
| `GET {{base}}/my-registrations/` with no token | | `401` |

Check `GET {{base}}/events/4/` before and after to watch `available_seats` change.

### Step 6: sign up a new user

`POST {{base}}/signup/`
```json
{
  "full_name": "Meera Nair",
  "email": "meera@college.edu",
  "password": "secret1234",
  "confirm_password": "secret1234"
}
```
Expected: `201 Created` with a token. Posting the same email again returns `400`. Different passwords return `400` with `confirm_password`.

## 7. Run the automated tests

```
cd backend
python manage.py test
```
27 tests cover signup/login, event permissions and CRUD, registration rules, seat counting, cancellation and page rendering.

## 8. Troubleshooting

- **`python` not found:** try `python3`, or reinstall Python and tick "Add Python to PATH".
- **`No module named django`:** the virtual environment is not active. Run the activate command from step 5, then `pip install -r requirements.txt`.
- **Page loads but has no styling or icons:** Bootstrap is loaded from a CDN, so you need an internet connection.
- **"Cannot reach the server":** the `runserver` command is not running or you closed the terminal.
- **Port already in use:** run `python manage.py runserver 8001` and open `http://127.0.0.1:8001/`.
- **Forgot admin password / want a fresh start:** delete `backend/db.sqlite3`, then repeat steps 7 and 8.
- **Create your own admin:** `python manage.py createsuperuser`.

## 9. Notes for going further

This is a development setup (`DEBUG = True`, a fixed `SECRET_KEY`). Before putting it on a public server, move the secret key to an environment variable, set `DEBUG = False`, set `ALLOWED_HOSTS`, and use a production web server.
