-- SettleIn: student accommodation finder - MySQL schema
-- Run: mysql -u root -p < database/schema.sql   (or: npm run init-db)
DROP DATABASE IF EXISTS settlein_db;
CREATE DATABASE settlein_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE settlein_db;

-- ============================================================
-- 1. USERS: students, property providers (owners) and admins
-- ============================================================
CREATE TABLE users (
  user_id       INT AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  phone         VARCHAR(15)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('student','provider','admin') NOT NULL DEFAULT 'student',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 2. COLLEGES (used to calculate distance from a property)
-- ============================================================
CREATE TABLE colleges (
  college_id INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(150) NOT NULL,
  city       VARCHAR(60)  NOT NULL,
  latitude   DECIMAL(9,6) NOT NULL,
  longitude  DECIMAL(9,6) NOT NULL,
  CONSTRAINT chk_college_lat CHECK (latitude  BETWEEN -90  AND 90),
  CONSTRAINT chk_college_lon CHECK (longitude BETWEEN -180 AND 180)
) ENGINE=InnoDB;

-- ============================================================
-- 3. PROPERTIES (hostels / PGs) - visible to students only after admin verification
-- ============================================================
CREATE TABLE properties (
  property_id      INT AUTO_INCREMENT PRIMARY KEY,
  provider_id      INT NOT NULL,
  name             VARCHAR(120) NOT NULL,
  property_type    ENUM('hostel','pg') NOT NULL,
  gender_type      ENUM('boys','girls','co_ed') NOT NULL,
  city             VARCHAR(60)  NOT NULL,
  area             VARCHAR(80)  NOT NULL,
  address          VARCHAR(255) NOT NULL,
  latitude         DECIMAL(9,6) NOT NULL,
  longitude        DECIMAL(9,6) NOT NULL,
  description      VARCHAR(600),
  food_included    BOOLEAN NOT NULL DEFAULT FALSE,
  security_deposit DECIMAL(9,2) NOT NULL DEFAULT 0,
  is_verified      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prop_provider FOREIGN KEY (provider_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT chk_prop_lat CHECK (latitude  BETWEEN -90  AND 90),
  CONSTRAINT chk_prop_lon CHECK (longitude BETWEEN -180 AND 180),
  CONSTRAINT chk_deposit  CHECK (security_deposit >= 0)
) ENGINE=InnoDB;
CREATE INDEX idx_prop_search ON properties (city, is_verified, property_type);

-- ============================================================
-- 4. ROOMS (room types with rent and live bed availability)
-- ============================================================
CREATE TABLE rooms (
  room_id        INT AUTO_INCREMENT PRIMARY KEY,
  property_id    INT NOT NULL,
  room_type      ENUM('single','double','triple','dormitory') NOT NULL,
  rent_per_month DECIMAL(8,2) NOT NULL,
  total_beds     SMALLINT UNSIGNED NOT NULL,
  available_beds SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT fk_rooms_property FOREIGN KEY (property_id) REFERENCES properties(property_id) ON DELETE CASCADE,
  CONSTRAINT uq_room_type UNIQUE (property_id, room_type),
  CONSTRAINT chk_rent  CHECK (rent_per_month > 0),
  CONSTRAINT chk_beds  CHECK (available_beds <= total_beds AND total_beds > 0)
) ENGINE=InnoDB;

-- ============================================================
-- 5. AMENITIES (many-to-many with properties)
-- ============================================================
CREATE TABLE amenities (
  amenity_id INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE property_amenities (
  property_id INT NOT NULL,
  amenity_id  INT NOT NULL,
  PRIMARY KEY (property_id, amenity_id),
  CONSTRAINT fk_pa_property FOREIGN KEY (property_id) REFERENCES properties(property_id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_amenity  FOREIGN KEY (amenity_id)  REFERENCES amenities(amenity_id)  ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 6. BOOKINGS
-- ============================================================
CREATE TABLE bookings (
  booking_id   INT AUTO_INCREMENT PRIMARY KEY,
  student_id   INT NOT NULL,
  room_id      INT NOT NULL,
  move_in_date DATE NOT NULL,
  note         VARCHAR(255),
  status       ENUM('pending','confirmed','rejected','cancelled') NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- A student cannot have two live (pending/confirmed) requests for the same room
  live_key     VARCHAR(30) GENERATED ALWAYS AS
               (IF(status IN ('pending','confirmed'), CONCAT(student_id,'-',room_id), NULL)) STORED,
  CONSTRAINT fk_book_student FOREIGN KEY (student_id) REFERENCES users(user_id),
  
  CONSTRAINT fk_book_room    FOREIGN KEY (room_id)    REFERENCES rooms(room_id),
  CONSTRAINT uq_live_booking UNIQUE (live_key)
) ENGINE=InnoDB;
CREATE INDEX idx_book_room_status ON bookings (room_id, status);

CREATE TABLE booking_audit (
  audit_id   INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  old_status VARCHAR(20) NULL,
  new_status VARCHAR(20) NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 7. REVIEWS (one per student per property; rating per aspect)
-- ============================================================
CREATE TABLE reviews (
  review_id          INT AUTO_INCREMENT PRIMARY KEY,
  property_id        INT NOT NULL,
  student_id         INT NOT NULL,
  cleanliness_rating TINYINT NOT NULL,
  food_rating        TINYINT NOT NULL,
  safety_rating      TINYINT NOT NULL,
  management_rating  TINYINT NOT NULL,
  comment            VARCHAR(600),
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rev_property FOREIGN KEY (property_id) REFERENCES properties(property_id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_student  FOREIGN KEY (student_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT uq_one_review   UNIQUE (property_id, student_id),
  CONSTRAINT chk_ratings CHECK (cleanliness_rating BETWEEN 1 AND 5 AND food_rating BETWEEN 1 AND 5
                            AND safety_rating BETWEEN 1 AND 5 AND management_rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- ============================================================
-- 8. SHORTLIST
-- ============================================================
CREATE TABLE shortlist (
  student_id  INT NOT NULL,
  property_id INT NOT NULL,
  saved_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, property_id),
  CONSTRAINT fk_sl_student  FOREIGN KEY (student_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_sl_property FOREIGN KEY (property_id) REFERENCES properties(property_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- VIEWS
-- ============================================================
CREATE VIEW v_property_ratings AS
SELECT property_id,
       COUNT(*)                                   AS review_count,
       ROUND(AVG(cleanliness_rating), 1)          AS avg_cleanliness,
       ROUND(AVG(food_rating), 1)                 AS avg_food,
       ROUND(AVG(safety_rating), 1)               AS avg_safety,
       ROUND(AVG(management_rating), 1)           AS avg_management,
       ROUND(AVG((cleanliness_rating + food_rating + safety_rating + management_rating) / 4), 1) AS avg_overall
FROM reviews GROUP BY property_id;

-- What students see in search results (verified properties only)
CREATE VIEW v_property_listing AS
SELECT p.property_id, p.provider_id, p.name, p.property_type, p.gender_type, p.city, p.area, p.address,
       p.latitude, p.longitude, p.food_included, p.security_deposit, p.description,
       COALESCE(MIN(r.rent_per_month), 0)  AS min_rent,
       COALESCE(MAX(r.rent_per_month), 0)  AS max_rent,
       COALESCE(SUM(r.available_beds), 0)  AS available_beds,
       COALESCE(MAX(pr.avg_overall), 0)    AS avg_overall,
       COALESCE(MAX(pr.review_count), 0)   AS review_count,
       (SELECT GROUP_CONCAT(a.name ORDER BY a.name SEPARATOR ', ')
          FROM property_amenities pa JOIN amenities a ON a.amenity_id = pa.amenity_id
         WHERE pa.property_id = p.property_id) AS amenities
FROM properties p
LEFT JOIN rooms r ON r.property_id = p.property_id
LEFT JOIN v_property_ratings pr ON pr.property_id = p.property_id
WHERE p.is_verified = TRUE
GROUP BY p.property_id;

DELIMITER $$

-- ============================================================
-- FUNCTION: distance in km between two coordinates (Haversine)
-- ============================================================
CREATE FUNCTION fn_distance_km(lat1 DOUBLE, lon1 DOUBLE, lat2 DOUBLE, lon2 DOUBLE)
RETURNS DOUBLE DETERMINISTIC NO SQL
BEGIN
  RETURN 6371 * 2 * ASIN(LEAST(1, SQRT(
      POWER(SIN(RADIANS(lat2 - lat1) / 2), 2) +
      COS(RADIANS(lat1)) * COS(RADIANS(lat2)) * POWER(SIN(RADIANS(lon2 - lon1) / 2), 2))));
END$$

-- ============================================================
-- TRIGGERS
-- ============================================================
-- Only students with a confirmed stay at a property may review it (verified reviews)
CREATE TRIGGER trg_review_needs_stay BEFORE INSERT ON reviews
FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM bookings b JOIN rooms r ON r.room_id = b.room_id
                 WHERE b.student_id = NEW.student_id AND r.property_id = NEW.property_id
                   AND b.status = 'confirmed') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only students with a confirmed booking can review this property';
  END IF;
END$$

CREATE TRIGGER trg_booking_audit_ins AFTER INSERT ON bookings
FOR EACH ROW
BEGIN
  INSERT INTO booking_audit (booking_id, old_status, new_status) VALUES (NEW.booking_id, NULL, NEW.status);
END$$

CREATE TRIGGER trg_booking_audit_upd AFTER UPDATE ON bookings
FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status THEN
    INSERT INTO booking_audit (booking_id, old_status, new_status) VALUES (NEW.booking_id, OLD.status, NEW.status);
  END IF;
END$$

-- ============================================================
-- STORED PROCEDURES (transaction-safe booking workflow)
-- ============================================================

-- Provider confirms a booking: locks the room row so the last bed cannot be double-booked
CREATE PROCEDURE sp_confirm_booking(IN p_booking INT, IN p_provider INT)
BEGIN
  DECLARE v_room INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE v_avail INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  SELECT b.room_id, b.status, p.provider_id INTO v_room, v_status, v_owner
    FROM bookings b JOIN rooms r ON r.room_id = b.room_id JOIN properties p ON p.property_id = r.property_id
   WHERE b.booking_id = p_booking FOR UPDATE;
  IF v_room IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found';
  END IF;
  IF v_owner <> p_provider THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This booking belongs to another provider';
  END IF;
  IF v_status <> 'pending' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only pending bookings can be confirmed';
  END IF;
  SELECT available_beds INTO v_avail FROM rooms WHERE room_id = v_room FOR UPDATE;
  IF v_avail < 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No beds available in this room';
  END IF;
  UPDATE rooms    SET available_beds = available_beds - 1 WHERE room_id = v_room;
  UPDATE bookings SET status = 'confirmed' WHERE booking_id = p_booking;
  COMMIT;
END$$

CREATE PROCEDURE sp_reject_booking(IN p_booking INT, IN p_provider INT)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  SELECT b.status, p.provider_id INTO v_status, v_owner
    FROM bookings b JOIN rooms r ON r.room_id = b.room_id JOIN properties p ON p.property_id = r.property_id
   WHERE b.booking_id = p_booking FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found';
  END IF;
  IF v_owner <> p_provider THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This booking belongs to another provider';
  END IF;
  IF v_status <> 'pending' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only pending bookings can be rejected';
  END IF;
  UPDATE bookings SET status = 'rejected' WHERE booking_id = p_booking;
  COMMIT;
END$$

-- Student cancels: a confirmed booking gives its bed back
CREATE PROCEDURE sp_cancel_booking(IN p_booking INT, IN p_student INT)
BEGIN
  DECLARE v_room INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  SELECT room_id, status, student_id INTO v_room, v_status, v_owner
    FROM bookings WHERE booking_id = p_booking FOR UPDATE;
  IF v_room IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found';
  END IF;
  IF v_owner <> p_student THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This is not your booking';
  END IF;
  IF v_status NOT IN ('pending','confirmed') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This booking can no longer be cancelled';
  END IF;
  IF v_status = 'confirmed' THEN
    UPDATE rooms SET available_beds = available_beds + 1 WHERE room_id = v_room;
  END IF;
  UPDATE bookings SET status = 'cancelled' WHERE booking_id = p_booking;
  COMMIT;
END$$

DELIMITER ;
