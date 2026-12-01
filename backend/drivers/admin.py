from django.contrib import admin
from .models import (
    LGUUnit,
    Vehicle,
    VehicleInspection,
    DriverAccreditation,
    DriverDocument,
    Franchise,
    DriverTraining,
)

@admin.register(LGUUnit)
class LGUUnitAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'lgu_type', 'province', 'region', 'is_active', 'created_at')
    list_filter = ('is_active', 'region', 'province', 'lgu_type')
    search_fields = ('code', 'name', 'province')
    readonly_fields = ('created_at', 'updated_at')

@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = ('plate_number', 'driver', 'vehicle_type', 'brand', 'model', 'year', 'is_primary', 'created_at')
    list_filter = ('vehicle_type', 'is_primary', 'brand', 'year')
    search_fields = ('plate_number', 'driver__user__full_name', 'brand', 'model')
    readonly_fields = ('created_at', 'updated_at')

@admin.register(VehicleInspection)
class VehicleInspectionAdmin(admin.ModelAdmin):
    list_display = ('vehicle', 'inspection_date', 'next_inspection_due', 'inspection_center', 'result', 'created_at')
    list_filter = ('result', 'inspection_center')
    search_fields = ('vehicle__plate_number', 'inspection_center')
    readonly_fields = ('created_at', 'updated_at')

@admin.register(DriverAccreditation)
class DriverAccreditationAdmin(admin.ModelAdmin):
    list_display = ('driver', 'lgu_unit', 'accreditation_status', 'badge_number', 'verified_at', 'expires_at', 'created_at')
    list_filter = ('accreditation_status', 'lgu_unit')
    search_fields = ('driver__user__full_name', 'badge_number', 'lgu_unit__name')
    readonly_fields = ('created_at', 'updated_at', 'badge_number', 'qr_code_image')

@admin.register(DriverDocument)
class DriverDocumentAdmin(admin.ModelAdmin):
    list_display = ('driver', 'document_type', 'file_name', 'status', 'expiry_date', 'created_at')
    list_filter = ('document_type', 'status')
    search_fields = ('driver__user__full_name', 'file_name')
    readonly_fields = ('created_at', 'updated_at', 'file_size', 'mime_type')

@admin.register(Franchise)
class FranchiseAdmin(admin.ModelAdmin):
    list_display = ('vehicle', 'franchise_number', 'status', 'expires_at', 'created_at')
    list_filter = ('status',)
    search_fields = ('vehicle__plate_number', 'franchise_number')
    readonly_fields = ('created_at', 'updated_at')

@admin.register(DriverTraining)
class DriverTrainingAdmin(admin.ModelAdmin):
    list_display = ('driver', 'training_type', 'provider', 'issued_at', 'expires_at', 'created_at')
    list_filter = ('training_type',)
    search_fields = ('driver__user__full_name', 'provider')
    readonly_fields = ('created_at', 'updated_at')