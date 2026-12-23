from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q


class Event(models.Model):
    """Event ID (id), name, description, date, time, location, max participants, available seats."""

    name = models.CharField(max_length=200)
    description = models.TextField()
    date = models.DateField()
    time = models.TimeField()
    location = models.CharField(max_length=200)
    max_participants = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    available_seats = models.PositiveIntegerField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["date", "time", "id"]

    def save(self, *args, **kwargs):
        # A brand-new event starts with every seat free.
        if self.available_seats is None:
            self.available_seats = self.max_participants
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Registration(models.Model):
    """Registration ID (id), user, event, registration date and status."""

    class Status(models.TextChoices):
        CONFIRMED = "Confirmed", "Confirmed"
        CANCELLED = "Cancelled", "Cancelled"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="registrations"
    )
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="registrations")
    registered_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.CONFIRMED)

    class Meta:
        ordering = ["-registered_at", "-id"]
        constraints = [
            # One *active* registration per user per event (cancelled ones don't count).
            models.UniqueConstraint(
                fields=["user", "event"],
                condition=Q(status="Confirmed"),
                name="unique_active_registration",
            )
        ]

    def __str__(self):
        return f"{self.user} -> {self.event} ({self.status})"
