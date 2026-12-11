# SettleIn: Student Accommodation Finder

Students who move to another city for education often struggle to find a safe, affordable and reliable place to stay. **SettleIn** lets them search verified hostels and PGs, compare price, facilities and distance from their college, read reviews from students who actually stayed there, and send a booking request. Property owners list their properties and manage requests; an admin verifies listings before students can see them.

The project is built around a carefully designed **MySQL database** (constraints, views, a function, triggers and transaction-safe stored procedures), exposed through a Node.js REST API and a simple web interface.

> **Background:** This is my individual implementation of the core of **SettleIn**, our Semester V team project. The team synopsis, architecture and workflow diagrams are in `docs/`. Team: Siddharth Kushwaha, Ridhima Srivastava, Devansh Pundir and Ujjawal Pratap Rana, supervised by Mr. Om Prakash Suman. The AI modules from the synopsis (recommendation engine, sentiment analysis, RAG chatbot) are planned future work, not part of this repository.

## Features
**Students**
- Search by city, area, type (hostel / PG), boys / girls / co-ed, budget, meals, free beds and amenities
- Distance from a chosen college (Haversine calculation in the database) and sort by price, rating or distance
- Compare up to 3 properties side by side; save properties to a shortlist
- Request a booking, track its status, cancel it
- Write a review (cleanliness, food, safety, management). **Only students with a confirmed booking can review**: enforced by a database trigger

**Property providers**
- List properties and room types with rent and bed counts, choose amenities
- Confirm or reject booking requests; beds are updated safely inside a transaction

**Admin**
- Verify or unverify properties (unverified ones stay hidden from students), see platform statistics

## Tech stack
MySQL 8 · Node.js · Express.js · mysql2 · JWT · bcryptjs · HTML / CSS / JavaScript

## Database design
```mermaid
erDiagram
    USERS ||--o{ PROPERTIES : "owns (provider)"
    PROPERTIES ||--o{ ROOMS : has
    PROPERTIES ||--o{ PROPERTY_AMENITIES : offers
    AMENITIES ||--o{ PROPERTY_AMENITIES : "listed in"
    USERS ||--o{ BOOKINGS : "requests (student)"
    ROOMS ||--o{ BOOKINGS : "booked in"
    BOOKINGS ||--o{ BOOKING_AUDIT : "logged in"
    USERS ||--o{ REVIEWS : writes
    PROPERTIES ||--o{ REVIEWS : receives
    USERS ||--o{ SHORTLIST : saves
    PROPERTIES ||--o{ SHORTLIST : "saved in"
    USERS { int user_id PK  string email UK  enum role  string full_name }
    PROPERTIES { int property_id PK  int provider_id FK  string name  enum property_type  enum gender_type  string city  decimal latitude  decimal longitude  boolean is_verified }
    ROOMS { int room_id PK  int property_id FK  enum room_type  decimal rent_per_month  int total_beds  int available_beds }
    AMENITIES { int amenity_id PK  string name UK }
    PROPERTY_AMENITIES { int property_id PK  int amenity_id PK }
    BOOKINGS { int booking_id PK  int student_id FK  int room_id FK  date move_in_date  enum status }
    REVIEWS { int review_id PK  int property_id FK  int student_id FK  int cleanliness_rating  int food_rating  int safety_rating  int management_rating }
    SHORTLIST { int student_id PK  int property_id PK }
    COLLEGES { int college_id PK  string name  decimal latitude  decimal longitude }
    BOOKING_AUDIT { int audit_id PK  int booking_id  string new_status }
```

| Design decision | Why |
|---|---|
| One `users` table with a `role` | Students, providers and admins share login; role decides access |
| `property_amenities` junction table | Properties and amenities are many-to-many; enables "has Wi-Fi **and** AC" filters |
| `is_verified` + view `v_property_listing` | Students only ever query verified properties through the view |
| `rooms.available_beds` + `CHECK (available_beds <= total_beds)` | Live availability with a database-level guarantee |
| `sp_confirm_booking` locks the room row (`FOR UPDATE`) | Two owners/requests cannot take the last bed at the same time |
| `live_key` generated column + `UNIQUE` | A student cannot have two live requests for the same room |
| Trigger `trg_review_needs_stay` | Reviews come only from students with a confirmed booking, so ratings are trustworthy |
| `UNIQUE (property_id, student_id)` on reviews | One review per student per property |
| View `v_property_ratings` | Average ratings are calculated, never stored, so they cannot go stale |
| Function `fn_distance_km` | Distance from a college computed in SQL, so search can filter and sort by it |
| Triggers on `bookings` | Automatic audit trail of every status change |

Everything is in [`database/schema.sql`](database/schema.sql). Example analysis queries: [`database/queries.sql`](database/queries.sql).

## Getting started
**Requirements:** Node.js 18+ and MySQL 8 running locally.
```bash
git clone https://github.com/<your-username>/settlein.git
cd settlein
npm install

cp .env.example .env        # edit .env: your MySQL password and a long random JWT_SECRET
npm run init-db             # creates the database, tables, views, function, triggers, procedures
npm run seed                # demo providers, students, 7 properties, reviews, bookings
npm start                   # open http://localhost:3000
```
Demo logins after seeding:

| Role | Email | Password |
|---|---|---|
| Student | aarav@example.com | student123 |
| Provider | provider1@example.com | provider123 |
| Admin | admin@settlein.com | admin123 |

Run the automated API checks (server must be running): `npm test`

The demo properties, reviews and coordinates are fictional/approximate sample data.

## API overview
Full reference: [`docs/API.md`](docs/API.md)

| Area | Examples |
|---|---|
| Public | `GET /api/properties?city=&type=&gender=&max_rent=&amenities=1,3&college_id=1&sort=distance`, `GET /api/properties/:id`, `GET /api/compare?ids=1,2,3` |
| Student | `POST /api/student/bookings`, `PATCH /api/student/bookings/:id/cancel`, `POST /api/student/reviews`, shortlist routes |
| Provider | `POST /api/provider/properties`, `POST /api/provider/properties/:id/rooms`, `PATCH /api/provider/bookings/:id/confirm` |
| Admin | `PATCH /api/admin/properties/:id/verify`, `GET /api/admin/summary` |

## Project structure
```
database/   schema.sql (tables, views, function, triggers, procedures), queries.sql
src/        Express app: routes/ (auth, public, student, provider, admin), middleware/ (JWT + roles), db.js
scripts/    init-db.js, seed.js, smoke-test.js (35 API checks)
public/     web interface (HTML, CSS, JavaScript)
docs/       API reference, SettleIn synopsis, architecture and workflow diagrams, GitHub guide
```

## Future work
Recommendation engine and sentiment analysis on reviews, an LLM + RAG chatbot, Google Maps integration, tiffin/food service listings, email/SMS notifications, and a React frontend (the remaining modules of the SettleIn synopsis).

## Author
**Ujjawal Pratap Rana**, B.Tech CSE, Galgotias College of Engineering and Technology
GitHub: [ujjawalprataprana](https://github.com/ujjawalprataprana)

## License
MIT
