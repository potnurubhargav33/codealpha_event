from django.contrib import admin

from .models import Event, Registration


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("name", "date", "time", "location", "max_participants", "available_seats")
    search_fields = ("name", "location")
    list_filter = ("date",)
    readonly_fields = ("available_seats",)

    def save_model(self, request, obj, form, change):
        # Keep seats consistent when the maximum is edited in the admin site.
        if change:
            old = Event.objects.get(pk=obj.pk)
            obj.available_seats = max(0, old.available_seats + (obj.max_participants - old.max_participants))
        super().save_model(request, obj, form, change)


@admin.register(Registration)
class RegistrationAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "event", "status", "registered_at")
    list_filter = ("status", "event")
    search_fields = ("user__email", "user__full_name", "event__name")
