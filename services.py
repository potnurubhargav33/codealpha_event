"""Business rules for registering and cancelling. Kept in one place so the
API views stay small and the seat counting is always done the same way."""
from django.db import transaction

from .models import Event, Registration


class RegistrationError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.status_code = status_code


def register_user(user, event_id):
    with transaction.atomic():
        try:
            event = Event.objects.select_for_update().get(pk=event_id)
        except Event.DoesNotExist:
            raise RegistrationError("Event not found.", 404)

        already = Registration.objects.filter(
            user=user, event=event, status=Registration.Status.CONFIRMED
        ).exists()
        if already:
            raise RegistrationError("You are already registered for this event.")
        if event.available_seats <= 0:
            raise RegistrationError("Sorry, this event is full.")

        registration = Registration.objects.create(user=user, event=event)
        event.available_seats -= 1  # seat taken
        event.save(update_fields=["available_seats"])
    return registration


def cancel_registration(registration):
    with transaction.atomic():
        event = Event.objects.select_for_update().get(pk=registration.event_id)
        registration.refresh_from_db()
        if registration.status == Registration.Status.CANCELLED:
            raise RegistrationError("This registration is already cancelled.")

        registration.status = Registration.Status.CANCELLED
        registration.save(update_fields=["status"])
        event.available_seats = min(event.available_seats + 1, event.max_participants)  # seat released
        event.save(update_fields=["available_seats"])
    return registration
