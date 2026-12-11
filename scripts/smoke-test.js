// End-to-end API checks. Start the server first (npm start), seed the DB, then run: npm test
require('dotenv').config();
const base = `http://localhost:${process.env.PORT || 3000}/api`;
let passed = 0, failed = 0;

async function call(method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}
function check(name, cond, r) {
  cond ? passed++ : failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}` + (cond || !r ? '' : `  -> ${r.status} ${JSON.stringify(r.data)}`));
}
const login = async (email, password) => (await call('POST', '/auth/login', { email, password })).data.token;

(async () => {
  // ---- public search ----
  let r = await call('GET', '/properties');
  check('public search lists only verified properties', r.status === 200 && r.data.length === 6 && !r.data.some(p => p.name.includes('Pending')), r);

  r = await call('GET', '/properties?city=Noida');
  check('filter by city', r.data.length === 2 && r.data.every(p => p.city === 'Noida'), r);

  r = await call('GET', '/properties?city=Greater%20Noida&gender=girls&max_rent=10000');
  check('filter by gender + budget', r.data.length === 1 && r.data[0].name === 'Sunrise PG for Girls', r);

  r = await call('GET', '/properties?amenities=3,7');
  check('filter by amenities (AC + Gym)', r.data.length === 1 && r.data[0].name === 'Green Valley PG', r);

  r = await call('GET', '/properties?college_id=1&sort=distance&city=Greater%20Noida');
  check('distance sorting from a college', r.data.length > 1 && r.data[0].distance_km !== null &&
        r.data[0].distance_km <= r.data[1].distance_km, r);

  r = await call('GET', '/properties?sort=price_asc');
  check('sort by price ascending', r.data[0].min_rent <= r.data[1].min_rent, r);

  r = await call('GET', '/properties/1');
  check('property details with rooms and reviews', r.status === 200 && r.data.rooms.length === 2 && r.data.reviews.length === 2, r);

  r = await call('GET', '/compare?ids=1,2,3');
  check('compare three properties', r.status === 200 && r.data.length === 3, r);

  // ---- auth & roles ----
  r = await call('POST', '/auth/login', { email: 'aarav@example.com', password: 'wrong' });
  check('wrong password rejected', r.status === 401, r);
  const student = await login('aarav@example.com', 'student123');
  const student2 = await login('ananya@example.com', 'student123');
  const provider = await login('provider1@example.com', 'provider123');
  const admin = await login('admin@settlein.com', 'admin123');

  r = await call('GET', '/provider/bookings', null, student);
  check('student blocked from provider API', r.status === 403, r);
  r = await call('GET', '/admin/summary', null, provider);
  check('provider blocked from admin API', r.status === 403, r);

  // ---- provider lists a new property, admin verifies ----
  const unique = Date.now();
  r = await call('POST', '/auth/register', { full_name: 'Test Owner', email: `owner${unique}@example.com`, phone: '9999999999', password: 'secret12', role: 'provider' });
  check('provider registration', r.status === 201, r);
  const newOwner = await login(`owner${unique}@example.com`, 'secret12');

  r = await call('POST', '/provider/properties', { name: 'Test Stay', property_type: 'pg', gender_type: 'co_ed', city: 'Greater Noida',
    area: 'Test Area', address: 'Test address', latitude: 28.47, longitude: 77.5, food_included: true, security_deposit: 3000 }, newOwner);
  check('provider adds property', r.status === 201, r);
  const pid = r.data.property_id;

  r = await call('POST', `/provider/properties/${pid}/rooms`, { room_type: 'double', rent_per_month: 6000, total_beds: 1 }, newOwner);
  check('provider adds room (1 bed)', r.status === 201, r);
  const roomId = r.data.room_id;

  r = await call('PUT', `/provider/properties/${pid}/amenities`, { amenity_ids: [1, 5] }, newOwner);
  check('provider sets amenities', r.status === 200, r);

  r = await call('GET', `/properties/${pid}`);
  check('unverified property hidden from students', r.status === 404, r);

  r = await call('PATCH', `/admin/properties/${pid}/verify`, { verified: true }, admin);
  check('admin verifies property', r.status === 200, r);
  r = await call('GET', `/properties/${pid}`);
  check('verified property now visible', r.status === 200 && r.data.amenities.includes('Wi-Fi'), r);

  // ---- booking workflow on a room with a single bed ----
  r = await call('POST', '/student/bookings', { room_id: roomId, move_in_date: '2027-01-15' }, student);
  check('student A requests booking', r.status === 201, r);
  const bookA = r.data.booking_id;
  r = await call('POST', '/student/bookings', { room_id: roomId, move_in_date: '2027-01-15' }, student);
  check('duplicate live request blocked (409)', r.status === 409, r);
  r = await call('POST', '/student/bookings', { room_id: roomId, move_in_date: '2027-01-20' }, student2);
  check('student B requests booking', r.status === 201, r);
  const bookB = r.data.booking_id;

  r = await call('POST', '/student/reviews', { property_id: pid, cleanliness_rating: 5, food_rating: 5, safety_rating: 5, management_rating: 5 }, student);
  check('review blocked before a confirmed stay', r.status === 400 && /confirmed/i.test(r.data.error), r);

  r = await call('PATCH', `/provider/bookings/${bookA}/confirm`, null, provider);
  check('another provider cannot confirm (400)', r.status === 400, r);
  r = await call('PATCH', `/provider/bookings/${bookA}/confirm`, null, newOwner);
  check('owner confirms booking A (takes last bed)', r.status === 200, r);
  r = await call('PATCH', `/provider/bookings/${bookB}/confirm`, null, newOwner);
  check('no double booking of the last bed', r.status === 400 && /No beds/i.test(r.data.error), r);

  r = await call('PATCH', `/student/bookings/${bookA}/cancel`, null, student);
  check('student cancels confirmed booking', r.status === 200, r);
  r = await call('PATCH', `/provider/bookings/${bookB}/confirm`, null, newOwner);
  check('bed freed by cancellation can be confirmed', r.status === 200, r);

  // ---- reviews ----
  r = await call('POST', '/student/reviews', { property_id: pid, cleanliness_rating: 9, food_rating: 5, safety_rating: 4, management_rating: 5 }, student2);
  check('rating outside 1-5 rejected by database CHECK', r.status === 400 && /constraint|check/i.test(r.data.error), r);
  r = await call('POST', '/student/reviews', { property_id: pid, cleanliness_rating: 4, food_rating: 5, safety_rating: 4, management_rating: 5, comment: 'Good' }, student2);
  check('review allowed after confirmed stay', r.status === 201, r);
  r = await call('POST', '/student/reviews', { property_id: pid, cleanliness_rating: 4, food_rating: 5, safety_rating: 4, management_rating: 5 }, student2);
  check('second review by same student blocked (409)', r.status === 409, r);
  r = await call('GET', `/properties/${pid}`);
  check('average rating updates (view)', Number(r.data.avg_overall) === 4.5 && r.data.review_count === 1, r);

  // ---- shortlist ----
  r = await call('POST', '/student/shortlist', { property_id: 3 }, student);
  check('add to shortlist', r.status === 201, r);
  r = await call('GET', '/student/shortlist', null, student);
  check('shortlist lists saved properties', r.status === 200 && r.data.some(p => p.property_id === 3), r);
  r = await call('DELETE', '/student/shortlist/3', null, student);
  check('remove from shortlist', r.status === 200, r);

  r = await call('GET', '/admin/summary', null, admin);
  check('admin summary', r.status === 200 && Number(r.data.properties) >= 8, r);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
