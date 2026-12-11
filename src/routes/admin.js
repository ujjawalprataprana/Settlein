const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth, requireRole('admin'));

// ?status=pending (default) | verified | all
router.get('/properties', async (req, res) => {
  const s = req.query.status || 'pending';
  const where = s === 'all' ? '' : `WHERE p.is_verified = ${s === 'verified' ? 'TRUE' : 'FALSE'}`;
  const [rows] = await db.query(
    `SELECT p.property_id, p.name, p.property_type, p.gender_type, p.city, p.area, p.is_verified,
            u.full_name AS provider, u.phone AS provider_phone,
            (SELECT COUNT(*) FROM rooms r WHERE r.property_id = p.property_id) AS room_types
     FROM properties p JOIN users u ON u.user_id = p.provider_id ${where} ORDER BY p.created_at DESC`);
  res.json(rows);
});

router.patch('/properties/:id/verify', async (req, res) => {
  const verified = req.body.verified === false ? 0 : 1;
  const [r] = await db.execute('UPDATE properties SET is_verified = ? WHERE property_id = ?', [verified, req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Property not found' });
  res.json({ message: verified ? 'Property verified' : 'Verification removed' });
});

router.get('/summary', async (_req, res) => {
  const [[u]] = await db.query(
    `SELECT SUM(role='student') AS students, SUM(role='provider') AS providers FROM users`);
  const [[p]] = await db.query(
    `SELECT COUNT(*) AS properties, COALESCE(SUM(is_verified),0) AS verified FROM properties`);
  const [[b]] = await db.query(
    `SELECT COUNT(*) AS bookings, COALESCE(SUM(status='pending'),0) AS pending_bookings FROM bookings`);
  const [[r]] = await db.query('SELECT COUNT(*) AS reviews FROM reviews');
  res.json({ ...u, ...p, ...b, ...r });
});

router.get('/audit', async (_req, res) => {
  const [rows] = await db.query('SELECT * FROM booking_audit ORDER BY audit_id DESC LIMIT 50');
  res.json(rows);
});

module.exports = router;
