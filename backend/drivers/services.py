"""
Services for drivers app - Business logic for onboarding and accreditation.
"""
import qrcode
import io
import base64
from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from django.conf import settings
from django.core.files.base import ContentFile

from core.services import BaseService, IAccreditationService
from .models import (
    Vehicle, LGUUnit, DriverAccreditation, DriverDocument,
    VehicleInspection, Franchise, DriverTraining
)
from accounts.models import User


class AccreditationService(BaseService, IAccreditationService):
    """
    Service for handling LGU accreditation workflow (Sertipikadong Manong).

    Single Responsibility: Only handles accreditation business logic.
    """

    ACCREDITATION_VALIDITY_YEARS = 3

    def submit_application(self, driver_id: str, lgu_code: str, documents: list = None) -> dict:
        """
        Submit accreditation application with documents.

        Args:
            driver_id: UUID of the driver
            lgu_code: LGU unit code (e.g., 'MM-QC-001')
            documents: List of document dicts with type and base64 file data

        Returns:
            Dict with application details or error
        """
        try:
            # 1. Validate driver exists and is active
            try:
                driver = User.objects.get(id=driver_id, user_role=User.UserRole.DRIVER)
            except User.DoesNotExist:
                return self.handle_error(ValueError('Driver not found'), 'submit_application')

            if driver.account_status != User.AccountStatus.ACTIVE:
                return self.handle_error(ValueError('Driver account must be active'), 'submit_application')

            # 2. Validate LGU unit exists
            try:
                lgu_unit = LGUUnit.objects.get(code=lgu_code, is_active=True)
            except LGUUnit.DoesNotExist:
                return self.handle_error(ValueError('Invalid or inactive LGU code'), 'submit_application')

            # 3. Check if driver already has pending/verified accreditation
            existing = DriverAccreditation.objects.filter(driver=driver).first()
            if existing:
                if existing.accreditation_status in [DriverAccreditation.AccreditationStatus.PENDING,
                                                      DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW]:
                    return self.handle_error(ValueError('Application already pending review'), 'submit_application')
                elif existing.accreditation_status == DriverAccreditation.AccreditationStatus.VERIFIED:
                    return self.handle_error(ValueError('Driver already has verified accreditation'), 'submit_application')

            # 4. Create accreditation record in transaction
            with transaction.atomic():
                accreditation = DriverAccreditation.objects.create(
                    driver=driver,
                    lgu_unit=lgu_unit,
                    accreditation_status=DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW,
                    lgu_officer_notes='Application submitted via driver portal'
                )

                # 5. Create document records if provided
                if documents:
                    for doc_data in documents:
                        self._create_document_from_base64(driver, doc_data, accreditation)

                # 6. Notify LGU officer (async - would use Celery in production)
                self._notify_lgu_officer(accreditation)

            self.log_action('submit_accreditation_application', driver_id, {
                'lgu_code': lgu_code,
                'accreditation_id': str(accreditation.id)
            })

            return {
                'success': True,
                'message': 'Accreditation application submitted successfully',
                'accreditation_id': str(accreditation.id),
                'status': accreditation.accreditation_status
            }

        except Exception as e:
            return self.handle_error(e, 'submit_application')

    def _create_document_from_base64(self, driver: User, doc_data: dict, accreditation: DriverAccreditation):
        """Create document record from base64 encoded file."""
        import base64
        from django.core.files.base import ContentFile

        doc_type = doc_data.get('document_type')
        file_data = doc_data.get('file')
        file_name = doc_data.get('file_name', f'{doc_type}.pdf')

        if not file_data:
            return

        # Decode base64
        try:
            if ',' in file_data:
                file_data = file_data.split(',')[1]
            decoded = base64.b64decode(file_data)
        except Exception:
            return

        # Create document
        document = DriverDocument.objects.create(
            driver=driver,
            document_type=doc_type,
            file=ContentFile(decoded, name=file_name),
            file_name=file_name,
            file_size=len(decoded),
            mime_type=doc_data.get('mime_type', 'application/pdf'),
            status=DriverDocument.DocumentStatus.PENDING
        )

        return document

    def review_application(self, accreditation_id: str, officer_id: str,
                          action: str, notes: str = '') -> dict:
        """
        LGU officer reviews application.

        Args:
            accreditation_id: UUID of accreditation
            officer_id: UUID of LGU officer
            action: 'approve', 'reject', or 'request_docs'
            notes: Officer notes

        Returns:
            Dict with result
        """
        try:
            accreditation = DriverAccreditation.objects.select_related('driver', 'lgu_unit').get(
                id=accreditation_id
            )
            officer = User.objects.get(id=officer_id)

            if action not in ['approve', 'reject', 'request_docs']:
                return self.handle_error(ValueError('Invalid action'), 'review_application')

            with transaction.atomic():
                if action == 'approve':
                    return self._approve_application(accreditation, officer, notes)
                elif action == 'reject':
                    return self._reject_application(accreditation, officer, notes)
                elif action == 'request_docs':
                    return self._request_more_documents(accreditation, officer, notes)

        except DriverAccreditation.DoesNotExist:
            return self.handle_error(ValueError('Accreditation not found'), 'review_application')
        except User.DoesNotExist:
            return self.handle_error(ValueError('Officer not found'), 'review_application')
        except Exception as e:
            return self.handle_error(e, 'review_application')

    def _approve_application(self, accreditation: DriverAccreditation, officer: User, notes: str) -> dict:
        """Approve accreditation application.

        If the driver's primary vehicle is a public utility vehicle mode,
        an active franchise is required before approval.
        """
        # Franchise requirement check for public vehicle modes
        public_modes = {'tricycle', 'jeepney', 'uv_express', 'habal_habal', 'etrike'}
        primary_vehicle = Vehicle.objects.filter(
            driver=accreditation.driver, is_primary=True
        ).first()

        if primary_vehicle and primary_vehicle.vehicle_type in public_modes:
            has_active_franchise = Franchise.objects.filter(
                vehicle=primary_vehicle,
                status=Franchise.FranchiseStatus.ACTIVE,
                expires_at__gte=timezone.now().date(),
            ).exists()
            if not has_active_franchise:
                return self.handle_error(
                    ValueError(
                        f'Cannot accredit driver for public vehicle type "{primary_vehicle.vehicle_type}" '
                        f'without an active franchise. Please register a franchise for vehicle '
                        f'{primary_vehicle.plate_number} first.'
                    ),
                    '_approve_application'
                )

        # Generate badge number
        badge_number = accreditation.generate_badge_number()

        # Set expiry (3 years from now)
        issued_at = timezone.now()
        expires_at = issued_at + timedelta(days=365 * self.ACCREDITATION_VALIDITY_YEARS)

        # Generate QR code
        qr_code_image = self._generate_qr_code(accreditation, badge_number)

        # Generate certificate (placeholder - would use PDF generation in production)
        certificate_image = self._generate_certificate(accreditation, badge_number, issued_at, expires_at)

        accreditation.badge_number = badge_number
        accreditation.accreditation_status = DriverAccreditation.AccreditationStatus.VERIFIED
        accreditation.issued_at = issued_at
        accreditation.expires_at = expires_at
        accreditation.verified_by = officer
        accreditation.verified_at = issued_at
        accreditation.lgu_officer_notes = notes
        accreditation.qr_code_image = qr_code_image
        accreditation.certificate_image = certificate_image
        accreditation.save()

        # Update driver's accreditation status (if driver profile exists)
        if hasattr(accreditation.driver, 'driver_profile') and accreditation.driver.driver_profile:
            driver_profile = accreditation.driver.driver_profile
            driver_profile.accreditation_status = driver_profile.AccreditationStatus.VERIFIED
            driver_profile.save(update_fields=['accreditation_status'])

        # Update related documents to approved
        DriverDocument.objects.filter(
            driver=accreditation.driver,
            status=DriverDocument.DocumentStatus.PENDING
        ).update(
            status=DriverDocument.DocumentStatus.APPROVED,
            reviewed_by=officer,
            reviewed_at=timezone.now()
        )

        self.log_action('approve_accreditation', str(officer.id), {
            'accreditation_id': str(accreditation.id),
            'driver_id': str(accreditation.driver.id),
            'badge_number': badge_number
        })

        return {
            'success': True,
            'message': 'Accreditation approved',
            'badge_number': badge_number,
            'expires_at': expires_at.isoformat()
        }

    def _reject_application(self, accreditation: DriverAccreditation, officer: User, notes: str) -> dict:
        """Reject accreditation application."""
        accreditation.accreditation_status = DriverAccreditation.AccreditationStatus.REJECTED
        accreditation.rejection_reason = notes
        accreditation.verified_by = officer
        accreditation.verified_at = timezone.now()
        accreditation.lgu_officer_notes = notes
        accreditation.save()

        # Update driver's accreditation status (if driver profile exists)
        if hasattr(accreditation.driver, 'driver_profile') and accreditation.driver.driver_profile:
            driver_profile = accreditation.driver.driver_profile
            driver_profile.accreditation_status = driver_profile.AccreditationStatus.REJECTED
            driver_profile.save(update_fields=['accreditation_status'])

        self.log_action('reject_accreditation', str(officer.id), {
            'accreditation_id': str(accreditation.id),
            'driver_id': str(accreditation.driver.id),
            'reason': notes
        })

        return {
            'success': True,
            'message': 'Accreditation rejected',
            'rejection_reason': notes
        }

    def _request_more_documents(self, accreditation: DriverAccreditation, officer: User, notes: str) -> dict:
        """Request more documents from driver."""
        accreditation.accreditation_status = DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW
        accreditation.lgu_officer_notes = notes
        accreditation.save()

        self.log_action('request_more_docs', str(officer.id), {
            'accreditation_id': str(accreditation.id),
            'driver_id': str(accreditation.driver.id),
            'notes': notes
        })

        return {
            'success': True,
            'message': 'More documents requested',
            'notes': notes
        }

    def _generate_qr_code(self, accreditation: DriverAccreditation, badge_number: str) -> ContentFile:
        """Generate QR code for badge verification."""
        verification_url = f"{getattr(settings, 'FRONTEND_URL', 'https://sakay.ph')}/verify-badge/{badge_number}"

        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_L,
            box_size=10,
            border=4,
        )
        qr.add_data(verification_url)
        qr.make(fit=True)

        img = qr.make_image(fill_color="black", back_color="white")

        buffer = io.BytesIO()
        img.save(buffer, format='PNG')
        buffer.seek(0)

        return ContentFile(buffer.read(), name=f'qr_{badge_number}.png')

    def _generate_certificate(self, accreditation: DriverAccreditation, badge_number: str,
                             issued_at, expires_at) -> ContentFile:
        """Generate certificate image (placeholder - would use PDF in production)."""
        # In production, use reportlab or weasyprint to generate PDF certificate
        # For now, create a simple image placeholder
        from PIL import Image, ImageDraw, ImageFont

        img = Image.new('RGB', (800, 600), color='white')
        draw = ImageDraw.Draw(img)

        # Add certificate content
        draw.text((400, 100), 'Sertipikadong Manong', fill='black', anchor='mm')
        draw.text((400, 200), f'Badge: {badge_number}', fill='black', anchor='mm')
        draw.text((400, 300), f'Driver: {accreditation.driver.full_name}', fill='black', anchor='mm')
        draw.text((400, 400), f'Issued: {issued_at.strftime("%B %d, %Y")}', fill='black', anchor='mm')
        draw.text((400, 500), f'Expires: {expires_at.strftime("%B %d, %Y")}', fill='black', anchor='mm')

        buffer = io.BytesIO()
        img.save(buffer, format='PNG')
        buffer.seek(0)

        return ContentFile(buffer.read(), name=f'cert_{badge_number}.png')

    def _notify_lgu_officer(self, accreditation: DriverAccreditation):
        """Notify LGU officer of new application (async)."""
        # In production, send email/notification via Celery
        self.log_action('notify_lgu_officer', 'system', {
            'accreditation_id': str(accreditation.id),
            'lgu_unit': accreditation.lgu_unit.code
        })

    def generate_badge(self, accreditation: DriverAccreditation) -> dict:
        """Generate digital badge data for display."""
        if not accreditation.is_verified:
            return {'success': False, 'error': 'Accreditation not verified'}

        badge_data = {
            'badge_number': accreditation.badge_number,
            'driver_name': accreditation.driver.full_name,
            'driver_photo': accreditation.driver.profile_image.url if accreditation.driver.profile_image else None,
            'vehicle_type': None,
            'plate_number': None,
            'lgu_unit': accreditation.lgu_unit.name,
            'issued_at': accreditation.issued_at.isoformat() if accreditation.issued_at else None,
            'expires_at': accreditation.expires_at.isoformat() if accreditation.expires_at else None,
            'qr_code_url': None,
            'certificate_url': None,
            'verification_url': f"{getattr(settings, 'FRONTEND_URL', 'https://sakay.ph')}/verify-badge/{accreditation.badge_number}"
        }

        # Add primary vehicle info
        primary_vehicle = Vehicle.objects.filter(driver=accreditation.driver, is_primary=True).first()
        if primary_vehicle:
            badge_data['vehicle_type'] = primary_vehicle.get_vehicle_type_display()
            badge_data['plate_number'] = primary_vehicle.plate_number

        # Add image URLs
        if accreditation.qr_code_image:
            badge_data['qr_code_url'] = accreditation.qr_code_image.url
        if accreditation.certificate_image:
            badge_data['certificate_url'] = accreditation.certificate_image.url

        return {'success': True, 'badge': badge_data}

    def verify_accreditation(self, driver_id: str = None, lgu_code: str = None, badge_number: str = None) -> dict:
        """
        Public verification endpoint for badge.

        Returns verification data without sensitive info.
        Can verify using either:
        - driver_id + lgu_code + badge_number
        - badge_number + lgu_code (driver_id optional)
        """
        try:
            query = DriverAccreditation.objects.select_related(
                'driver', 'lgu_unit', 'driver__driver_profile'
            )

            if driver_id:
                query = query.filter(driver_id=driver_id)

            if lgu_code:
                query = query.filter(lgu_unit__code=lgu_code)

            if badge_number:
                query = query.filter(badge_number=badge_number)

            accreditation = query.get()

            if not accreditation.is_verified:
                return {
                    'success': False,
                    'verified': False,
                    'status': accreditation.accreditation_status,
                    'message': 'Accreditation not verified'
                }

            if accreditation.is_expired:
                return {
                    'success': False,
                    'verified': False,
                    'status': 'expired',
                    'message': 'Accreditation has expired'
                }

            # Get primary vehicle
            primary_vehicle = Vehicle.objects.filter(
                driver=accreditation.driver, is_primary=True
            ).first()

            return {
                'success': True,
                'verified': True,
                'badge_number': badge_number,
                'driver_name': accreditation.driver.full_name,
                'vehicle_type': primary_vehicle.get_vehicle_type_display() if primary_vehicle else None,
                'plate_number': primary_vehicle.plate_number if primary_vehicle else None,
                'lgu_unit': accreditation.lgu_unit.name,
                'issued_at': accreditation.issued_at.isoformat() if accreditation.issued_at else None,
                'expires_at': accreditation.expires_at.isoformat() if accreditation.expires_at else None,
                'verification_url': f"{getattr(settings, 'FRONTEND_URL', 'https://sakay.ph')}/verify-badge/{badge_number}",
                'message': 'Accreditation verified successfully'
            }

        except DriverAccreditation.DoesNotExist:
            return {
                'success': False,
                'verified': False,
                'message': 'Accreditation not found'
            }
        except Exception as e:
            return self.handle_error(e, 'verify_accreditation')

    def renew_accreditation(self, driver_id: str) -> dict:
        """Process accreditation renewal (90 days before expiry)."""
        try:
            accreditation = DriverAccreditation.objects.get(driver_id=driver_id)

            if not accreditation.is_verified:
                return self.handle_error(ValueError('Only verified accreditations can be renewed'), 'renew_accreditation')

            days_left = accreditation.days_until_expiry
            if days_left > 90:
                return self.handle_error(ValueError('Renewal only available 90 days before expiry'), 'renew_accreditation')

            # Create new application with previous data
            with transaction.atomic():
                new_accreditation = DriverAccreditation.objects.create(
                    driver=accreditation.driver,
                    lgu_unit=accreditation.lgu_unit,
                    accreditation_status=DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW,
                    lgu_officer_notes=f'Renewal of {accreditation.badge_number}'
                )

                # Copy approved documents
                approved_docs = DriverDocument.objects.filter(
                    driver=accreditation.driver,
                    status=DriverDocument.DocumentStatus.APPROVED
                )
                for doc in approved_docs:
                    DriverDocument.objects.create(
                        driver=doc.driver,
                        document_type=doc.document_type,
                        file=doc.file,
                        file_name=doc.file_name,
                        file_size=doc.file_size,
                        mime_type=doc.mime_type,
                        status=DriverDocument.DocumentStatus.PENDING,
                        expiry_date=doc.expiry_date
                    )

            self.log_action('renew_accreditation', driver_id, {
                'old_badge': accreditation.badge_number,
                'new_accreditation_id': str(new_accreditation.id)
            })

            return {
                'success': True,
                'message': 'Renewal application created',
                'accreditation_id': str(new_accreditation.id)
            }

        except DriverAccreditation.DoesNotExist:
            return self.handle_error(ValueError('No accreditation found'), 'renew_accreditation')
        except Exception as e:
            return self.handle_error(e, 'renew_accreditation')

    def get_accreditation_status(self, driver_id: str) -> str:
        """Get current accreditation status for driver profile."""
        try:
            accreditation = DriverAccreditation.objects.get(driver_id=driver_id)
            return accreditation.accreditation_status
        except DriverAccreditation.DoesNotExist:
            return DriverAccreditation.AccreditationStatus.PENDING


class VehicleService(BaseService):
    """Service for vehicle management."""

    def register_vehicle(self, driver_id: str, vehicle_data: dict) -> dict:
        """Register a new vehicle for driver.

        Public utility vehicle modes (tricycle, jeepney, uv_express, habal_habal, etrike)
        require a franchise. Private modes (car) do not.
        """
        try:
            driver = User.objects.get(id=driver_id, user_role=User.UserRole.DRIVER)

            # Check plate number uniqueness
            plate_number = vehicle_data.get('plate_number', '').upper().replace(' ', '')
            if Vehicle.objects.filter(plate_number=plate_number).exists():
                return self.handle_error(ValueError('Plate number already registered'), 'register_vehicle')

            vehicle_type = vehicle_data.get('vehicle_type', '')
            public_modes = {'tricycle', 'jeepney', 'uv_express', 'habal_habal', 'etrike'}

            # For public modes, franchise is mandatory
            if vehicle_type in public_modes:
                required_franchise_fields = ['franchise_number', 'lgu_unit', 'issued_at', 'expires_at', 'route_covered']
                missing = [f for f in required_franchise_fields if not vehicle_data.get(f)]
                if missing:
                    return self.handle_error(
                        ValueError(f'Franchise required for public vehicle type "{vehicle_type}". Missing: {", ".join(missing)}'),
                        'register_vehicle'
                    )
                try:
                    lgu_unit = LGUUnit.objects.get(id=vehicle_data['lgu_unit'], is_active=True)
                except LGUUnit.DoesNotExist:
                    return self.handle_error(ValueError('Invalid or inactive LGU unit for franchise'), 'register_vehicle')

            # Create vehicle
            is_first = not Vehicle.objects.filter(driver=driver).exists()
            vehicle = Vehicle.objects.create(
                driver=driver,
                plate_number=plate_number,
                vehicle_type=vehicle_data['vehicle_type'],
                brand=vehicle_data['brand'],
                model=vehicle_data['model'],
                color=vehicle_data['color'],
                year=vehicle_data['year'],
                seat_capacity=vehicle_data['seat_capacity'],
                or_number=vehicle_data.get('or_number', ''),
                cr_number=vehicle_data.get('cr_number', ''),
                or_expiry=vehicle_data.get('or_expiry'),
                cr_expiry=vehicle_data.get('cr_expiry'),
                insurance_expiry=vehicle_data.get('insurance_expiry'),
                is_primary=is_first,
            )

            # Handle document uploads
            for field in ['or_image', 'cr_image', 'insurance_image']:
                if field in vehicle_data and vehicle_data[field]:
                    setattr(vehicle, field, vehicle_data[field])
            vehicle.save()

            # Create franchise record for public modes
            if vehicle_type in public_modes:
                Franchise.objects.create(
                    vehicle=vehicle,
                    lgu_unit=lgu_unit,
                    franchise_number=vehicle_data['franchise_number'],
                    issued_at=vehicle_data['issued_at'],
                    expires_at=vehicle_data['expires_at'],
                    route_covered=vehicle_data.get('route_covered', ''),
                    status=Franchise.FranchiseStatus.ACTIVE,
                )
                if 'franchise_image' in vehicle_data and vehicle_data['franchise_image']:
                    franchise = vehicle.franchises.first()
                    if franchise:
                        franchise.franchise_image = vehicle_data['franchise_image']
                        franchise.save()

            self.log_action('register_vehicle', driver_id, {
                'vehicle_id': str(vehicle.id),
                'plate_number': plate_number,
                'vehicle_type': vehicle_type,
                'category': 'public' if vehicle_type in public_modes else 'private',
            })

            return {
                'success': True,
                'message': 'Vehicle registered successfully',
                'vehicle_id': str(vehicle.id),
                'franchise_required': vehicle_type in public_modes,
            }

        except User.DoesNotExist:
            return self.handle_error(ValueError('Driver not found'), 'register_vehicle')
        except Exception as e:
            return self.handle_error(e, 'register_vehicle')

    def set_primary_vehicle(self, driver_id: str, vehicle_id: str) -> dict:
        """Set a vehicle as primary."""
        try:
            vehicle = Vehicle.objects.get(id=vehicle_id, driver_id=driver_id)
            Vehicle.objects.filter(driver_id=driver_id).update(is_primary=False)
            vehicle.is_primary = True
            vehicle.save(update_fields=['is_primary'])
            return {'success': True, 'message': 'Primary vehicle updated'}
        except Vehicle.DoesNotExist:
            return self.handle_error(ValueError('Vehicle not found'), 'set_primary_vehicle')


class DocumentService(BaseService):
    """Service for document management."""

    def upload_document(self, driver_id: str, document_type: str, file, expiry_date=None) -> dict:
        """Upload a document for driver."""
        try:
            driver = User.objects.get(id=driver_id, user_role=User.UserRole.DRIVER)

            document = DriverDocument.objects.create(
                driver=driver,
                document_type=document_type,
                file=file,
                file_name=file.name,
                file_size=file.size,
                mime_type=getattr(file, 'content_type', 'application/octet-stream'),
                expiry_date=expiry_date,
                status=DriverDocument.DocumentStatus.PENDING
            )

            self.log_action('upload_document', driver_id, {
                'document_id': str(document.id),
                'document_type': document_type
            })

            return {
                'success': True,
                'message': 'Document uploaded successfully',
                'document_id': str(document.id)
            }

        except User.DoesNotExist:
            return self.handle_error(ValueError('Driver not found'), 'upload_document')
        except Exception as e:
            return self.handle_error(e, 'upload_document')

    def verify_document(self, document_id: str, officer_id: str, approve: bool, notes: str = '') -> dict:
        """Verify a document (approve/reject)."""
        try:
            document = DriverDocument.objects.get(id=document_id)
            officer = User.objects.get(id=officer_id)

            document.status = (
                DriverDocument.DocumentStatus.APPROVED if approve
                else DriverDocument.DocumentStatus.REJECTED
            )
            document.reviewed_by = officer
            document.reviewed_at = timezone.now()
            document.notes = notes
            document.save()

            self.log_action('verify_document', str(officer.id), {
                'document_id': document_id,
                'approved': approve
            })

            return {
                'success': True,
                'message': f'Document {"approved" if approve else "rejected"}',
                'status': document.status
            }

        except (DriverDocument.DoesNotExist, User.DoesNotExist):
            return self.handle_error(ValueError('Document or officer not found'), 'verify_document')
        except Exception as e:
            return self.handle_error(e, 'verify_document')

    def resubmit_document(self, document_id: str, file, notes: str = '') -> dict:
        """Resubmit a rejected document with a new file (driver side)."""
        try:
            document = DriverDocument.objects.get(id=document_id)

            if document.status != DriverDocument.DocumentStatus.REJECTED:
                return self.handle_error(
                    ValueError('Only rejected documents can be resubmitted'),
                    'resubmit_document'
                )

            # Update document with new file and reset to pending
            document.file = file
            document.file_name = file.name
            document.file_size = file.size
            document.mime_type = getattr(file, 'content_type', 'application/octet-stream')
            document.status = DriverDocument.DocumentStatus.PENDING
            document.reviewed_by = None
            document.reviewed_at = None
            document.notes = notes
            document.resubmission_count = (document.resubmission_count or 0) + 1
            document.save()

            self.log_action('resubmit_document', str(document.driver.id), {
                'document_id': document_id,
                'document_type': document.document_type
            })

            return {
                'success': True,
                'message': 'Document resubmitted successfully',
                'document_id': str(document.id),
                'status': document.status,
                'resubmission_count': document.resubmission_count
            }

        except DriverDocument.DoesNotExist:
            return self.handle_error(ValueError('Document not found'), 'resubmit_document')
        except Exception as e:
            return self.handle_error(e, 'resubmit_document')


class InspectionService(BaseService):
    """Service for vehicle inspection management."""

    def create_inspection(self, vehicle_id: str, inspection_data: dict) -> dict:
        """Create a new vehicle inspection record."""
        try:
            vehicle = Vehicle.objects.get(id=vehicle_id)

            inspection = VehicleInspection.objects.create(
                vehicle=vehicle,
                inspection_date=inspection_data['inspection_date'],
                inspection_center=inspection_data['inspection_center'],
                inspector_name=inspection_data['inspector_name'],
                result=inspection_data.get('result', VehicleInspection.InspectionResult.PASSED),
                notes=inspection_data.get('notes', '')
            )

            if 'certificate_image' in inspection_data:
                inspection.certificate_image = inspection_data['certificate_image']
                inspection.save()

            self.log_action('create_inspection', str(vehicle.driver.id), {
                'vehicle_id': vehicle_id,
                'inspection_id': str(inspection.id)
            })

            return {
                'success': True,
                'message': 'Inspection recorded',
                'inspection_id': str(inspection.id)
            }

        except Vehicle.DoesNotExist:
            return self.handle_error(ValueError('Vehicle not found'), 'create_inspection')
        except Exception as e:
            return self.handle_error(e, 'create_inspection')


class FranchiseService(BaseService):
    """Service for franchise management."""

    def create_franchise(self, vehicle_id: str, franchise_data: dict) -> dict:
        """Create a new franchise record."""
        try:
            vehicle = Vehicle.objects.get(id=vehicle_id)
            lgu_unit = LGUUnit.objects.get(id=franchise_data['lgu_unit'])

            franchise = Franchise.objects.create(
                vehicle=vehicle,
                lgu_unit=lgu_unit,
                franchise_number=franchise_data['franchise_number'],
                issued_at=franchise_data['issued_at'],
                expires_at=franchise_data['expires_at'],
                route_covered=franchise_data.get('route_covered', ''),
                status=Franchise.FranchiseStatus.ACTIVE
            )

            if 'franchise_image' in franchise_data:
                franchise.franchise_image = franchise_data['franchise_image']
                franchise.save()

            self.log_action('create_franchise', str(vehicle.driver.id), {
                'vehicle_id': vehicle_id,
                'franchise_id': str(franchise.id)
            })

            return {
                'success': True,
                'message': 'Franchise recorded',
                'franchise_id': str(franchise.id)
            }

        except (Vehicle.DoesNotExist, LGUUnit.DoesNotExist):
            return self.handle_error(ValueError('Vehicle or LGU not found'), 'create_franchise')
        except Exception as e:
            return self.handle_error(e, 'create_franchise')


class TrainingService(BaseService):
    """Service for driver training management."""

    def add_training(self, driver_id: str, training_data: dict) -> dict:
        """Add a training certificate for driver."""
        try:
            driver = User.objects.get(id=driver_id, user_role=User.UserRole.DRIVER)

            training = DriverTraining.objects.create(
                driver=driver,
                training_type=training_data['training_type'],
                provider=training_data['provider'],
                certificate_number=training_data['certificate_number'],
                issued_at=training_data['issued_at'],
                expires_at=training_data.get('expires_at'),
                is_verified=False
            )

            if 'certificate_image' in training_data:
                training.certificate_image = training_data['certificate_image']
                training.save()

            self.log_action('add_training', driver_id, {
                'training_id': str(training.id),
                'training_type': training_data['training_type']
            })

            return {
                'success': True,
                'message': 'Training added',
                'training_id': str(training.id)
            }

        except User.DoesNotExist:
            return self.handle_error(ValueError('Driver not found'), 'add_training')
        except Exception as e:
            return self.handle_error(e, 'add_training')

    def verify_training(self, training_id: str, officer_id: str, verify: bool) -> dict:
        """Verify a training certificate."""
        try:
            training = DriverTraining.objects.get(id=training_id)
            officer = User.objects.get(id=officer_id)

            training.is_verified = verify
            training.verified_by = officer
            training.verified_at = timezone.now()
            training.save(update_fields=['is_verified', 'verified_by', 'verified_at'])

            return {
                'success': True,
                'message': f'Training {"verified" if verify else "unverified"}'
            }

        except (DriverTraining.DoesNotExist, User.DoesNotExist):
            return self.handle_error(ValueError('Training or officer not found'), 'verify_training')
        except Exception as e:
            return self.handle_error(e, 'verify_training')