from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Event, Registration
from .permissions import IsAdminOrReadOnly
from .serializers import (
    EventSerializer,
    ParticipantSerializer,
    RegisterInputSerializer,
    RegistrationSerializer,
)
from .services import RegistrationError, cancel_registration, register_user


class EventListCreateView(generics.ListCreateAPIView):
    """GET /api/events/  (everyone)  |  POST /api/events/  (admin)"""

    queryset = Event.objects.all()
    serializer_class = EventSerializer
    permission_classes = [IsAdminOrReadOnly]


class EventDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET (everyone), PUT/PATCH/DELETE (admin) on /api/events/<id>/"""

    queryset = Event.objects.all()
    serializer_class = EventSerializer
    permission_classes = [IsAdminOrReadOnly]


class EventParticipantsView(generics.ListAPIView):
    """GET /api/events/<id>/participants/  (admin) - who registered for this event."""

    serializer_class = ParticipantSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        event = get_object_or_404(Event, pk=self.kwargs["pk"])
        return event.registrations.select_related("user").order_by("-registered_at", "-id")


class RegisterView(APIView):
    """POST /api/register/  body: {"event": <id>}  - register the logged-in user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = RegisterInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            registration = register_user(request.user, serializer.validated_data["event"])
        except RegistrationError as exc:
            return Response({"detail": str(exc)}, status=exc.status_code)
        return Response(
            {
                "message": "Registration successful. Your seat is confirmed.",
                "registration": RegistrationSerializer(registration).data,
            },
            status=status.HTTP_201_CREATED,
        )


class MyRegistrationsView(generics.ListAPIView):
    """GET /api/my-registrations/ - the logged-in user's registrations."""

    serializer_class = RegistrationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Registration.objects.filter(user=self.request.user).select_related("event")


class RegistrationDetailView(APIView):
    """DELETE /api/registrations/<id>/ - cancel a registration (the seat is released)."""

    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        queryset = Registration.objects.select_related("event")
        if not request.user.is_staff:
            queryset = queryset.filter(user=request.user)
        registration = get_object_or_404(queryset, pk=pk)
        try:
            registration = cancel_registration(registration)
        except RegistrationError as exc:
            return Response({"detail": str(exc)}, status=exc.status_code)
        registration.event.refresh_from_db()
        return Response(
            {
                "message": "Registration cancelled. Your seat has been released.",
                "registration": RegistrationSerializer(registration).data,
            }
        )
