# API reference

All routes return JSON. Protected routes need `Authorization: Bearer <token>` (from `/api/auth/login`).

## Auth
| Method | Path | Body |
|---|---|---|
| POST | `/api/auth/register` | `full_name, email, phone, password (min 6), role` (`student` or `provider`) |
| POST | `/api/auth/login` | `email, password` -> `{ token, role, name }` |

## Public (no login)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/amenities`, `/api/colleges`, `/api/cities` | Filter options |
| GET | `/api/properties` | Verified properties. Query: `city, area, type (hostel/pg), gender (boys/girls/co_ed), min_rent, max_rent, food=1, available=1, amenities=1,2, college_id, max_distance, sort (rating/price_asc/price_desc/distance)` |
| GET | `/api/properties/:id` | Details: rooms, amenities, rating breakdown, reviews, owner contact |
| GET | `/api/compare?ids=1,2,3` | Side-by-side data for 2-3 properties |

## Student
| Method | Path | Notes |
|---|---|---|
| POST | `/api/student/bookings` | `room_id, move_in_date, note`. 409 if a live request for that room exists |
| GET | `/api/student/bookings` | Own bookings |
| PATCH | `/api/student/bookings/:id/cancel` | Cancels; a confirmed booking returns its bed |
| POST | `/api/student/reviews` | `property_id, cleanliness_rating, food_rating, safety_rating, management_rating (1-5), comment`. Needs a confirmed booking (trigger) |
| GET / POST / DELETE | `/api/student/shortlist`, `/api/student/shortlist/:propertyId` | Saved properties |

## Provider
| Method | Path | Notes |
|---|---|---|
| GET / POST | `/api/provider/properties` | Own properties / submit new (hidden until verified) |
| POST | `/api/provider/properties/:id/rooms` | `room_type, rent_per_month, total_beds` |
| PUT | `/api/provider/properties/:id/amenities` | `amenity_ids: [..]` (replaces list, transaction) |
| GET | `/api/provider/bookings` | Requests for own properties |
| PATCH | `/api/provider/bookings/:id/confirm` or `/reject` | Stored procedures |

## Admin
| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/properties?status=pending\|verified\|all` | Moderation list |
| PATCH | `/api/admin/properties/:id/verify` | `verified: true/false` |
| GET | `/api/admin/summary`, `/api/admin/audit` | Platform stats, booking audit trail |
