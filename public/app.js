const $ = (s) => document.querySelector(s);
const main = $('#main');
let token = localStorage.getItem('token');
let role = localStorage.getItem('role');
let uname = localStorage.getItem('name');
let compare = [];          // property ids selected for comparison
let saved = new Set();     // shortlisted property ids (students)
let meta = { cities: [], colleges: [], amenities: [] };
let view = 'search';

// ---------- helpers ----------
async function api(method, url, body) {
  const res = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const money = (n) => '₹' + Number(n).toLocaleString('en-IN');
const label = (s) => esc(String(s).replace('_', '-'));
const badge = (s) => `<span class="badge ${esc(s)}">${esc(s)}</span>`;
const stars = (a, n) => Number(n) ? `<span class="stars">★ ${Number(a).toFixed(1)}</span> <span class="muted">(${n} review${n > 1 ? 's' : ''})</span>` : '<span class="muted">No reviews yet</span>';
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); setTimeout(() => t.classList.add('hidden'), 2600); }
function openModal(html) { $('#modal-body').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); }
$('#modal-close').onclick = closeModal;
$('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
const attempt = async (fn, okMsg) => { try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { toast(e.message); return false; } };
const fd = (form) => Object.fromEntries(new FormData(form));

// ---------- navigation ----------
function renderNav() {
  const items = [['search', 'Find stays']];
  if (role === 'student') items.push(['shortlist', 'Shortlist'], ['bookings', 'My bookings']);
  if (role === 'provider') items.push(['provider', 'My properties']);
  if (role === 'admin') items.push(['admin', 'Admin']);
  $('#nav').innerHTML = items.map(([v, t]) => `<button data-v="${v}" class="${view === v ? 'active' : ''}">${t}</button>`).join('') +
    (token ? `<button id="logout">Logout (${esc(uname)})</button>` : `<button data-v="login" class="${view === 'login' ? 'active' : ''}">Login</button><button data-v="register">Register</button>`);
  document.querySelectorAll('#nav [data-v]').forEach((b) => b.onclick = () => go(b.dataset.v));
  const lo = $('#logout'); if (lo) lo.onclick = () => { localStorage.clear(); token = role = uname = null; saved.clear(); go('search'); };
}
function go(v) { view = v; renderNav(); ({ search, shortlist, bookings, provider, admin, login, register })[v](); }
$('#brand').onclick = (e) => { e.preventDefault(); go('search'); };

// ---------- auth ----------
function login() {
  main.innerHTML = `<div class="card narrow"><h2>Login</h2><form id="f"><input name="email" type="email" placeholder="Email" required>
    <input name="password" type="password" placeholder="Password" required><button>Login</button></form>
    <p class="muted">Demo: student aarav@example.com / student123<br>provider provider1@example.com / provider123<br>admin admin@settlein.com / admin123</p></div>`;
  $('#f').onsubmit = async (e) => { e.preventDefault();
    try {
      const d = await api('POST', '/auth/login', fd(e.target));
      token = d.token; role = d.role; uname = d.name;
      localStorage.setItem('token', token); localStorage.setItem('role', role); localStorage.setItem('name', uname);
      await afterLogin();
    } catch (err) { toast(err.message); } };
}
async function afterLogin() {
  if (role === 'student') await loadSaved();
  go(role === 'provider' ? 'provider' : role === 'admin' ? 'admin' : 'search');
}
function register() {
  view = 'register'; renderNav();
  main.innerHTML = `<div class="card narrow"><h2>Create account</h2><form id="f">
    <input name="full_name" placeholder="Full name" required><input name="email" type="email" placeholder="Email" required>
    <input name="phone" placeholder="Phone" required><input name="password" type="password" placeholder="Password (min 6)" required>
    <select name="role"><option value="student">I am a student looking for a stay</option><option value="provider">I own a hostel / PG</option></select>
    <button>Register</button></form></div>`;
  $('#f').onsubmit = async (e) => { e.preventDefault();
    if (await attempt(() => api('POST', '/auth/register', fd(e.target)), 'Registered! Please login.')) go('login'); };
}
async function loadSaved() { try { saved = new Set((await api('GET', '/student/shortlist')).map((p) => p.property_id)); } catch {} }

// ---------- property cards (shared) ----------
function card(p) {
  return `<div class="card prop">
    <h3>${esc(p.name)}</h3>
    <div class="tags"><span>${label(p.property_type)}</span><span>${label(p.gender_type)}</span>${p.food_included ? '<span>meals included</span>' : ''}</div>
    <div class="muted">${esc(p.area)}, ${esc(p.city)}${p.distance_km != null ? ` · ${p.distance_km} km from college` : ''}</div>
    <div class="price">${money(p.min_rent)}${p.max_rent !== p.min_rent ? ' – ' + money(p.max_rent) : ''} <span class="muted">/ month</span></div>
    <div>${stars(p.avg_overall, p.review_count)} · <span class="muted">${p.available_beds} beds free</span></div>
    <div class="muted" style="margin-top:6px">${esc(p.amenities || 'No amenities listed')}</div>
    <div class="actions">
      <button class="small" onclick="details(${p.property_id})">Details</button>
      <label class="muted"><input type="checkbox" ${compare.includes(p.property_id) ? 'checked' : ''} onchange="toggleCompare(${p.property_id}, this.checked)"> Compare</label>
      ${role === 'student' ? `<button class="small ghost" onclick="toggleSave(${p.property_id})">${saved.has(p.property_id) ? '♥ Saved' : '♡ Save'}</button>` : ''}
    </div></div>`;
}
window.toggleCompare = (id, on) => {
  compare = on ? [...new Set([...compare, id])].slice(0, 3) : compare.filter((x) => x !== id);
  if (on && compare.length === 3 && !compare.includes(id)) toast('You can compare up to 3');
  updateCompareBar();
};
function updateCompareBar() {
  const bar = $('#cbar'); if (!bar) return;
  bar.classList.toggle('hidden', compare.length === 0);
  bar.innerHTML = `<span>${compare.length} selected for comparison (max 3)</span>
    <span><button class="small ghost" onclick="compare=[];runSearch()">Clear</button>
    <button class="small" ${compare.length < 2 ? 'disabled' : ''} onclick="showCompare()">Compare</button></span>`;
}
window.toggleSave = async (id) => {
  if (saved.has(id)) { await attempt(() => api('DELETE', '/student/shortlist/' + id)); saved.delete(id); }
  else { await attempt(() => api('POST', '/student/shortlist', { property_id: id })); saved.add(id); }
  view === 'shortlist' ? shortlist() : runSearch();
};
window.showCompare = async () => {
  const rows = await api('GET', '/compare?ids=' + compare.join(','));
  const r = (name, fn) => `<tr><th>${name}</th>${rows.map((p) => `<td>${fn(p)}</td>`).join('')}</tr>`;
  openModal(`<h2>Compare</h2><div class="table-wrap"><table>
    ${r('Property', (p) => `<b>${esc(p.name)}</b>`)}${r('Type', (p) => label(p.property_type) + ', ' + label(p.gender_type))}
    ${r('Location', (p) => esc(p.area) + ', ' + esc(p.city))}${r('Rent / month', (p) => money(p.min_rent) + ' – ' + money(p.max_rent))}
    ${r('Security deposit', (p) => money(p.security_deposit))}${r('Meals included', (p) => p.food_included ? 'Yes' : 'No')}
    ${r('Beds free', (p) => p.available_beds)}${r('Overall rating', (p) => Number(p.review_count) ? '★ ' + p.avg_overall : '-')}
    ${r('Cleanliness', (p) => p.avg_cleanliness ?? '-')}${r('Food', (p) => p.avg_food ?? '-')}
    ${r('Safety', (p) => p.avg_safety ?? '-')}${r('Management', (p) => p.avg_management ?? '-')}
    ${r('Amenities', (p) => esc(p.amenities || '-'))}</table></div>`);
};

// ---------- property details ----------
window.details = async (id) => {
  const p = await api('GET', '/properties/' + id);
  const rt = p.ratings;
  openModal(`<h2>${esc(p.name)}</h2>
    <div class="tags"><span>${label(p.property_type)}</span><span>${label(p.gender_type)}</span>${p.food_included ? '<span>meals included</span>' : ''}</div>
    <p class="muted">${esc(p.address)}, ${esc(p.area)}, ${esc(p.city)}</p><p>${esc(p.description || '')}</p>
    <p><b>Security deposit:</b> ${money(p.security_deposit)} · <b>Contact:</b> ${esc(p.contact.full_name)}, ${esc(p.contact.phone)}</p>
    <p><b>Amenities:</b> ${esc(p.amenities || '-')}</p>
    <h3>Rooms</h3><div class="table-wrap"><table><tr><th>Type</th><th>Rent / month</th><th>Beds free</th><th></th></tr>
    ${p.rooms.map((r) => `<tr><td>${label(r.room_type)}</td><td>${money(r.rent_per_month)}</td><td>${r.available_beds} / ${r.total_beds}</td>
      <td>${role === 'student' ? `<button class="small" ${r.available_beds < 1 ? 'disabled' : ''} onclick="bookForm(${r.room_id})">Request booking</button>` : ''}</td></tr>`).join('')}</table></div>
    <div id="book-area"></div>
    <h3>Ratings</h3>${rt ? `<p>${stars(rt.avg_overall, rt.review_count)} · Cleanliness ${rt.avg_cleanliness} · Food ${rt.avg_food} · Safety ${rt.avg_safety} · Management ${rt.avg_management}</p>` : '<p class="muted">No reviews yet.</p>'}
    ${p.reviews.map((v) => `<div class="review"><b>${esc(v.full_name)}</b> <span class="stars">★ ${((v.cleanliness_rating + v.food_rating + v.safety_rating + v.management_rating) / 4).toFixed(1)}</span><br>${esc(v.comment || '')}</div>`).join('')}
    ${role === 'student' ? `<h3>Write a review</h3><p class="muted">Only students with a confirmed booking can review.</p>
      <form id="rf" class="form-grid">${['cleanliness','food','safety','management'].map((k) => `<div><label class="muted">${k} (1-5)</label><input type="number" name="${k}_rating" min="1" max="5" required style="width:100%"></div>`).join('')}
      <textarea class="full" name="comment" placeholder="Your experience"></textarea><button class="full">Submit review</button></form>` : ''}`);
  const rf = $('#rf');
  if (rf) rf.onsubmit = async (e) => { e.preventDefault();
    const b = Object.fromEntries(Object.entries(fd(e.target)).map(([k, v]) => [k, k === 'comment' ? v : Number(v)]));
    if (await attempt(() => api('POST', '/student/reviews', { property_id: id, ...b }), 'Review added')) details(id); };
};
window.bookForm = (roomId) => {
  $('#book-area').innerHTML = `<form id="bf" class="card form-grid"><div><label class="muted">Move-in date</label><input type="date" name="move_in_date" required style="width:100%"></div>
    <div><label class="muted">Note to owner</label><input name="note" style="width:100%"></div><button class="full">Send booking request</button></form>`;
  $('#bf').onsubmit = async (e) => { e.preventDefault();
    if (await attempt(() => api('POST', '/student/bookings', { room_id: roomId, ...fd(e.target) }), 'Request sent to the owner')) closeModal(); };
};

// ---------- search ----------
async function search() {
  if (!meta.amenities.length) {
    [meta.cities, meta.colleges, meta.amenities] = await Promise.all([api('GET', '/cities'), api('GET', '/colleges'), api('GET', '/amenities')]);
  }
  const opt = (arr, v, t) => arr.map((x) => `<option value="${esc(x[v] ?? x)}">${esc(x[t] ?? x)}</option>`).join('');
  main.innerHTML = `<div class="card"><form id="sf" class="filters">
    <div><label>City</label><select name="city"><option value="">Any</option>${opt(meta.cities)}</select></div>
    <div><label>Area</label><input name="area" placeholder="e.g. Alpha 1"></div>
    <div><label>Type</label><select name="type"><option value="">Any</option><option value="hostel">Hostel</option><option value="pg">PG</option></select></div>
    <div><label>For</label><select name="gender"><option value="">Anyone</option><option value="boys">Boys</option><option value="girls">Girls</option><option value="co_ed">Co-ed</option></select></div>
    <div><label>Max rent (₹/month)</label><input name="max_rent" type="number" min="0" placeholder="e.g. 8000"></div>
    <div><label>Distance from college</label><select name="college_id"><option value="">Select college</option>${opt(meta.colleges, 'college_id', 'name')}</select></div>
    <div><label>Max distance (km)</label><input name="max_distance" type="number" min="0" step="0.5"></div>
    <div><label>Sort by</label><select name="sort"><option value="rating">Top rated</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="distance">Nearest to college</option></select></div>
    <div><label><input type="checkbox" name="food" value="1"> Meals included</label><br><label><input type="checkbox" name="available" value="1"> Only with free beds</label></div>
    <div><button>Search</button></div></form>
    <div class="amen-list">${meta.amenities.map((a) => `<label><input type="checkbox" class="am" value="${a.amenity_id}"> ${esc(a.name)}</label>`).join('')}</div></div>
    <div id="results" class="results"></div><div id="cbar" class="compare-bar hidden"></div>`;
  $('#sf').onsubmit = (e) => { e.preventDefault(); runSearch(); };
  runSearch();
}
window.runSearch = async () => {
  const form = $('#sf'); if (!form) return;
  const p = new URLSearchParams();
  for (const [k, v] of new FormData(form)) if (v) p.set(k, v);
  const am = [...document.querySelectorAll('.am:checked')].map((x) => x.value);
  if (am.length) p.set('amenities', am.join(','));
  const rows = await api('GET', '/properties?' + p);
  $('#results').innerHTML = rows.length ? rows.map(card).join('') : '<div class="card">No stays match these filters.</div>';
  updateCompareBar();
};

// ---------- student pages ----------
async function shortlist() {
  const rows = await api('GET', '/student/shortlist');
  saved = new Set(rows.map((p) => p.property_id));
  main.innerHTML = `<h2>My shortlist</h2><div class="results">${rows.length ? rows.map(card).join('') : '<div class="card">Nothing saved yet.</div>'}</div>`;
}
async function bookings() {
  const rows = await api('GET', '/student/bookings');
  main.innerHTML = `<h2>My bookings</h2><div class="card table-wrap">${rows.length ? `<table><tr><th>Property</th><th>Room</th><th>Rent</th><th>Move-in</th><th>Status</th><th></th></tr>
    ${rows.map((b) => `<tr><td>${esc(b.property)}<br><span class="muted">${esc(b.area)}, ${esc(b.city)}</span></td><td>${label(b.room_type)}</td><td>${money(b.rent_per_month)}</td>
    <td>${esc(b.move_in_date)}</td><td>${badge(b.status)}</td>
    <td>${['pending','confirmed'].includes(b.status) ? `<button class="small danger" onclick="cancelBooking(${b.booking_id})">Cancel</button>` : ''}</td></tr>`).join('')}</table>` : 'No bookings yet.'}</div>`;
}
window.cancelBooking = async (id) => { if (confirm('Cancel this booking?')) { await attempt(() => api('PATCH', `/student/bookings/${id}/cancel`), 'Cancelled'); bookings(); } };

// ---------- provider dashboard ----------
async function provider() {
  if (!meta.amenities.length) meta.amenities = await api('GET', '/amenities');
  const [props, bks] = await Promise.all([api('GET', '/provider/properties'), api('GET', '/provider/bookings')]);
  main.innerHTML = `<h2>Booking requests</h2><div class="card table-wrap">${bks.length ? `<table><tr><th>Student</th><th>Property / room</th><th>Move-in</th><th>Status</th><th></th></tr>
    ${bks.map((b) => `<tr><td>${esc(b.student)}<br><span class="muted">${esc(b.student_phone)}</span></td><td>${esc(b.property)}<br><span class="muted">${label(b.room_type)} · ${b.available_beds} beds free</span></td>
    <td>${esc(b.move_in_date)}</td><td>${badge(b.status)}</td>
    <td>${b.status === 'pending' ? `<button class="small" onclick="decide(${b.booking_id},'confirm')">Confirm</button> <button class="small danger" onclick="decide(${b.booking_id},'reject')">Reject</button>` : ''}</td></tr>`).join('')}</table>` : 'No requests yet.'}</div>
    <h2>My properties</h2>
    ${props.map((p) => `<div class="card"><b>${esc(p.name)}</b> ${p.is_verified ? badge('ok').replace('>ok<', '>verified<') : badge('pending').replace('>pending<', '>awaiting verification<')}
      <div class="muted">${esc(p.area)}, ${esc(p.city)}</div>
      <p>Rooms: ${p.rooms.map((r) => `${label(r.room_type)} ${money(r.rent_per_month)} (${r.available_beds}/${r.total_beds} free)`).join(' · ') || 'none yet'}</p>
      <form class="form-grid" onsubmit="return addRoom(event,${p.property_id})"><select name="room_type"><option>single</option><option>double</option><option>triple</option><option>dormitory</option></select>
        <input name="rent_per_month" type="number" placeholder="Rent / month" required><input name="total_beds" type="number" min="1" placeholder="Total beds" required><button class="small">Add room</button></form>
      <div class="amen-list">${meta.amenities.map((a) => `<label><input type="checkbox" class="pa-${p.property_id}" value="${a.amenity_id}" ${p.amenity_ids.includes(a.amenity_id) ? 'checked' : ''}> ${esc(a.name)}</label>`).join('')}
        <button class="small ghost" onclick="saveAmenities(${p.property_id})">Save amenities</button></div></div>`).join('') || '<div class="card">No properties yet.</div>'}
    <h2>List a new property</h2><form id="np" class="card form-grid">
      <input name="name" placeholder="Property name" required>
      <select name="property_type"><option value="hostel">Hostel</option><option value="pg">PG</option></select>
      <select name="gender_type"><option value="boys">Boys</option><option value="girls">Girls</option><option value="co_ed">Co-ed</option></select>
      <input name="city" placeholder="City" required><input name="area" placeholder="Area" required><input name="address" placeholder="Full address" required>
      <input name="latitude" type="number" step="any" placeholder="Latitude" required><input name="longitude" type="number" step="any" placeholder="Longitude" required>
      <input name="security_deposit" type="number" placeholder="Security deposit"><label class="muted"><input type="checkbox" name="food_included"> Meals included</label>
      <textarea class="full" name="description" placeholder="Description"></textarea><button class="full">Submit for verification</button></form>`;
  $('#np').onsubmit = async (e) => { e.preventDefault();
    const b = fd(e.target); b.food_included = !!b.food_included;
    if (await attempt(() => api('POST', '/provider/properties', b), 'Submitted for admin verification')) provider(); };
}
window.addRoom = (e, id) => { e.preventDefault(); const b = fd(e.target);
  attempt(() => api('POST', `/provider/properties/${id}/rooms`, b), 'Room added').then(provider); return false; };
window.saveAmenities = (id) => { const ids = [...document.querySelectorAll('.pa-' + id + ':checked')].map((x) => Number(x.value));
  attempt(() => api('PUT', `/provider/properties/${id}/amenities`, { amenity_ids: ids }), 'Amenities saved'); };
window.decide = async (id, action) => { await attempt(() => api('PATCH', `/provider/bookings/${id}/${action}`), 'Done'); provider(); };

// ---------- admin ----------
async function admin() {
  const [s, pend] = await Promise.all([api('GET', '/admin/summary'), api('GET', '/admin/properties?status=all')]);
  main.innerHTML = `<div class="stats">${[['Students', s.students], ['Providers', s.providers], ['Properties', s.properties], ['Verified', s.verified],
    ['Bookings', s.bookings], ['Pending requests', s.pending_bookings], ['Reviews', s.reviews]].map(([k, v]) => `<div class="stat"><b>${v}</b>${k}</div>`).join('')}</div>
    <h2>Properties</h2><div class="card table-wrap"><table><tr><th>Property</th><th>Provider</th><th>Location</th><th>Rooms</th><th>Status</th><th></th></tr>
    ${pend.map((p) => `<tr><td>${esc(p.name)}<br><span class="muted">${label(p.property_type)}, ${label(p.gender_type)}</span></td><td>${esc(p.provider)}<br><span class="muted">${esc(p.provider_phone)}</span></td>
    <td>${esc(p.area)}, ${esc(p.city)}</td><td>${p.room_types}</td><td>${p.is_verified ? badge('ok').replace('>ok<', '>verified<') : badge('pending')}</td>
    <td><button class="small ${p.is_verified ? 'danger' : ''}" onclick="verify(${p.property_id}, ${!p.is_verified})">${p.is_verified ? 'Unverify' : 'Verify'}</button></td></tr>`).join('')}</table></div>`;
}
window.verify = async (id, v) => { await attempt(() => api('PATCH', `/admin/properties/${id}/verify`, { verified: v }), v ? 'Verified' : 'Unverified'); admin(); };

// ---------- start ----------
(async () => { if (role === 'student') await loadSaved(); go(role === 'provider' ? 'provider' : role === 'admin' ? 'admin' : 'search'); })();
