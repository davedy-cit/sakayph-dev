"""
Admin configuration for accounts app.
"""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User, Passenger, Driver


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ['id', 'full_name', 'phone', 'email', 'user_role', 'account_status', 'is_staff', 'is_active', 'registration_date']
    list_filter = ['user_role', 'account_status', 'is_staff', 'is_superuser', 'is_active', 'registration_date']
    search_fields = ['full_name', 'phone', 'email']
    ordering = ['-registration_date']
    readonly_fields = ['id', 'registration_date', 'last_login', 'password_hash']

    fieldsets = (
        (None, {'fields': ('id', 'phone', 'password_hash')}),
        ('Personal Info', {'fields': ('full_name', 'email', 'date_of_birth', 'gender', 'profile_image')}),
        ('Account', {'fields': ('user_role', 'account_status', 'is_active', 'is_staff', 'is_superuser')}),
        ('Security', {'fields': ('otp_code', 'otp_created_at', 'otp_attempts')}),
        ('Dates', {'fields': ('registration_date', 'last_login')}),
        ('Device', {'fields': ('fcm_token', 'device_id')}),
    )

    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('phone', 'full_name', 'password1', 'password2', 'user_role'),
        }),
    )


@admin.register(Passenger)
class PassengerAdmin(admin.ModelAdmin):
    list_display = ['id', 'user_name', 'user_phone', 'verified_at', 'rating_avg', 'preferred_payment_method']
    list_filter = ['verified_at', 'preferred_payment_method', 'notify_ride_updates']
    search_fields = ['id__full_name', 'id__phone', 'home_address', 'gcash_number']
    readonly_fields = ['id', 'verified_at', 'rating_avg']

    def user_name(self, obj):
        return obj.id.full_name
    user_name.short_description = 'Name'

    def user_phone(self, obj):
        return obj.id.phone
    user_phone.short_description = 'Phone'


@admin.register(Driver)
class DriverAdmin(admin.ModelAdmin):
    list_display = ['id', 'user_name', 'user_phone', 'license_number', 'accreditation_status', 'is_online', 'rating', 'total_trips']
    list_filter = ['accreditation_status', 'is_online', 'payout_method']
    search_fields = ['id__full_name', 'id__phone', 'license_number']
    readonly_fields = ['id', 'rating', 'total_trips', 'location_updated_at']

    fieldsets = (
        ('User', {'fields': ('id',)}),
        ('License & Accreditation', {'fields': ('license_number', 'accreditation_status', 'license_image', 'id_image', 'selfie_image')}),
        ('Status', {'fields': ('is_online', 'rating', 'total_trips', 'current_latitude', 'current_longitude', 'location_updated_at')}),
        ('Preferences', {'fields': ('max_search_radius_km', 'accepts_pakyawan', 'preferred_modes')}),
        ('Payout', {'fields': ('payout_method', 'payout_account', 'payout_name')}),
    )

    def user_name(self, obj):
        return obj.id.full_name
    user_name.short_description = 'Name'

    def user_phone(self, obj):
        return obj.id.phone
    user_phone.short_description = 'Phone'

    actions = ['verify_accreditation', 'suspend_accreditation', 'force_offline']

    def verify_accreditation(self, request, queryset):
        updated = queryset.update(accreditation_status=Driver.AccreditationStatus.VERIFIED)
        self.message_user(request, f'{updated} drivers verified.')
    verify_accreditation.short_description = 'Verify selected drivers'

    def suspend_accreditation(self, request, queryset):
        updated = queryset.update(accreditation_status=Driver.AccreditationStatus.SUSPENDED)
        self.message_user(request, f'{updated} drivers suspended.')
    suspend_accreditation.short_description = 'Suspend selected drivers'

    def force_offline(self, request, queryset):
        updated = queryset.update(is_online=False)
        self.message_user(request, f'{updated} drivers set offline.')
    force_offline.short_description = 'Force selected drivers offline'