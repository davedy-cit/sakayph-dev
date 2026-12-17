from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
import os
SB = RGBColor(0x0F, 0x4C, 0x81)
ST = RGBColor(0x1B, 0x9E, 0x96)
SO = RGBColor(0xE8, 0x7D, 0x2F)
SG = RGBColor(0x2E, 0x8B, 0x57)
SL = RGBColor(0xF2, 0xF6, 0xFA)
SR = RGBColor(0x5A, 0x64, 0x72)
SWc = RGBColor(0xFF, 0xFF, 0xFF)
DK = RGBColor(0x22, 0x2A, 0x33)
LB = RGBColor(0x9F, 0xC3, 0xDD)
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
SWd = prs.slide_width
SHd = prs.slide_height
BLANK = prs.slide_layouts[6]
def add_slide(): return prs.slides.add_slide(BLANK)
def rect(slide, x, y, w, h, fill, line=None): sh = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h); sh.fill.solid(); sh.fill.fore_color.rgb = fill; sh.line.fill.background() if line is None else None; sh.shadow.inherit = False; return sh
def text(slide, x, y, w, h, s, size=18, color=DK, bold=False, align=PP_ALIGN.LEFT, line_spacing=1.0, space_after=4): tb = slide.shapes.add_textbox(x, y, w, h); tf = tb.text_frame; tf.word_wrap = True; p = tf.paragraphs[0]; p.alignment = align; p.line_spacing = line_spacing; p.space_after = Pt(space_after); r = p.add_run(); r.text = s; r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = color; return tb
def add_image(slide, path, x, y, w=None, h=None): return slide.shapes.add_picture(path, x, y, width=w, height=h)
def header(slide, kicker, title, num=None): rect(slide, 0, 0, SWd, Inches(1.15), SB); rect(slide, 0, Inches(1.15), SWd, Inches(0.06), SO); text(slide, Inches(0.55), Inches(0.18), Inches(11), Inches(0.35), kicker.upper(), size=12, color=SO, bold=True); text(slide, Inches(0.55), Inches(0.5), Inches(12), Inches(0.6), title, size=28, color=SWc, bold=True)
def footer(slide): rect(slide, 0, SHd - Inches(0.34), SWd, Inches(0.34), SL); text(slide, Inches(0.55), SHd - Inches(0.32), Inches(10), Inches(0.3), ' Sakay.ph - CCS670 Object-Oriented Software Development Capstone', size=10, color=SR); text(slide, Inches(11.5), SHd - Inches(0.32), Inches(1.3), Inches(0.3), 'Confidential - Student Project', size=9, color=SR, align=PP_ALIGN.RIGHT)
def notes(slide, t): slide.notes_slide.notes_text_frame.text = t
# SLIDE 1 - COVER
s = add_slide()
rect(s, 0, 0, SWd, SHd, SB)
rect(s, 0, 0, SWd, Inches(0.12), SO)
text(s, Inches(0.9), Inches(0.85), Inches(11), Inches(0.5), "INDIVIDUAL CAPSTONE PROJECT � VIDEO PRESENTATION", size=15, color=SO, bold=True)
text(s, Inches(0.9), Inches(1.5), Inches(11.5), Inches(0.8), "Sakay.ph", size=54, color=SWc, bold=True)
text(s, Inches(0.9), Inches(2.2), Inches(11.5), Inches(0.5), "Sakayph Ride-Hailing App", size=26, color=LB)
text(s, Inches(0.9), Inches(2.7), Inches(11.5), Inches(0.8), "A Philippines-focused ride-hailing platform for local transport modes", size=17, color=SWc)
text(s, Inches(0.9), Inches(3.2), Inches(11.5), Inches(0.4), "� tricycle, jeepney, UV Express, habal-habal, e-trike, and car.", size=17, color=SWc)
rect(s, Inches(0.9), Inches(4.1), Inches(6.2), Inches(2.3), RGBColor(0x16, 0x5B, 0x94))
text(s, Inches(1.15), Inches(4.32), Inches(5.8), Inches(0.4), "Presenter", size=15, color=SB, bold=True)
text(s, Inches(1.15), Inches(4.75), Inches(5.5), Inches(0.4), "Name: [Your Full Name]", size=13, color=DK)
text(s, Inches(1.15), Inches(5.2), Inches(5.5), Inches(0.4), "Course: CCS670 Object-Oriented Software Development", size=13, color=DK)
text(s, Inches(1.15), Inches(5.65), Inches(5.5), Inches(0.4), "Submission: GitHub Repository + Video Presentation", size=13, color=DK)
text(s, Inches(7.6), Inches(4.1), Inches(5.0), Inches(0.4), "Technologies", size=15, color=ST, bold=True)
text(s, Inches(7.6), Inches(4.55), Inches(5.0), Inches(0.4), "Django 5 � DRF � MySQL 8", size=12, color=SWc)
text(s, Inches(7.6), Inches(4.95), Inches(5.0), Inches(0.4), "React 18 � TypeScript � Vite", size=12, color=SWc)
text(s, Inches(7.6), Inches(5.35), Inches(5.0), Inches(0.4), "JWT Auth � WebSockets � Tailwind", size=12, color=SWc)
text(s, Inches(7.6), Inches(5.75), Inches(5.0), Inches(0.4), "OpenStreetMap � Docker � pytest", size=12, color=SWc)
notes(s, "Welcome and thank you for watching. I am [Your Full Name], presenting my capstone project Sakay.ph for CCS670. Today I will cover the problem we solve, the system design, a live demonstration, the technical implementation, and what I learned.")
# SLIDE 2 - AGENDA
s = add_slide()
header(s, "Agenda", "Presentation Outline", 2)
items = [("1", "Introduction", "Name, course, project title, problem statement"), ("2", "Project Overview", "Users, motivation, objectives, scope"), ("3", "Software Design", "Architecture, UML diagrams, OOSD principles"), ("4", "System Demonstration", "Live walkthrough of all user roles"), ("5", "Technical Implementation", "Stack, APIs, key decisions"), ("6", "README.md Walkthrough", "Repository documentation tour"), ("7", "Challenges & Lessons", "Technical hurdles and fixes"), ("8", "Conclusion", "Accomplishments and future improvements")]
y = Inches(1.55)
for num, title, desc in items:
    rect(s, Inches(0.7), y, Inches(0.5), Inches(0.5), SO)
    text(s, Inches(0.7), y, Inches(0.5), Inches(0.5), num, size=16, color=SWc, bold=True, align=PP_ALIGN.CENTER)
    rect(s, Inches(1.35), y, Inches(11.1), Inches(0.62), SL)
    text(s, Inches(1.55), y + Inches(0.08), Inches(3.2), Inches(0.5), title, size=17, color=SB, bold=True)
    text(s, Inches(4.85), y + Inches(0.08), Inches(7.3), Inches(0.5), desc, size=13, color=SR)
    y += Inches(0.78)
footer(s)
# SLIDE 3 - INTRODUCTION
s = add_slide()
header(s, "Section 1", "Introduction", 3)
rect(s, Inches(0.7), Inches(1.5), Inches(6.0), Inches(5.3), SL)
text(s, Inches(0.95), Inches(1.72), Inches(5.5), Inches(0.4), "Presenter", size=15, color=SB, bold=True)
text(s, Inches(0.95), Inches(2.15), Inches(5.5), Inches(0.4), "Name: [Your Full Name]", size=13, color=DK)
text(s, Inches(0.95), Inches(2.6), Inches(5.5), Inches(0.4), "Course: CCS670 Object-Oriented Software Development", size=13, color=DK)
text(s, Inches(0.95), Inches(3.1), Inches(5.5), Inches(0.4), "Section: [Your Section]", size=13, color=DK)
text(s, Inches(0.95), Inches(3.6), Inches(5.5), Inches(0.4), "Project: Sakay.ph � Sakayph Ride-Hailing App", size=13, color=DK)
text(s, Inches(0.95), Inches(4.1), Inches(5.5), Inches(0.4), "Submission: GitHub Repository + Video Presentation", size=13, color=DK)
rect(s, Inches(7.0), Inches(1.5), Inches(5.6), Inches(5.3), SB)
text(s, Inches(7.25), Inches(1.72), Inches(5.1), Inches(0.4), "The Problem We Solve", size=16, color=SWc, bold=True)
text(s, Inches(7.25), Inches(2.2), Inches(5.1), Inches(0.5), "Ride-hailing in the Philippines needs local context.", size=14, color=SWc)
text(s, Inches(7.25), Inches(2.75), Inches(5.1), Inches(0.5), "Global platforms do not natively support tricycle or jeepney dispatch, nor LGU-level driver accreditation.", size=13, color=SWc)
text(s, Inches(7.25), Inches(3.3), Inches(5.1), Inches(0.4), "Sakay.ph addresses these gaps by:", size=14, color=SWc, bold=True)
text(s, Inches(7.25), Inches(3.75), Inches(5.1), Inches(0.4), "� Modeling local transport modes as first-class ride types", size=13, color=LB)
text(s, Inches(7.25), Inches(4.2), Inches(5.1), Inches(0.4), "� Embedding driver accreditation into onboarding", size=13, color=LB)
text(s, Inches(7.25), Inches(4.65), Inches(5.1), Inches(0.4), "� Role-specific dashboards for all four user types", size=13, color=LB)
footer(s)
# SLIDE 4 - PROJECT OVERVIEW
s = add_slide()
header(s, "Section 2", "Project Overview", 4)
text(s, Inches(0.7), Inches(1.45), Inches(6), Inches(0.4), "Target Users & Roles", size=15, color=SB, bold=True)
rows = [("Passenger", "Book rides, track, rate, SOS alerts"), ("Driver", "Go online, accept rides, manage vehicle & accreditation"), ("LGU Officer", "Review & approve driver accreditation, manage badges"), ("Administrator", "Manage users, monitor rides, configure surge pricing")]
yt = Inches(1.95)
for role, desc in rows:
    rect(s, Inches(0.7), yt, Inches(6.0), Inches(0.72), SL)
    text(s, Inches(0.9), yt + Inches(0.08), Inches(1.9), Inches(0.55), role, size=13, color=SB, bold=True)
    text(s, Inches(2.7), yt + Inches(0.08), Inches(3.9), Inches(0.55), desc, size=12, color=DK)
    yt += Inches(0.82)
rect(s, Inches(7.0), Inches(1.45), Inches(5.6), Inches(4.9), SL)
text(s, Inches(7.25), Inches(1.68), Inches(5.1), Inches(0.4), "Project Objectives", size=15, color=SB, bold=True)
objs = ["OOP design (SOLID) across backend services", "Normalized MySQL database with Django ORM", "REST API with Django REST Framework + JWT", "Real-time tracking via Django Channels / WebSockets", "React + TypeScript + Vite frontend", "Unit, integration & E2E test coverage", "UML diagrams & E-ERD documentation"]
yo = Inches(2.15)
for o in objs:
    rect(s, Inches(7.25), yo, Inches(0.22), Inches(0.22), SO)
    text(s, Inches(7.6), yo - Inches(0.03), Inches(4.9), Inches(0.5), o, size=12.5, color=DK)
    yo += Inches(0.58)
footer(s)
BASE = os.path.dirname(os.path.abspath(__file__))
# SLIDE 5 - SOFTWARE DESIGN
s = add_slide()
header(s, "Section 3", "Software Design & Architecture", 5)
text(s, Inches(0.7), Inches(1.45), Inches(12), Inches(0.4), "Layered Architecture � Django Backend + React Frontend + MySQL", size=14, color=SB, bold=True)
imgs = [(os.path.join(BASE, "docs/architecture/uml/use-case/usecase_overview.png"), "Use Case Diagram"), (os.path.join(BASE, "docs/architecture/uml/class/class_overview.png"), "Class Diagram"), (os.path.join(BASE, "docs/architecture/uml/sequence/sequence_overview.png"), "Sequence Diagram"), (os.path.join(BASE, "docs/architecture/uml/er-diagram/eer_development.png"), "ER / EER Diagram")]
positions = [(Inches(0.45), Inches(1.95)), (Inches(6.75), Inches(1.95)), (Inches(0.45), Inches(4.55)), (Inches(6.75), Inches(4.55))]
for (path, label), (x, y) in zip(imgs, positions):
    if os.path.exists(path):
        add_image(s, path, x, y, w=Inches(6.0), h=Inches(2.4))
        text(s, x, y + Inches(2.45), Inches(6.0), Inches(0.3), label, size=12, color=SR, bold=True, align=PP_ALIGN.CENTER)
    else:
        rect(s, x, y, Inches(6.0), Inches(2.4), SL)
        text(s, x + Inches(0.2), y + Inches(0.9), Inches(5.6), Inches(0.6), label + " (image not found)", size=12, color=SR, align=PP_ALIGN.CENTER)
footer(s)
# SLIDE 6 - SYSTEM DEMONSTRATION
s = add_slide()
header(s, "Section 4", "System Demonstration � Live Walkthrough", 6)
flows = [("Passenger Login & Booking", "Login ? select ride mode ? fare estimate ? confirm ride"), ("Driver Accept & Tracking", "Driver goes online ? accepts request ? real-time location over WebSocket"), ("Trip Execution & SOS", "Start trip ? live tracking ? SOS alert broadcast to contacts & safety team"), ("LGU Officer Accreditation", "Review pending applications ? approve/reject ? manage badges & LGU units"), ("Admin Dashboard", "System metrics, driver performance, surge period management")]
y = Inches(1.5)
for i, (title, desc) in enumerate(flows):
    col = i % 2
    row = i // 2
    x = Inches(0.7) + col * Inches(6.15)
    yy = y + row * Inches(1.35)
    rect(s, x, yy, Inches(5.95), Inches(1.2), SL)
    rect(s, x, yy, Inches(0.07), Inches(1.2), SO)
    text(s, x + Inches(0.25), yy + Inches(0.12), Inches(5.5), Inches(0.35), title, size=14, color=SB, bold=True)
    text(s, x + Inches(0.25), yy + Inches(0.52), Inches(5.5), Inches(0.6), desc, size=11.5, color=DK, line_spacing=1.1)
footer(s)
# SLIDE 7 - TECHNICAL IMPLEMENTATION
s = add_slide()
header(s, "Section 5", "Technical Implementation", 7)
text(s, Inches(0.7), Inches(1.45), Inches(6), Inches(0.4), "Technology Stack", size=15, color=SB, bold=True)
stack = [("Backend", "Django 5.x, Django REST Framework"), ("Database", "MySQL 8.0+"), ("Auth", "JWT � djangorestframework-simplejwt"), ("Real-time", "Django Channels + Redis / Daphne"), ("Frontend", "React 18 + TypeScript + Vite"), ("Styling", "Tailwind CSS"), ("Maps", "OpenStreetMap / Leaflet, OSRM, Nominatim"), ("Testing", "pytest, Vitest, Playwright"), ("DevOps", "Docker, Docker Compose")]
ys = Inches(1.95)
for layer, tech in stack:
    rect(s, Inches(0.7), ys, Inches(6.0), Inches(0.52), SL)
    text(s, Inches(0.9), ys + Inches(0.06), Inches(1.7), Inches(0.4), layer, size=12, color=SB, bold=True)
    text(s, Inches(2.5), ys + Inches(0.06), Inches(4.1), Inches(0.4), tech, size=12, color=DK)
    ys += Inches(0.6)
rect(s, Inches(7.0), Inches(1.45), Inches(5.6), Inches(5.4), SL)
text(s, Inches(7.25), Inches(1.68), Inches(5.1), Inches(0.4), "Key Implementation Decisions", size=15, color=SB, bold=True)
decisions = ["OSM/Leaflet primary (free, no API key); Google Maps optional", "JWT with refresh tokens + role-based endpoint permissions", "WebSocket auth for ride tracking; Vite proxies /ws to Django:8000", "ACID transactions for booking & payment processing", "Fare = base + distance + surge + booking fee", "Containerized with Docker & Docker Compose"]
yd = Inches(2.15)
for d in decisions:
    rect(s, Inches(7.25), yd, Inches(0.22), Inches(0.22), ST)
    text(s, Inches(7.6), yd - Inches(0.03), Inches(4.9), Inches(0.7), d, size=12, color=DK, line_spacing=1.05)
    yd += Inches(0.72)
footer(s)
# SLIDE 8 - README WALKTHROUGH
s = add_slide()
header(s, "Section 6", "README.md Walkthrough", 8)
text(s, Inches(0.7), Inches(1.45), Inches(12), Inches(0.4), "Repository Documentation � GitHub README.md", size=15, color=SB, bold=True)
sections = [("Project Title & Overview", "Sakay.ph, problem, target users"), ("Objectives & Features", "9 features across all user roles"), ("Technologies Used", "Full stack + testing tools"), ("Software Design", "Architecture, OOSD, UML references"), ("Installation & Setup", "Backend, frontend, database, .env"), ("Screenshots", "Login, dashboards, tracking, admin"), ("Known Limitations", "Scope boundary & assumptions"), ("Future Improvements", "Google Maps, e-wallet, mobile app")]
y = Inches(1.95)
for i, (title, desc) in enumerate(sections):
    col = i % 2
    row = i // 2
    x = Inches(0.7) + col * Inches(6.15)
    yy = y + row * Inches(0.62)
    rect(s, x, yy, Inches(5.95), Inches(0.55), SL)
    rect(s, x, yy, Inches(0.07), Inches(0.55), ST)
    text(s, x + Inches(0.25), yy + Inches(0.08), Inches(2.6), Inches(0.4), title, size=12.5, color=SB, bold=True)
    text(s, x + Inches(2.95), yy + Inches(0.08), Inches(3.6), Inches(0.4), desc, size=11, color=DK)
footer(s)
# SLIDE 9 - CHALLENGES & LESSONS
s = add_slide()
header(s, "Section 7", "Challenges & Lessons Learned", 9)
challenges = [("WebSocket real-time tracking", "Configured Vite proxy to forward /ws connections to Django on port 8000"), ("Double /api/v1 prefix in maps service", "Fixed maps.ts so all map API calls return 200 instead of 404"), ("Fare-splitting logic for Pakyawan share-rides", "Implemented FareShare model and group.split_fare() in rides/models.py"), ("Role-based permissions", "Enforced passenger/driver/LGU/admin access across all API endpoints"), ("Soft-delete filtering for surge periods", "Updated get_queryset to filter is_deleted=False")]
y = Inches(1.55)
for i, (ch, fix) in enumerate(challenges):
    rect(s, Inches(0.7), y, Inches(11.9), Inches(0.85), SL)
    rect(s, Inches(0.7), y, Inches(0.07), Inches(0.85), SO)
    text(s, Inches(0.95), y + Inches(0.1), Inches(3.6), Inches(0.65), ch, size=13, color=SB, bold=True)
    text(s, Inches(4.7), y + Inches(0.1), Inches(7.7), Inches(0.65), "Fix: " + fix, size=12, color=DK)
    y += Inches(0.98)
rect(s, Inches(0.7), y + Inches(0.1), Inches(11.9), Inches(1.1), RGBColor(0xE8, 0xF4, 0xEC))
text(s, Inches(0.95), y + Inches(0.25), Inches(11.5), Inches(0.9), "Key lesson: Design the database schema and UML diagrams before writing code; write tests alongside features; keep the frontend API service layer centralized for easy maintenance.", size=13, color=DK, line_spacing=1.25)
footer(s)
# SLIDE 10 - CONCLUSION
s = add_slide()
header(s, "Section 8", "Conclusion", 10)
rect(s, Inches(0.7), Inches(1.5), Inches(6.0), Inches(5.3), SL)
text(s, Inches(0.95), Inches(1.72), Inches(5.5), Inches(0.4), "Accomplishments", size=16, color=SB, bold=True)
acc = ["All 9 features implemented & verified", "Auth, driver onboarding, ride booking", "Trip execution & real-time tracking", "Pakyawan share-ride with fare splitting", "Payment & wallet, passenger dashboard", "Bagyo Mode surge pricing", "Ratings, history & admin dashboard", "Full UML suite + E-ERD documentation", "Backend + frontend + E2E test coverage"]
ya = Inches(2.2)
for a in acc:
    rect(s, Inches(0.95), ya, Inches(0.2), Inches(0.2), SG)
    text(s, Inches(1.25), ya - Inches(0.04), Inches(5.3), Inches(0.5), a, size=12.5, color=DK)
    ya += Inches(0.52)
rect(s, Inches(7.0), Inches(1.5), Inches(5.6), Inches(5.3), SB)
text(s, Inches(7.25), Inches(1.72), Inches(5.1), Inches(0.4), "Future Improvements", size=16, color=SWc, bold=True)
fut = ["Google Maps integration (production scale-up)", "Production e-wallet payments (GCash/Maya)", "Push notifications & promo codes", "React Native mobile client", "AI-based driver matching"]
yf = Inches(2.2)
for f in fut:
    rect(s, Inches(7.25), yf, Inches(0.22), Inches(0.22), SO)
    text(s, Inches(7.6), yf - Inches(0.04), Inches(5.0), Inches(0.5), f, size=12.5, color=LB)
    yf += Inches(0.62)
text(s, Inches(0.95), Inches(6.5), Inches(11.5), Inches(0.7), "Thank you! GitHub repository link and video presentation link are available for review.", size=14, color=SR, align=PP_ALIGN.CENTER)
footer(s)

out = os.path.join(BASE, "Sakay_ph_Capstone_Presentation.pptx")
prs.save(out)
print("Saved:", out)
print("Slides:", len(prs.slides._sldIdLst))
