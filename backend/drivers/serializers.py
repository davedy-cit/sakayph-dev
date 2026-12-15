"""
Serializers for drivers app - Vehicle, Accreditation, Documents.
"""
from rest_framework import serializers
from .models import (
    Vehicle, LGUUnit, DriverAccreditation, DriverDocument,
    VehicleInspection, Franchise, DriverTraining
)
from accounts.models import User


class VehicleSerializer(serializers.ModelSerializer):
    """Serializer for vehicle."""

    vehicle_type_display = serializers.CharField(source='get_vehicle_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    is_documents_valid = serializers.BooleanField(read_only=True)
    or_image_url = serializers.SerializerMethodField()
    cr_image_url = serializers.SerializerMethodField()
    insurance_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Vehicle
        fields = [
            'id', 'driver', 'plate_number', 'vehicle_type', 'vehicle_type_display',
            'brand', 'model', 'color', 'year', 'seat_capacity',
            'status', 'status_display', 'is_primary',
            'or_number', 'cr_number', 'or_expiry', 'cr_expiry', 'insurance_expiry',
            'or_image', 'or_image_url', 'cr_image', 'cr_image_url',
            'insurance_image', 'insurance_image_url',
            'is_documents_valid', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'driver', 'created_at', 'updated_at', 'is_documents_valid']

    def get_or_image_url(self, obj):
        if obj.or_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.or_image.url)
        return None

    def get_cr_image_url(self, obj):
        if obj.cr_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.cr_image.url)
        return None

    def get_insurance_image_url(self, obj):
        if obj.insurance_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.insurance_image.url)
        return None

    def validate_plate_number(self, value):
        """Validate Philippine plate number format."""
        import re
        # Old format: AAA-1234 or new format: AA-1234 or AAA1234
        patterns = [
            r'^[A-Z]{3}-\d{4}$',      # AAA-1234
            r'^[A-Z]{2}-\d{4}$',      # AA-1234
            r'^[A-Z]{3}\d{3}$',       # AAA123
        ]
        if not any(re.match(p, value.upper().replace(' ', '')) for p in patterns):
            raise serializers.ValidationError(
                'Invalid plate number format. Use AAA-1234, AA-1234, or AAA123 format.'
            )
        return value.upper().replace(' ', '')

    def validate_year(self, value):
        """Validate vehicle year."""
        current_year = timezone.now().year
        if value < 1990 or value > current_year + 1:
            raise serializers.ValidationError(
                f'Year must be between 1990 and {current_year + 1}'
            )
        return value


class VehicleRegistrationSerializer(serializers.ModelSerializer):
    """Serializer for initial vehicle registration."""

    class Meta:
        model = Vehicle
        fields = [
            'plate_number', 'vehicle_type', 'brand', 'model', 'color', 'year',
            'seat_capacity', 'or_number', 'cr_number', 'or_expiry', 'cr_expiry',
            'insurance_expiry', 'or_image', 'cr_image', 'insurance_image',
            'is_primary'
        ]
        read_only_fields = ['is_primary']

    def create(self, validated_data):
        validated_data['driver'] = self.context['request'].user
        # Set as primary if it's the first vehicle
        if not Vehicle.objects.filter(driver=validated_data['driver']).exists():
            validated_data['is_primary'] = True
        return super().create(validated_data)


class LGUUnitSerializer(serializers.ModelSerializer):
    """Serializer for LGU unit."""

    lgu_type_display = serializers.CharField(source='get_lgu_type_display', read_only=True)

    class Meta:
        model = LGUUnit
        fields = [
            'id', 'code', 'name', 'lgu_type', 'lgu_type_display',
            'province', 'region', 'contact_email', 'contact_phone',
            'address', 'is_active'
        ]
        read_only_fields = ['id', 'code', 'created_at', 'updated_at']


class DriverAccreditationSerializer(serializers.ModelSerializer):
    """Serializer for driver accreditation."""

    accreditation_status_display = serializers.CharField(source='get_accreditation_status_display', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True)
    driver_phone = serializers.CharField(source='driver.phone', read_only=True)
    lgu_unit_name = serializers.CharField(source='lgu_unit.name', read_only=True)
    lgu_unit_code = serializers.CharField(source='lgu_unit.code', read_only=True)
    verified_by_name = serializers.CharField(source='verified_by.full_name', read_only=True)
    is_verified = serializers.BooleanField(read_only=True)
    is_expired = serializers.BooleanField(read_only=True)
    days_until_expiry = serializers.IntegerField(read_only=True)
    certificate_image_url = serializers.SerializerMethodField()
    qr_code_image_url = serializers.SerializerMethodField()
    vehicles = serializers.SerializerMethodField()
    franchises = serializers.SerializerMethodField()

    class Meta:
        model = DriverAccreditation
        fields = [
            'id', 'driver', 'driver_name', 'driver_phone', 'lgu_unit', 'lgu_unit_name', 'lgu_unit_code',
            'badge_number', 'accreditation_status', 'accreditation_status_display',
            'issued_at', 'expires_at', 'verified_by', 'verified_by_name', 'verified_at',
            'rejection_reason', 'certificate_image', 'certificate_image_url',
            'qr_code_image', 'qr_code_image_url', 'lgu_officer_notes',
            'is_verified', 'is_expired', 'days_until_expiry',
            'vehicles', 'franchises',
            'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'driver', 'badge_number', 'issued_at', 'expires_at',
            'verified_by', 'verified_at', 'certificate_image', 'qr_code_image',
            'vehicles', 'franchises',
            'created_at', 'updated_at'
        ]

    def get_certificate_image_url(self, obj):
        if obj.certificate_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.certificate_image.url)
        return None

    def get_qr_code_image_url(self, obj):
        if obj.qr_code_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.qr_code_image.url)
        return None

    def get_vehicles(self, obj):
        """Return the driver's registered vehicles."""
        vehicles = Vehicle.objects.filter(driver=obj.driver)
        return VehicleSerializer(vehicles, many=True, context=self.context).data

    def get_franchises(self, obj):
        """Return the driver's registered franchises (via their vehicles)."""
        franchises = Franchise.objects.filter(vehicle__driver=obj.driver)
        return FranchiseSerializer(franchises, many=True, context=self.context).data


class DriverAccreditationApplicationSerializer(serializers.Serializer):
    """Serializer for submitting accreditation application."""

    lgu_code = serializers.CharField(max_length=20)
    documents = serializers.ListField(
        child=serializers.DictField(
            child=serializers.CharField()
        ),
        required=False
    )

    def validate_lgu_code(self, value):
        try:
            lgu = LGUUnit.objects.get(code=value, is_active=True)
        except LGUUnit.DoesNotExist:
            raise serializers.ValidationError('Invalid or inactive LGU code')
        return value


class DriverDocumentSerializer(serializers.ModelSerializer):
    """Serializer for driver documents."""

    document_type_display = serializers.CharField(source='get_document_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    reviewed_by_name = serializers.CharField(source='reviewed_by.full_name', read_only=True)
    file_url = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = DriverDocument
        fields = [
            'id', 'driver', 'document_type', 'document_type_display',
            'file', 'file_name', 'file_size', 'mime_type', 'file_url',
            'status', 'status_display', 'expiry_date',
            'reviewed_by', 'reviewed_by_name', 'reviewed_at', 'notes',
            'resubmission_count', 'is_expired', 'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'driver', 'file_name', 'file_size', 'mime_type',
            'reviewed_by', 'reviewed_at', 'created_at', 'updated_at', 'resubmission_count'
        ]

    def get_file_url(self, obj):
        if obj.file:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.file.url)
        return None

    def get_is_expired(self, obj):
        if obj.expiry_date:
            from django.utils import timezone
            return timezone.now().date() > obj.expiry_date
        return False

    def validate_file(self, value):
        """Validate uploaded file."""
        # Check file size (max 10MB)
        if value.size > 10 * 1024 * 1024:
            raise serializers.ValidationError('File size must not exceed 10MB')

        # Check file type
        allowed_types = [
            'application/pdf',
            'image/jpeg', 'image/png', 'image/jpg',
            'image/heic', 'image/heif',
        ]
        if hasattr(value, 'content_type') and value.content_type not in allowed_types:
            raise serializers.ValidationError(
                'File type not allowed. Use PDF, JPEG, PNG, or HEIC.'
            )
        return value


class VehicleInspectionSerializer(serializers.ModelSerializer):
    """Serializer for vehicle inspection."""

    result_display = serializers.CharField(source='get_result_display', read_only=True)
    vehicle_plate = serializers.CharField(source='vehicle.plate_number', read_only=True)
    certificate_image_url = serializers.SerializerMethodField()
    is_due_soon = serializers.BooleanField(read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = VehicleInspection
        fields = [
            'id', 'vehicle', 'vehicle_plate', 'inspection_date', 'next_inspection_due',
            'inspection_center', 'inspector_name', 'result', 'result_display',
            'certificate_image', 'certificate_image_url', 'notes',
            'is_due_soon', 'is_overdue', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'vehicle', 'next_inspection_due', 'created_at', 'updated_at']

    def get_certificate_image_url(self, obj):
        if obj.certificate_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.certificate_image.url)
        return None


class FranchiseSerializer(serializers.ModelSerializer):
    """Serializer for franchise."""

    status_display = serializers.CharField(source='get_status_display', read_only=True)
    vehicle_plate = serializers.CharField(source='vehicle.plate_number', read_only=True)
    lgu_unit_name = serializers.CharField(source='lgu_unit.name', read_only=True)
    franchise_image_url = serializers.SerializerMethodField()
    is_active = serializers.BooleanField(read_only=True)
    is_expired = serializers.BooleanField(read_only=True)
    days_until_expiry = serializers.IntegerField(read_only=True)

    class Meta:
        model = Franchise
        fields = [
            'id', 'vehicle', 'vehicle_plate', 'lgu_unit', 'lgu_unit_name',
            'franchise_number', 'issued_at', 'expires_at', 'status', 'status_display',
            'route_covered', 'franchise_image', 'franchise_image_url', 'notes',
            'is_active', 'is_expired', 'days_until_expiry', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_franchise_image_url(self, obj):
        if obj.franchise_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.franchise_image.url)
        return None

    def validate_franchise_number(self, value):
        if Franchise.objects.filter(franchise_number=value).exists():
            raise serializers.ValidationError('This franchise number is already registered')
        return value


class DriverTrainingSerializer(serializers.ModelSerializer):
    """Serializer for driver training."""

    training_type_display = serializers.CharField(source='get_training_type_display', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True)
    verified_by_name = serializers.CharField(source='verified_by.full_name', read_only=True)
    certificate_image_url = serializers.SerializerMethodField()
    is_valid = serializers.BooleanField(read_only=True)

    class Meta:
        model = DriverTraining
        fields = [
            'id', 'driver', 'driver_name', 'training_type', 'training_type_display',
            'provider', 'certificate_number', 'issued_at', 'expires_at',
            'certificate_image', 'certificate_image_url', 'is_verified',
            'verified_by', 'verified_by_name', 'verified_at', 'notes',
            'is_valid', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'driver', 'is_verified', 'verified_by', 'verified_at', 'created_at', 'updated_at']

    def get_certificate_image_url(self, obj):
        if obj.certificate_image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.certificate_image.url)
        return None

    def validate_certificate_number(self, value):
        if DriverTraining.objects.filter(certificate_number=value).exists():
            raise serializers.ValidationError('This certificate number is already registered')
        return value


class DriverProfileSerializer(serializers.ModelSerializer):
    """Extended driver profile with accreditation and vehicles."""

    driver_id = serializers.UUIDField(source='id', read_only=True)
    user_name = serializers.CharField(source='full_name', read_only=True)
    user_phone = serializers.CharField(source='phone', read_only=True)
    accreditation_status = serializers.CharField(source='driver_profile.accreditation_status', read_only=True)
    accreditation_status_display = serializers.CharField(source='driver_profile.get_accreditation_status_display', read_only=True)
    license_number = serializers.CharField(source='driver_profile.license_number', read_only=True)
    is_online = serializers.BooleanField(source='driver_profile.is_online', read_only=True)
    rating = serializers.DecimalField(source='driver_profile.rating', max_digits=2, decimal_places=1, read_only=True)
    rating_display = serializers.DecimalField(source='driver_profile.rating', max_digits=2, decimal_places=1, read_only=True)
    total_trips = serializers.IntegerField(source='driver_profile.total_trips', read_only=True)
    current_location = serializers.SerializerMethodField()
    max_search_radius_km = serializers.DecimalField(source='driver_profile.max_search_radius_km', max_digits=4, decimal_places=1, read_only=True)
    accepts_pakyawan = serializers.BooleanField(source='driver_profile.accepts_pakyawan', read_only=True)
    preferred_modes = serializers.JSONField(source='driver_profile.preferred_modes', read_only=True)
    payout_method = serializers.CharField(source='driver_profile.payout_method', read_only=True)
    payout_account = serializers.CharField(source='driver_profile.payout_account', read_only=True)
    payout_name = serializers.CharField(source='driver_profile.payout_name', read_only=True)
    accreditation = serializers.SerializerMethodField()
    vehicles = serializers.SerializerMethodField()
    primary_vehicle = serializers.SerializerMethodField()
    documents = serializers.SerializerMethodField()
    trainings = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'driver_id', 'user_name', 'user_phone', 'license_number',
            'accreditation_status', 'accreditation_status_display',
            'is_online', 'rating', 'rating_display', 'total_trips',
            'current_location', 'max_search_radius_km', 'accepts_pakyawan',
            'preferred_modes', 'payout_method', 'payout_account', 'payout_name',
            'accreditation', 'vehicles', 'primary_vehicle', 'documents', 'trainings',
        ]

    def get_current_location(self, obj):
        driver_profile = getattr(obj, 'driver_profile', None)
        if driver_profile:
            loc = driver_profile.current_location
            if loc:
                return {'latitude': loc[0], 'longitude': loc[1]}
        return None

    def get_accreditation(self, obj):
        try:
            accreditation = obj.accreditation
            return DriverAccreditationSerializer(accreditation, context=self.context).data
        except DriverAccreditation.DoesNotExist:
            return None

    def get_vehicles(self, obj):
        vehicles = obj.vehicles.all()
        return VehicleSerializer(vehicles, many=True, context=self.context).data

    def get_primary_vehicle(self, obj):
        primary = obj.vehicles.filter(is_primary=True).first()
        if primary:
            return VehicleSerializer(primary, context=self.context).data
        return None

    def get_documents(self, obj):
        documents = obj.documents.all()
        return DriverDocumentSerializer(documents, many=True, context=self.context).data

    def get_trainings(self, obj):
        trainings = obj.trainings.all()
        return DriverTrainingSerializer(trainings, many=True, context=self.context).data


# Import timezone for validation
from django.utils import timezone