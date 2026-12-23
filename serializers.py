from rest_framework import serializers

from .models import Event, Registration


class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = [
            "id",
            "name",
            "description",
            "date",
            "time",
            "location",
            "max_participants",
            "available_seats",
        ]
        read_only_fields = ["available_seats"]  # always calculated by the server

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Give the event a name.")
        return value.strip()

    def validate_max_participants(self, value):
        if value < 1:
            raise serializers.ValidationError("Enter at least 1 seat.")
        return value

    def validate(self, attrs):
        # Don't allow shrinking the event below the seats that are already booked.
        if self.instance is not None and "max_participants" in attrs:
            booked = self.instance.max_participants - self.instance.available_seats
            if attrs["max_participants"] < booked:
                raise serializers.ValidationError(
                    {"max_participants": f"{booked} seats are already booked. Enter {booked} or more."}
                )
        return attrs

    def create(self, validated_data):
        validated_data["available_seats"] = validated_data["max_participants"]
        return super().create(validated_data)

    def update(self, instance, validated_data):
        new_max = validated_data.get("max_participants", instance.max_participants)
        # Keep the booked count the same; only the free seats change.
        validated_data["available_seats"] = instance.available_seats + (new_max - instance.max_participants)
        return super().update(instance, validated_data)


class RegisterInputSerializer(serializers.Serializer):
    event = serializers.IntegerField()


class RegistrationSerializer(serializers.ModelSerializer):
    event = EventSerializer(read_only=True)

    class Meta:
        model = Registration
        fields = ["id", "event", "registered_at", "status"]


class ParticipantSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = Registration
        fields = ["id", "user_name", "user_email", "registered_at", "status"]
