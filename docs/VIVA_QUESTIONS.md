# Questions a teacher or interviewer may ask (and where to find the answer)

1. **What problem does this solve?** Students moving to a new city struggle to find reliable accommodation. SettleIn lets them search verified hostels/PGs, compare price, amenities and distance, read reviews from real residents, and book.
2. **Why MySQL and not MongoDB?** The data is highly relational (users, properties, rooms, bookings, reviews). Foreign keys keep references valid, and booking needs ACID transactions so two requests cannot take the same bed. Filtering and aggregating (price ranges, average ratings) is natural in SQL.
3. **How do you stop double booking?** `sp_confirm_booking` starts a transaction and locks the room row with `SELECT ... FOR UPDATE`, checks `available_beds`, then decrements it. `CHECK (available_beds <= total_beds)` protects the data at the table level.
4. **How do you ensure only real residents review?** Trigger `trg_review_needs_stay` rejects an insert into `reviews` unless the student has a confirmed booking at that property. `UNIQUE (property_id, student_id)` allows one review each.
5. **Why are amenities a separate table?** A property has many amenities and an amenity belongs to many properties (many-to-many), so `property_amenities` is a junction table with a composite primary key.
6. **Why are ratings not stored on the property?** They are calculated in the view `v_property_ratings`, so they are always current and cannot get out of sync.
7. **How is distance calculated?** `fn_distance_km` implements the Haversine formula on latitude/longitude, so SQL can filter and sort by distance from a college.
8. **How do you stop a student sending the same booking twice?** `bookings.live_key` is a generated column that is `student_id-room_id` while the booking is pending/confirmed, otherwise NULL, with a UNIQUE index. Old cancelled/rejected rows do not block a new request.
9. **How are properties moderated?** New properties have `is_verified = FALSE`. The view `v_property_listing` and every student query only show verified ones; an admin verifies them.
10. **How is access controlled?** JWT contains the role; `requireRole()` middleware returns 403 for the wrong role. Providers can only change their own properties (ownership check in SQL).
11. **How do you prevent SQL injection?** All queries use parameter placeholders; the sort option is chosen from a fixed whitelist, never concatenated from user input.
12. **How are passwords stored?** bcrypt hashes only.
13. **What is normalization here?** Locations, rooms, amenities, bookings and reviews live in their own tables referencing each other by keys, with no repeated property data (3NF).
14. **What would you add next?** Sentiment analysis on review text, a recommendation engine, an LLM + RAG chatbot, Google Maps and notifications (the remaining modules in the SettleIn synopsis).
