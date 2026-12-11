const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth, requireRole('provider'));

async function ownsProperty(propertyId, userId) {
  const [r] = await db.execute('SELECT property_id FROM properties WHERE property_id = ? AND provider_id = ?',
    [propertyId, userId]);
  return !!r[0];
}

router.get('/properties', async (req, res) => {
  const [props] = await db.execute('SELECT * FROM properties WHERE provider_id = ? ORDER BY created_at DESC', [req.user.userId]);
  for (const p of props) {
    [p.rooms] = await db.execute('SELECT * FROM rooms WHERE property_id = ?', [p.property_id]);
    const [a] = await db.execute('SELECT amenity_id FROM property_amenities WHERE property_id = ?', [p.property_id]);
    p.amenity_ids = a.map((x) => x.amenity_id);
  }
  res.json(props);
});

router.post('/properties', async (req, res) => {
  const b = req.body;
  try {
    const [r] = await db.execute(
      `INSERT INTO properties (provider_id, name, property_type, gender_type, city, area, address,
         latitude, longitude, description, food_included, security_deposit)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [req.user.userId, b.name, b.property_type, b.gender_type, b.city, b.area, b.address,
       b.latitude, b.longitude, b.description || null, b.food_included ? 1 : 0, b.security_deposit || 0]);
    res.status(201).json({ property_id: r.insertId, message: 'Submitted. It will appear to students after admin verification.' });
  } catch (e) { res.status(400).json({ error: e.sqlMessage || e.message }); }
});

router.post('/properties/:id/rooms', async (req, res) => {
  if (!(await ownsProperty(req.params.id, req.user.userId))) return res.status(404).json({ error: 'Property not found' });
  const { room_type, rent_per_month, total_beds } = req.body;
  try {
    const [r] = await db.execute(
      'INSERT INTO rooms (property_id, room_type, rent_per_month, total_beds, available_beds) VALUES (?,?,?,?,?)',
      [req.params.id, room_type, rent_per_month, total_beds, total_beds]);
    res.status(201).json({ room_id: r.insertId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'This room type already exists for the property' });
    res.status(400).json({ error: e.sqlMessage || e.message });
  }
});

// Replace the full amenity list of a property
router.put('/properties/:id/amenities', async (req, res) => {
  if (!(await ownsProperty(req.params.id, req.user.userId))) return res.status(404).json({ error: 'Property not found' });
  const ids = (req.body.amenity_ids || []).map(Number).filter(Boolean);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('DELETE FROM property_amenities WHERE property_id = ?', [req.params.id]);
    for (const id of ids)
      await conn.execute('INSERT INTO property_amenities (property_id, amenity_id) VALUES (?,?)', [req.params.id, id]);
    await conn.commit();
    res.json({ message: 'Amenities updated' });
  } catch (e) {
    await conn.rollback();
    res.status(400).json({ error: e.sqlMessage || e.message });
  } finally { conn.release(); }
});

router.get('/bookings', async (req, res) => {
  const [rows] = await db.execute(
    `SELECT b.booking_id, b.status, b.move_in_date, b.note, b.requested_at,
            u.full_name AS student, u.phone AS student_phone,
            p.name AS property, r.room_type, r.available_beds
     FROM bookings b JOIN users u ON u.user_id = b.student_id
     JOIN rooms r ON r.room_id = b.room_id JOIN properties p ON p.property_id = r.property_id
     WHERE p.provider_id = ?
     ORDER BY FIELD(b.status,'pending','confirmed','rejected','cancelled'), b.requested_at DESC`, [req.user.userId]);
  res.json(rows);
});

router.patch('/bookings/:id/confirm', async (req, res) => {
  try { await db.query('CALL sp_confirm_booking(?, ?)', [req.params.id, req.user.userId]); res.json({ message: 'Booking confirmed' }); }
  catch (e) { res.status(400).json({ error: e.sqlMessage || e.message }); }
});
router.patch('/bookings/:id/reject', async (req, res) => {
  try { await db.query('CALL sp_reject_booking(?, ?)', [req.params.id, req.user.userId]); res.json({ message: 'Booking rejected' }); }
  catch (e) { res.status(400).json({ error: e.sqlMessage || e.message }); }
});

module.exports = router;
