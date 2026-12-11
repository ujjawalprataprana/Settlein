-- Demo queries (useful for explaining the database in a viva or interview)
USE settlein_db;

-- 1. Top rated verified properties in a city, with price range
SELECT name, area, min_rent, max_rent, avg_overall, review_count
FROM v_property_listing WHERE city = 'Greater Noida' ORDER BY avg_overall DESC, review_count DESC;

-- 2. Girls' stays under Rs 10,000 that include meals
SELECT name, area, min_rent FROM v_property_listing
WHERE gender_type = 'girls' AND food_included = TRUE AND min_rent <= 10000;

-- 3. Properties within 3 km of Galgotias College of Engineering and Technology, nearest first
SELECT l.name, ROUND(fn_distance_km(l.latitude, l.longitude, c.latitude, c.longitude), 2) AS km
FROM v_property_listing l JOIN colleges c ON c.college_id = 1
HAVING km <= 3 ORDER BY km;

-- 4. Properties that have BOTH Wi-Fi and AC (relational division with GROUP BY / HAVING)
SELECT p.name FROM properties p
JOIN property_amenities pa ON pa.property_id = p.property_id
JOIN amenities a ON a.amenity_id = pa.amenity_id
WHERE a.name IN ('Wi-Fi', 'AC') AND p.is_verified = TRUE
GROUP BY p.property_id, p.name HAVING COUNT(DISTINCT a.name) = 2;

-- 5. Rating breakdown per property
SELECT p.name, r.review_count, r.avg_cleanliness, r.avg_food, r.avg_safety, r.avg_management, r.avg_overall
FROM v_property_ratings r JOIN properties p ON p.property_id = r.property_id ORDER BY r.avg_overall DESC;

-- 6. Occupancy per property (beds booked vs total)
SELECT p.name, SUM(r.total_beds) AS total_beds, SUM(r.total_beds - r.available_beds) AS booked,
       ROUND(100 * SUM(r.total_beds - r.available_beds) / SUM(r.total_beds), 1) AS occupancy_pct
FROM properties p JOIN rooms r ON r.property_id = p.property_id GROUP BY p.property_id, p.name;

-- 7. Providers ranked by number of confirmed bookings
SELECT u.full_name AS provider, COUNT(*) AS confirmed_bookings
FROM bookings b JOIN rooms r ON r.room_id = b.room_id JOIN properties p ON p.property_id = r.property_id
JOIN users u ON u.user_id = p.provider_id WHERE b.status = 'confirmed'
GROUP BY u.user_id, u.full_name ORDER BY confirmed_bookings DESC;

-- 8. Properties no student has reviewed yet
SELECT p.name FROM properties p LEFT JOIN reviews r ON r.property_id = p.property_id
WHERE p.is_verified = TRUE AND r.review_id IS NULL;

-- 9. Booking history (audit trail written by triggers)
SELECT * FROM booking_audit ORDER BY audit_id DESC LIMIT 20;
