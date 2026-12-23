from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from accounts.models import User

from .models import Event, Registration


class ApiBase(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            "admin@example.com", "pass12345", full_name="Admin", is_staff=True
        )
        self.user = User.objects.create_user("a@example.com", "pass12345", full_name="Asha User")
        self.other = User.objects.create_user("b@example.com", "pass12345", full_name="Bala User")
        self.event = Event.objects.create(
            name="Workshop", description="Learn", date="2027-01-22", time="10:00",
            location="Hall A", max_participants=2,
        )

    def login_as(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def seats(self):
        self.event.refresh_from_db()
        return self.event.available_seats


class EventApiTests(ApiBase):
    payload = {
        "name": "New Event", "description": "Desc", "date": "2027-02-01",
        "time": "09:00", "location": "Lab", "max_participants": 10,
    }

    def test_anyone_can_list_and_view_events(self):
        res = self.client.get("/api/events/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.json()), 1)
        res = self.client.get(f"/api/events/{self.event.id}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["available_seats"], 2)

    def test_missing_event_is_404(self):
        self.assertEqual(self.client.get("/api/events/999/").status_code, 404)

    def test_create_requires_admin(self):
        self.assertEqual(self.client.post("/api/events/", self.payload, format="json").status_code, 401)
        self.login_as(self.user)
        self.assertEqual(self.client.post("/api/events/", self.payload, format="json").status_code, 403)

    def test_admin_creates_event_with_all_seats_free(self):
        self.login_as(self.admin)
        res = self.client.post("/api/events/", self.payload, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["available_seats"], 10)

    def test_create_validates_input(self):
        self.login_as(self.admin)
        res = self.client.post("/api/events/", {**self.payload, "name": "", "max_participants": 0}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("name", res.json())
        self.assertIn("max_participants", res.json())

    def test_update_changes_free_seats_with_maximum(self):
        self.login_as(self.admin)
        res = self.client.put(f"/api/events/{self.event.id}/", {**self.payload, "max_participants": 5}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["available_seats"], 5)

    def test_cannot_shrink_below_booked_seats(self):
        for u in (self.user, self.other):
            self.login_as(u)
            self.client.post("/api/register/", {"event": self.event.id}, format="json")
        self.login_as(self.admin)
        res = self.client.put(f"/api/events/{self.event.id}/", {**self.payload, "max_participants": 1}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("max_participants", res.json())

    def test_admin_deletes_event(self):
        self.login_as(self.admin)
        res = self.client.delete(f"/api/events/{self.event.id}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Event.objects.exists())

    def test_participants_admin_only(self):
        self.login_as(self.user)
        self.client.post("/api/register/", {"event": self.event.id}, format="json")
        self.assertEqual(self.client.get(f"/api/events/{self.event.id}/participants/").status_code, 403)
        self.login_as(self.admin)
        res = self.client.get(f"/api/events/{self.event.id}/participants/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()[0]["user_email"], "a@example.com")


class RegistrationApiTests(ApiBase):
    def register(self, user, event=None):
        self.login_as(user)
        return self.client.post("/api/register/", {"event": (event or self.event).id}, format="json")

    def test_register_requires_login(self):
        res = self.client.post("/api/register/", {"event": self.event.id}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_register_decreases_seats(self):
        res = self.register(self.user)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["registration"]["status"], "Confirmed")
        self.assertEqual(self.seats(), 1)

    def test_duplicate_registration_blocked(self):
        self.register(self.user)
        res = self.register(self.user)
        self.assertEqual(res.status_code, 400)
        self.assertIn("already registered", res.json()["detail"])
        self.assertEqual(self.seats(), 1)

    def test_full_event_blocked(self):
        self.register(self.user)
        self.register(self.other)
        extra = User.objects.create_user("c@example.com", "pass12345", full_name="Chitra")
        res = self.register(extra)
        self.assertEqual(res.status_code, 400)
        self.assertIn("full", res.json()["detail"])
        self.assertEqual(self.seats(), 0)

    def test_unknown_event_is_404(self):
        self.login_as(self.user)
        res = self.client.post("/api/register/", {"event": 999}, format="json")
        self.assertEqual(res.status_code, 404)

    def test_missing_event_field_is_400(self):
        self.login_as(self.user)
        self.assertEqual(self.client.post("/api/register/", {}, format="json").status_code, 400)

    def test_cancel_increases_seats_and_allows_reregistering(self):
        reg_id = self.register(self.user).json()["registration"]["id"]
        res = self.client.delete(f"/api/registrations/{reg_id}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["registration"]["status"], "Cancelled")
        self.assertEqual(self.seats(), 2)
        self.assertEqual(self.register(self.user).status_code, 201)
        self.assertEqual(self.seats(), 1)

    def test_cancel_twice_fails(self):
        reg_id = self.register(self.user).json()["registration"]["id"]
        self.client.delete(f"/api/registrations/{reg_id}/")
        res = self.client.delete(f"/api/registrations/{reg_id}/")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.seats(), 2)

    def test_cannot_cancel_someone_elses_registration(self):
        reg_id = self.register(self.user).json()["registration"]["id"]
        self.login_as(self.other)
        self.assertEqual(self.client.delete(f"/api/registrations/{reg_id}/").status_code, 404)
        self.assertEqual(self.seats(), 1)

    def test_my_registrations_lists_only_own(self):
        self.register(self.user)
        self.register(self.other)
        self.login_as(self.user)
        res = self.client.get("/api/my-registrations/")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["event"]["name"], "Workshop")
        self.assertEqual(Registration.objects.count(), 2)

    def test_my_registrations_requires_login(self):
        self.assertEqual(self.client.get("/api/my-registrations/").status_code, 401)


class PageTests(TestCase):
    def test_pages_render(self):
        event = Event.objects.create(
            name="E", description="d", date="2027-01-22", time="10:00", location="L", max_participants=1
        )
        for url in ["/", "/events/", f"/events/{event.id}/", "/signup/", "/login/", "/my-registrations/", "/dashboard/"]:
            res = self.client.get(url)
            self.assertEqual(res.status_code, 200, url)
        self.assertContains(self.client.get("/"), "Event Registration System")

    def test_admin_site_user_forms_render(self):
        admin = User.objects.create_superuser("root@example.com", "pass12345", full_name="Root")
        self.client.force_login(admin)
        self.assertEqual(self.client.get("/admin/accounts/user/add/").status_code, 200)
        self.assertEqual(self.client.get(f"/admin/accounts/user/{admin.id}/change/").status_code, 200)
        self.assertEqual(self.client.get("/admin/events/event/add/").status_code, 200)
