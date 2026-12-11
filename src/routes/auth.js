const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

// Anyone can register as a student or a provider. Admins are created by the seed script only.
router.post('/register', async (req, res) => {
  const { full_name, email, phone, password, role } = req.body;
  if (!full_name || !email || !phone || !password)
    return res.status(400).json({ error: 'full_name, email, phone and password are required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (!['student', 'provider'].includes(role))
    return res.status(400).json({ error: 'role must be student or provider' });
  try {
    const hash = await bcrypt.hash(password, 10);
    const [r] = await db.execute(
      'INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?,?,?,?,?)',
      [full_name, email, phone, hash, role]);
    res.status(201).json({ user_id: r.insertId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Email already registered' });
    throw e;
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await db.execute('SELECT * FROM users WHERE email = ?', [email || '']);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password || '', u.password_hash)))
    return res.status(401).json({ error: 'Wrong email or password' });
  const token = jwt.sign({ userId: u.user_id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, role: u.role, name: u.full_name });
});

module.exports = router;
