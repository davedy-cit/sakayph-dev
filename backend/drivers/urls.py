"""
URL configuration for drivers app.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()

# Driver endpoints
router.register(r'vehicles', views.VehicleViewSet, basename='vehicle')
router.register(r'accreditation', views.DriverAccreditationViewSet, basename='accreditation')
router.register(r'documents', views.DriverDocumentViewSet, basename='document')
router.register(r'inspections', views.VehicleInspectionViewSet, basename='inspection')
router.register(r'franchises', views.FranchiseViewSet, basename='franchise')
router.register(r'trainings', views.DriverTrainingViewSet, basename='training')
router.register(r'profile', views.DriverProfileViewSet, basename='driver-profile')

# LGU endpoints
router.register(r'lgu/units', views.LGUUnitViewSet, basename='lgu-unit')
router.register(r'lgu/accreditations', views.LGUAccreditationViewSet, basename='lgu-accreditation')
router.register(r'lgu/documents', views.LGUDocumentViewSet, basename='lgu-document')

urlpatterns = [
    path('', include(router.urls)),
    # Ride request endpoints
    path('rides/', include('rides.urls.driver')),
    # Public verification endpoint
    path('public/verify-badge/', views.BadgeVerificationView.as_view(), name='verify-badge'),
    # Test utilities (DEBUG only)
    path('test/create-lgu-officer-profile/', views.test_create_lgu_officer_profile, name='test-create-lgu-officer-profile'),
    path('test/promote-to-staff/', views.test_promote_to_staff, name='test-promote-to-staff'),
]