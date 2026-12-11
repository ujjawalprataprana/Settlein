const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth, requireRole('student'));

// ---------- Bookings ----------
router.post('/bookings', async (req, res) => {
  const { room_id, move_in_date, note } = req.body;
  if (!room_id || !move_in_date) return res.status(400).json({ error: 'room_id and move_in_date are required' });
  const [ok] = await db.execute(
    `SELECT r.room_id FROM rooms r JOIN properties p ON p.property_id = r.property_id
     WHERE r.room_id = ? AND p.is_verified = TRUE`, [room_id]);
  if (!ok[0]) return res.status(404).json({ error: 'Room not found' });
  try {
    const [r] = await db.execute(
      'INSERT INTO bookings (student_id, room_id, move_in_date, note) VALUES (?,?,?,?)',
      [req.user.userId, room_id, move_in_date, note || null]);
    res.status(201).json({ booking_id: r.insertId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You already have an active request for this room' });
    res.status(400).json({ error: e.sqlMessage || e.message });
  }
});

router.get('/bookings', async (req, res) => {
  const [rows] = await db.execute(
    `SELECT b.booking_id, b.status, b.move_in_date, b.requested_at, r.room_type, r.rent_per_month,
            p.property_id, p.name AS property, p.city, p.area
     FROM bookings b JOIN rooms r ON r.room_id = b.room_id JOIN properties p ON p.property_id = r.property_id
     WHERE b.student_id = ? ORDER BY b.requested_at DESC`, [req.user.userId]);
  res.json(rows);
});

router.patch('/bookings/:id/cancel', async (req, res) => {
  try {
    await db.query('CALL sp_cancel_booking(?, ?)', [req.params.id, req.user.userId]);
    res.json({ message: 'Booking cancelled' });
  } catch (e) { res.status(400).json({ error: e.sqlMessage || e.message }); }
});

// ---------- Reviews (database trigger allows only students with a confirmed stay) ----------
router.post('/reviews', async (req, res) => {
  const { property_id, cleanliness_rating, food_rating, safety_rating, management_rating, comment } = req.body;
  try {
    await db.execute(
      `INSERT INTO reviews (property_id, student_id, cleanliness_rating, food_rating, safety_rating, management_rating, comment)
       VALUES (?,?,?,?,?,?,?)`,
      [property_id, req.user.userId, cleanliness_rating, food_rating, safety_rating, management_rating, comment || null]);
    res.status(201).json({ message: 'Review added' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You have already reviewed this property' });
    res.status(400).json({ error: e.sqlMessage || e.message });
  }
});

// ---------- Shortlist ----------
router.get('/shortlist', async (req, res) => {
  const [rows] = await db.execute(
    `SELECT l.* FROM shortlist s JOIN v_property_listing l ON l.property_id = s.property_id
     WHERE s.student_id = ? ORDER BY s.saved_at DESC`, [req.user.userId]);
  res.json(rows);
});
router.post('/shortlist', async (req, res) => {
  try {
    await db.execute('INSERT IGNORE INTO shortlist (student_id, property_id) VALUES (?,?)',
      [req.user.userId, req.body.property_id]);
    res.status(201).json({ message: 'Saved' });
  } catch (e) { res.status(400).json({ error: e.sqlMessage || e.message }); }
});
router.delete('/shortlist/:propertyId', async (req, res) => {
  await db.execute('DELETE FROM shortlist WHERE student_id = ? AND property_id = ?',
    [req.user.userId, req.params.propertyId]);
  res.json({ message: 'Removed' });
});

module.exports = router;
