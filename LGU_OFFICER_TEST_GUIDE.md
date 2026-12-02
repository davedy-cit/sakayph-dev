# LGU Officer Manual Test Guide

## Demo LGU Officer Account

| Field | Value |
|-------|-------|
| **Phone** | `09181234567` |
| **OTP** | `123456` |
| **Role** | LGU Officer |

## Prerequisites

1. Backend server running on `http://localhost:8000`
2. Frontend server running on `http://localhost:5173`
3. Database has LGU units populated (16 cities in Metro Manila and major PH cities)
4. At least one driver has submitted an accreditation application

---

## Test Flow: LGU Officer Accreditation Review

### Step 1: Login as LGU Officer

1. Open browser to `http://localhost:5173/login`
2. Enter phone: `09181234567`
3. Click **"Send OTP"**
4. Enter OTP from API response (check console/network tab for OTP)
5. Click **"Verify & Login"**
6. Should redirect directly to `/lgu/dashboard` (LGU Officer Dashboard)

### Step 2: Verify LGU Officer Dashboard Loads

**Expected UI Elements:**
- ✅ Header: "LGU Officer Dashboard" with LGU unit badge (e.g., "MM-MNL-001 - City of Manila")
- ✅ Stats cards: Total Applications, Pending Review, Approved, Rejected
- ✅ Filters: Search, Status dropdown, Sort dropdown
- ✅ Applications table with columns: Driver, LGU Unit, Badge, Applied Date, Actions

**Console Check:**
- No 403/404 errors for LGU API calls
- Applications list loads successfully

### Step 3: Test Application Filtering

1. **Search**: Type driver name or badge number in search box
2. **Status Filter**: Select "Pending", "Document Review", "Verified", "Rejected"
3. **Sort**: Test "Newest First", "Oldest First", "Name A-Z"
4. **Pagination**: Navigate between pages if >10 applications

### Step 4: Review Application Documents

1. Click **"View Docs"** on any application
2. Modal opens with:
   - Driver info (name, phone, badge number)
   - LGU unit and status
   - Current status badge
   - Officer notes (if any)
   - Rejection reason (if rejected)
   - **Submitted Documents** grid with:
     - Document type, file name, size, MIME type
     - Status badge (Pending/Approved/Rejected)
     - **"View Document"** button to open in new tab

### Step 5: Approve Application

1. Click **"Approve"** on a pending application
2. Modal opens with "Approve Application" title
3. (Optional) Add approval notes in textarea
4. Click **"Approve"** button
5. **Expected**: Toast "Application approved", application status changes to "Verified", badge number generated

### Step 6: Reject Application

1. Click **"Reject"** on a pending application
2. Modal opens with "Reject Application" title
3. **Required**: Enter rejection reason in textarea
4. Click **"Reject"** button
5. **Expected**: Toast "Application rejected", application status changes to "Rejected"

### Step 7: Request More Documents

1. Click **"Request More Docs"** (if available) on a pending application
2. Enter notes explaining what documents are needed
3. Click **Submit**
4. **Expected**: Status changes to "Document Review", driver notified

### Step 8: Document-Level Review

1. Navigate to **"Documents"** tab or click "View Docs" → review individual documents
2. Click **"Approve"** on a document → status changes to "Approved"
3. Click **"Reject"** on a document → enter reason → status changes to "Rejected"

### Step 9: Verify Driver View Switch

1. Click **"Driver View"** button in header
2. Should navigate to `/driver/dashboard`
3. Verify driver sees their own accreditation status

---

## Test Flow: Driver Submits Application (End-to-End)

### Step 1: Register as Driver

1. Go to `http://localhost:5173/register`
2. Select **"Driver"** account type
3. Fill form:
   - Full Name: `Test Driver LGU`
   - Email: `driver_lgu_test@example.com`
   - Phone: `09179999999` (use unique number)
   - Password: `TestPass123!`
4. Click **"Send OTP & Continue"**
5. Enter OTP: `123456` (test OTP)
6. Click **"Verify & Register"**
7. Redirected to login

### Step 2: Login as Driver

1. Enter phone: `09179999999`
2. Click **"Send OTP"**
3. Enter OTP from API response (check console)
4. Click **"Verify & Login"**
5. Redirected to `/driver/registration`

### Step 3: Complete Driver Registration (6 Steps)

**Step 1: Personal Info**
- Full Name, Phone, Email, DOB, Gender → Continue

**Step 2: License**
- License Number: `N01-XX-123456`
- Upload: License Front, License Back, Selfie → Continue

**Step 3: Vehicle**
- Plate: `ABC-1234`, Type: Tricycle, Brand: Honda, Model: TMX, Color: Red, Year: 2024, Seats: 4
- (Optional) OR/CR/Insurance images → Continue

**Step 4: Documents**
- (Optional) Additional documents → Continue

**Step 5: LGU Selection** ← **KEY TEST**
- ✅ Dropdown loads LGU units from `/api/v1/driver/lgu/units/`
- ✅ Clickable cards show LGU name, code, province, region
- ✅ Select one LGU (e.g., "City of Manila (MNL)")
- Continue

**Step 6: Review & Submit**
- Review all info
- Check Terms & Conditions
- Click **"Submit Application"**
- Toast: "Application Submitted!"
- Redirected to `/driver/accreditation/status`

### Step 4: Verify Application Appears in LGU Officer Dashboard

1. Login as LGU Officer (Step 1 above)
2. Application should appear in list with status "Pending"
3. Click "View Docs" → verify all uploaded documents visible

---

## Expected API Endpoints

| Action | Endpoint | Auth Required |
|--------|----------|---------------|
| List LGUs (Driver) | `GET /api/v1/driver/lgu/units/` | Driver or Public |
| List Pending Accreditations | `GET /api/v1/driver/lgu/accreditations/pending/` | LGU Officer |
| Get Accreditation Details | `GET /api/v1/driver/lgu/accreditations/{id}/` | LGU Officer |
| Approve Accreditation | `POST /api/v1/driver/lgu/accreditations/{id}/approve/` | LGU Officer |
| Reject Accreditation | `POST /api/v1/driver/lgu/accreditations/{id}/reject/` | LGU Officer |
| Request More Docs | `POST /api/v1/driver/lgu/accreditations/{id}/request-more-docs/` | LGU Officer |
| List Pending Documents | `GET /api/v1/driver/lgu/documents/` | LGU Officer |
| Approve Document | `POST /api/v1/driver/lgu/documents/{id}/approve/` | LGU Officer |
| Reject Document | `POST /api/v1/driver/lgu/documents/{id}/reject/` | LGU Officer |
| Public Badge Verify | `GET /api/v1/public/verify-badge/?badge_number=X` | Public |

---

## Troubleshooting

### LGU Units Not Loading (404/403)
- **Cause**: Frontend calling wrong endpoint
- **Fix**: Ensure api.ts uses `/driver/lgu/units/` not `/lgu/units/`

### LGU Officer Can't See Applications
- **Cause**: LGUOfficerProfile not linked to user
- **Fix**: Create LGUOfficerProfile linking user to LGUUnit:
  ```bash
  # Via Django shell
  from accounts.models import User
  from drivers.models import LGUUnit, LGUOfficerProfile
  user = User.objects.get(phone='+639181234567')
  lgu = LGUUnit.objects.first()
  LGUOfficerProfile.objects.create(user=user, lgu_unit=lgu, is_active=True)
  ```

### Application Submit Fails
- Check console for API errors
- Ensure all required documents uploaded
- Verify LGU code is valid (exists in LGUUnit table)

### Badge Not Generated on Approve
- Check AccreditationService.generate_badge_number()
- Verify LGU unit has code field populated
- Check for unique constraint violations

---

## Test Checklist

- [ ] LGU Officer login works
- [ ] Dashboard loads with stats
- [ ] Applications list loads
- [ ] Filters work (search, status, sort)
- [ ] Pagination works
- [ ] View Documents modal opens
- [ ] Document images open in new tab
- [ ] Approve application works
- [ ] Reject application works (requires reason)
- [ ] Request more docs works
- [ ] Document approve/reject works
- [ ] Driver registration completes all 6 steps
- [ ] LGU Selection dropdown populates from API
- [ ] Driver application appears in LGU dashboard
- [ ] Badge number generated on approve
- [ ] Public badge verification works
- [ ] Driver View switch works

---

## Demo Accounts Summary

| Role | Phone | OTP |
|------|-------|-----|
| Driver | 09171234567 | Dynamic (check console) |
| **LGU Officer** | **09181234567** | **Dynamic (check console)** |
| Passenger | 09191234567 | Dynamic (check console) |
| Admin | (create via Django admin) | Dynamic (check console) |

> **Note**: OTPs are dynamically generated by the backend. In development (DEBUG=True), the OTP is returned in the API response body. Check the browser console/network tab to see the OTP after clicking "Send OTP".