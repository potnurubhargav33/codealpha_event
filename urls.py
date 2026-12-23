from django.urls import path

from . import views

urlpatterns = [
    path("events/", views.EventListCreateView.as_view(), name="api-events"),
    path("events/<int:pk>/", views.EventDetailView.as_view(), name="api-event-detail"),
    path("events/<int:pk>/participants/", views.EventParticipantsView.as_view(), name="api-participants"),
    path("register/", views.RegisterView.as_view(), name="api-register"),
    path("my-registrations/", views.MyRegistrationsView.as_view(), name="api-my-registrations"),
    path("registrations/<int:pk>/", views.RegistrationDetailView.as_view(), name="api-registration-detail"),
]
