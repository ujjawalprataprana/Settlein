// Public endpoints: anyone can search, view and compare verified properties.
const router = require('express').Router();
const db = require('../db');

router.get('/amenities', async (_req, res) => {
  const [rows] = await db.query('SELECT * FROM amenities ORDER BY name');
  res.json(rows);
});
router.get('/colleges', async (_req, res) => {
  const [rows] = await db.query('SELECT college_id, name, city FROM colleges ORDER BY name');
  res.json(rows);
});
router.get('/cities', async (_req, res) => {
  const [rows] = await db.query('SELECT DISTINCT city FROM v_property_listing ORDER BY city');
  res.json(rows.map((r) => r.city));
});

// Search with filters + sorting.
// ?city= &area= &type=hostel|pg &gender=boys|girls|co_ed &min_rent= &max_rent= &food=1 &available=1
// &amenities=1,2,3 &college_id= &max_distance= &sort=price_asc|price_desc|rating|distance
router.get('/properties', async (req, res) => {
  const q = req.query;
  const selParams = [];
  let distSel = 'NULL AS distance_km';
  if (q.college_id) {
    const [c] = await db.execute('SELECT latitude, longitude FROM colleges WHERE college_id = ?', [q.college_id]);
    if (c[0]) {
      distSel = 'ROUND(fn_distance_km(l.latitude, l.longitude, ?, ?), 2) AS distance_km';
      selParams.push(c[0].latitude, c[0].longitude);
    }
  }

  const where = [], params = [];
  if (q.city)   { where.push('t.city = ?');            params.push(q.city); }
  if (q.area)   { where.push('t.area LIKE ?');         params.push(`%${q.area}%`); }
  if (q.type)   { where.push('t.property_type = ?');   params.push(q.type); }
  if (q.gender) { where.push('t.gender_type = ?');     params.push(q.gender); }
  if (q.min_rent) { where.push('t.max_rent >= ?');     params.push(Number(q.min_rent)); }
  if (q.max_rent) { where.push('t.min_rent > 0 AND t.min_rent <= ?'); params.push(Number(q.max_rent)); }
  if (q.food === '1')      where.push('t.food_included = TRUE');
  if (q.available === '1') where.push('t.available_beds > 0');
  if (q.max_distance && distSel !== 'NULL AS distance_km') {
    where.push('t.distance_km <= ?'); params.push(Number(q.max_distance));
  }
  const amenityIds = (q.amenities || '').split(',').map(Number).filter(Boolean);
  for (const id of amenityIds) {
    where.push('EXISTS (SELECT 1 FROM property_amenities pa WHERE pa.property_id = t.property_id AND pa.amenity_id = ?)');
    params.push(id);
  }

  const sorts = {
    price_asc: 't.min_rent ASC',
    price_desc: 't.min_rent DESC',
    rating: 't.avg_overall DESC, t.review_count DESC',
    distance: 't.distance_km ASC'
  };
  let order = sorts[q.sort] || 't.avg_overall DESC, t.review_count DESC';
  if (q.sort === 'distance' && distSel === 'NULL AS distance_km') order = sorts.rating;

  const [rows] = await db.query(
    `SELECT t.* FROM (SELECT l.*, ${distSel} FROM v_property_listing l) t
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`,
    [...selParams, ...params]);
  res.json(rows);
});

router.get('/properties/:id', async (req, res) => {
  const [p] = await db.execute('SELECT * FROM v_property_listing WHERE property_id = ?', [req.params.id]);
  if (!p[0]) return res.status(404).json({ error: 'Property not found' });
  const [rooms]   = await db.execute('SELECT * FROM rooms WHERE property_id = ? ORDER BY rent_per_month', [req.params.id]);
  const [ratings] = await db.execute('SELECT * FROM v_property_ratings WHERE property_id = ?', [req.params.id]);
  const [reviews] = await db.execute(
    `SELECT r.*, u.full_name FROM reviews r JOIN users u ON u.user_id = r.student_id
     WHERE r.property_id = ? ORDER BY r.created_at DESC`, [req.params.id]);
  const [owner] = await db.execute('SELECT full_name, phone FROM users WHERE user_id = ?', [p[0].provider_id]);
  res.json({ ...p[0], rooms, ratings: ratings[0] || null, reviews, contact: owner[0] });
});

// Side-by-side comparison of 2-3 properties: /api/compare?ids=1,2,3
router.get('/compare', async (req, res) => {
  const ids = (req.query.ids || '').split(',').map(Number).filter(Boolean).slice(0, 3);
  if (ids.length < 2) return res.status(400).json({ error: 'Provide 2 or 3 property ids' });
  const [rows] = await db.query(
    `SELECT l.*, pr.avg_cleanliness, pr.avg_food, pr.avg_safety, pr.avg_management
     FROM v_property_listing l LEFT JOIN v_property_ratings pr ON pr.property_id = l.property_id
     WHERE l.property_id IN (?)`, [ids]);
  res.json(rows);
});

module.exports = router;
