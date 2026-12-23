"""Load sample data: 8 Tech Fest events, an admin account and demo users.

    python manage.py seed_events           # add sample data (skips if events already exist)
    python manage.py seed_events --reset   # wipe events/registrations first, then add again
"""
from django.core.management.base import BaseCommand

from accounts.models import User
from events.models import Event, Registration
from events.services import register_user

# name, description, date, time, location, max participants, seats already taken by others
EVENTS = [
    ("Opening Keynote: AI in Everyday Engineering",
     "A 60-minute talk on how working engineers use AI tools on real projects, followed by a student Q&A.",
     "2027-01-22", "09:30", "Main Auditorium", 300, 212),
    ("CodeSprint Hackathon (24h)",
     "Teams of up to four build a working prototype overnight around a surprise theme announced at kick-off.",
     "2027-01-22", "18:00", "Innovation Lab, Block C", 80, 71),
    ("Capture the Flag: Cyber Arena",
     "A jeopardy-style CTF with web, crypto, forensics and reverse-engineering challenges for all levels.",
     "2027-01-23", "10:00", "CS Lab 2", 60, 60),
    ("RoboRace Challenge",
     "Build or bring a line-following robot and race it through a timed obstacle track.",
     "2027-01-23", "14:00", "Mechanical Workshop Ground", 40, 26),
    ("Machine Learning Workshop",
     "A hands-on session that takes you from a raw CSV to a trained, evaluated model in Python.",
     "2027-01-24", "10:00", "Seminar Hall A", 120, 54),
    ("Full-Stack Web Dev Bootcamp",
     "Build and deploy a small Django and JavaScript app in one afternoon with guided exercises.",
     "2027-01-24", "14:00", "Computer Center, Room 204", 50, 33),
    ("Startup Pitch Night",
     "Student founders pitch to a panel of investors and operators. The audience votes for a People's Choice award.",
     "2027-01-24", "17:30", "Amphitheatre", 100, 18),
    ("Gaming Showdown",
     "Single-elimination brackets for three games, run on matched PCs with referee-supervised matches.",
     "2027-01-23", "16:00", "Student Activity Centre", 64, 40),
]

PARTICIPANTS = [
    ("Ananya Reddy", "ananya@college.edu"),
    ("Rohan Sharma", "rohan@college.edu"),
    ("Priya Iyer", "priya@college.edu"),
]


class Command(BaseCommand):
    help = "Create sample events, an admin user and demo users."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing events and registrations first.")

    def handle(self, *args, **options):
        if options["reset"]:
            Registration.objects.all().delete()
            Event.objects.all().delete()
            self.stdout.write("Old events and registrations deleted.")

        admin, created = User.objects.get_or_create(
            email="admin@example.com",
            defaults={"full_name": "Fest Admin", "is_staff": True, "is_superuser": True},
        )
        if created:
            admin.set_password("admin12345")
            admin.save()

        demo, created = User.objects.get_or_create(
            email="aarav@college.edu", defaults={"full_name": "Aarav Mehta"}
        )
        if created:
            demo.set_password("demo12345")
            demo.save()

        others = []
        for full_name, email in PARTICIPANTS:
            user, created = User.objects.get_or_create(email=email, defaults={"full_name": full_name})
            if created:
                user.set_password("demo12345")
                user.save()
            others.append(user)

        if Event.objects.exists():
            self.stdout.write(self.style.WARNING("Events already exist. Use --reset to recreate them."))
            return

        events = []
        for name, description, date, time, location, maximum, taken in EVENTS:
            events.append(
                Event.objects.create(
                    name=name,
                    description=description,
                    date=date,
                    time=time,
                    location=location,
                    max_participants=maximum,
                    available_seats=maximum - taken,  # 'taken' stands for other attendees
                )
            )

        # A few real registrations so the participants list and My Registrations have data.
        register_user(demo, events[4].id)   # Machine Learning Workshop
        register_user(demo, events[6].id)   # Startup Pitch Night
        for user in others:
            register_user(user, events[0].id)
            register_user(user, events[1].id)

        self.stdout.write(self.style.SUCCESS(f"Created {len(events)} events."))
        self.stdout.write("Admin login : admin@example.com / admin12345")
        self.stdout.write("Demo user   : aarav@college.edu / demo12345")
