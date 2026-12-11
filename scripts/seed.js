// Fills the database with DEMO data (property names, reviews and coordinates are fictional/approximate).
// Logins -> admin: admin@settlein.com / admin123 | provider: provider1@example.com / provider123
//           student: aarav@example.com / student123
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/db');

const H = (p) => bcrypt.hashSync(p, 10);

(async () => {
  await db.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of ['booking_audit','shortlist','reviews','bookings','property_amenities','amenities','rooms','properties','colleges','users'])
    await db.query(`TRUNCATE TABLE ${t}`);
  await db.query('SET FOREIGN_KEY_CHECKS = 1');

  // ---- users: 1 admin, 3 providers, 6 students ----
  const people = [
    ['Admin','admin@settlein.com','9000000000','admin123','admin'],
    ['Ramesh Kumar','provider1@example.com','9100000001','provider123','provider'],
    ['Sunita Devi','provider2@example.com','9100000002','provider123','provider'],
    ['Vikas Malik','provider3@example.com','9100000003','provider123','provider'],
    ['Aarav Sharma','aarav@example.com','9200000001','student123','student'],
    ['Ananya Rao','ananya@example.com','9200000002','student123','student'],
    ['Rohan Verma','rohan@example.com','9200000003','student123','student'],
    ['Diya Patel','diya@example.com','9200000004','student123','student'],
    ['Kabir Mehta','kabir@example.com','9200000005','student123','student'],
    ['Ishita Jain','ishita@example.com','9200000006','student123','student']
  ];
  for (const [n,e,p,pw,r] of people)
    await db.execute('INSERT INTO users (full_name,email,phone,password_hash,role) VALUES (?,?,?,?,?)', [n,e,p,H(pw),r]);
  // user ids: admin=1, providers=2,3,4, students=5..10

  // ---- colleges (approximate demo coordinates) ----
  await db.query(`INSERT INTO colleges (name,city,latitude,longitude) VALUES
    ('Galgotias College of Engineering and Technology','Greater Noida',28.4740,77.4900),
    ('Galgotias University','Greater Noida',28.3670,77.5410),
    ('Delhi Technological University','Delhi',28.7501,77.1177)`);

  // ---- amenities ----
  const amen = ['Wi-Fi','Laundry','AC','Mess / Meals','CCTV','Power Backup','Gym','Study Room','Parking','Housekeeping'];
  for (const a of amen) await db.execute('INSERT INTO amenities (name) VALUES (?)', [a]);
  // ids: 1 Wi-Fi 2 Laundry 3 AC 4 Mess 5 CCTV 6 Power 7 Gym 8 Study 9 Parking 10 Housekeeping

  // ---- properties: [provider, name, type, gender, city, area, address, lat, lon, desc, food, deposit, verified, amenities, rooms]
  const props = [
    [2,'Scholars Nest Boys Hostel','hostel','boys','Greater Noida','Knowledge Park III','Plot 14, Knowledge Park III',28.4710,77.4930,'Walkable to GCET. Quiet study-friendly hostel.',1,8000,1,[1,2,4,5,6,8],
      [['double',6500,20],['triple',5200,30]]],
    [2,'Sunrise PG for Girls','pg','girls','Greater Noida','Alpha 1','B-22, Alpha 1 Commercial Belt',28.4720,77.5080,'Safe, secured PG with home-style meals.',1,10000,1,[1,2,3,4,5,6,10],
      [['single',9500,6],['double',7200,12]]],
    [3,'Campus Edge Hostel','hostel','boys','Greater Noida','Knowledge Park II','Plot 3, Knowledge Park II',28.4650,77.4960,'Budget hostel close to colleges.',0,5000,1,[1,5,6],
      [['triple',4200,36],['dormitory',3000,24]]],
    [3,'Green Valley PG','pg','co_ed','Greater Noida','Pari Chowk','H-9, near Pari Chowk',28.4650,77.5110,'Co-ed PG with gym and parking.',1,12000,1,[1,2,3,4,7,9,10],
      [['single',11000,8],['double',8500,10]]],
    [4,'Metro Stay Boys PG','pg','boys','Noida','Sector 62','C-45, Sector 62',28.6270,77.3650,'Near metro, AC rooms available.',1,9000,1,[1,3,4,5,6],
      [['single',9800,10],['double',7500,16]]],
    [4,'Unity Girls Hostel','hostel','girls','Noida','Sector 15','D-8, Sector 15',28.5800,77.3170,'Hostel for working women and students.',1,7000,1,[1,2,4,5,10],
      [['double',6800,14],['triple',5600,18]]],
    [4,'Pending Heights PG','pg','boys','Greater Noida','Gamma 1','G-5, Gamma 1',28.4800,77.5200,'Awaiting admin verification.',0,6000,0,[1],
      [['double',6000,8]]]
  ];
  for (const [prov,name,type,gender,city,area,addr,lat,lon,desc,food,dep,ver,am,rooms] of props) {
    const [r] = await db.execute(
      `INSERT INTO properties (provider_id,name,property_type,gender_type,city,area,address,latitude,longitude,description,food_included,security_deposit,is_verified)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, [prov,name,type,gender,city,area,addr,lat,lon,desc,food,dep,ver]);
    for (const a of am) await db.execute('INSERT INTO property_amenities (property_id,amenity_id) VALUES (?,?)', [r.insertId,a]);
    for (const [t,rent,beds] of rooms)
      await db.execute('INSERT INTO rooms (property_id,room_type,rent_per_month,total_beds,available_beds) VALUES (?,?,?,?,?)', [r.insertId,t,rent,beds,beds]);
  }

  // ---- bookings via real workflow, so beds and audit log stay consistent ----
  // room ids: 1 Scholars double, 2 Scholars triple, 3 Sunrise single, 4 Sunrise double, 5 Campus triple, 6 Campus dorm, ...
  const book = async (student, room, provider, confirm = true) => {
    const [r] = await db.execute('INSERT INTO bookings (student_id,room_id,move_in_date) VALUES (?,?,DATE_ADD(CURDATE(), INTERVAL 15 DAY))', [student, room]);
    if (confirm) await db.query('CALL sp_confirm_booking(?,?)', [r.insertId, provider]);
    return r.insertId;
  };
  await book(5, 1, 2);   // Aarav  -> Scholars Nest
  await book(7, 1, 2);   // Rohan  -> Scholars Nest
  await book(9, 5, 3);   // Kabir  -> Campus Edge
  await book(6, 4, 2);   // Ananya -> Sunrise
  await book(8, 4, 2);   // Diya   -> Sunrise
  await book(10, 7, 3);  // Ishita -> Green Valley? (room 7 = Green Valley single)
  await book(5, 3, 2, false); // a pending request for the dashboard demo

  // ---- reviews (the trigger allows these because the students have confirmed stays) ----
  const rev = [
    [1,5,5,4,5,4,'Very quiet and close to college. Mess food is decent.'],
    [1,7,4,4,4,5,'Warden is helpful. Rooms are clean.'],
    [3,9,3,1,4,3,'Cheap and close to college but no mess, bathrooms need better upkeep.'],
    [2,6,5,5,5,5,'Felt very safe and the food is homely.'],
    [2,8,4,5,5,4,'Great for girls, curfew is strict but fair.'],
    [4,10,4,4,4,4,'Good gym and parking, a bit pricey.']
  ];
  for (const r of rev)
    await db.execute(`INSERT INTO reviews (property_id,student_id,cleanliness_rating,food_rating,safety_rating,management_rating,comment) VALUES (?,?,?,?,?,?,?)`, r);

  await db.execute('INSERT INTO shortlist (student_id, property_id) VALUES (5,2),(5,4)');

  console.log('Seed complete.');
  console.log('Admin: admin@settlein.com / admin123 | Provider: provider1@example.com / provider123 | Student: aarav@example.com / student123');
  await db.end();
})().catch((e) => { console.error('seed failed:', e.message); process.exit(1); });
