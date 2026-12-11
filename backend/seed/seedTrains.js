require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const TrainSchedule = require('../models/TrainSchedule');
const User = require('../models/User');

const TRAIN_SCHEDULES = [
  {
    trainNumber: '12675',
    trainName: 'Kovai Superfast Express',
    origin: 'MAS (MGR Chennai Central)',
    destination: 'CBE (Coimbatore Jn)',
    coaches: ['C1', 'C2', 'C3', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'EC1'],
    stops: [
      { stationCode: 'MAS', stationName: 'MGR Chennai Central', arrivalTime: '06:10', departureTime: '06:10', haltMinutes: 10, dayOffset: 0, distanceKm: 0 },
      { stationCode: 'AJJ', stationName: 'Arakkonam Jn', arrivalTime: '07:03', departureTime: '07:05', haltMinutes: 2, dayOffset: 0, distanceKm: 69 },
      { stationCode: 'KPD', stationName: 'Katpadi Jn', arrivalTime: '07:58', departureTime: '08:05', haltMinutes: 7, dayOffset: 0, distanceKm: 130 },
      { stationCode: 'JTJ', stationName: 'Jolarpettai Jn', arrivalTime: '09:13', departureTime: '09:15', haltMinutes: 2, dayOffset: 0, distanceKm: 214 },
      { stationCode: 'SA', stationName: 'Salem Jn', arrivalTime: '10:55', departureTime: '11:02', haltMinutes: 7, dayOffset: 0, distanceKm: 334 },
      { stationCode: 'ED', stationName: 'Erode Jn', arrivalTime: '11:55', departureTime: '12:03', haltMinutes: 8, dayOffset: 0, distanceKm: 396 },
      { stationCode: 'TUP', stationName: 'Tiruppur', arrivalTime: '12:48', departureTime: '12:50', haltMinutes: 2, dayOffset: 0, distanceKm: 446 },
      { stationCode: 'CBE', stationName: 'Coimbatore Jn', arrivalTime: '13:45', departureTime: '13:45', haltMinutes: 15, dayOffset: 0, distanceKm: 497 },
    ],
  },
  {
    trainNumber: '12951',
    trainName: 'Mumbai Central - New Delhi Tejas Rajdhani',
    origin: 'MMCT (Mumbai Central)',
    destination: 'NDLS (New Delhi)',
    coaches: ['H1', 'A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6'],
    stops: [
      { stationCode: 'MMCT', stationName: 'Mumbai Central', arrivalTime: '17:00', departureTime: '17:00', haltMinutes: 15, dayOffset: 0, distanceKm: 0 },
      { stationCode: 'BVI', stationName: 'Borivali', arrivalTime: '17:28', departureTime: '17:30', haltMinutes: 2, dayOffset: 0, distanceKm: 30 },
      { stationCode: 'ST', stationName: 'Surat', arrivalTime: '19:45', departureTime: '19:51', haltMinutes: 6, dayOffset: 0, distanceKm: 263 },
      { stationCode: 'BRC', stationName: 'Vadodara Jn', arrivalTime: '21:10', departureTime: '21:18', haltMinutes: 8, dayOffset: 0, distanceKm: 392 },
      { stationCode: 'RTM', stationName: 'Ratlam Jn', arrivalTime: '00:25', departureTime: '00:28', haltMinutes: 3, dayOffset: 1, distanceKm: 653 },
      { stationCode: 'KOTA', stationName: 'Kota Jn', arrivalTime: '03:15', departureTime: '03:25', haltMinutes: 10, dayOffset: 1, distanceKm: 920 },
      { stationCode: 'NDLS', stationName: 'New Delhi', arrivalTime: '08:32', departureTime: '08:32', haltMinutes: 20, dayOffset: 1, distanceKm: 1384 },
    ],
  },
  {
    trainNumber: '12627',
    trainName: 'Karnataka Superfast Express',
    origin: 'SBC (KSR Bengaluru)',
    destination: 'NDLS (New Delhi)',
    coaches: ['A1', 'A2', 'B1', 'B2', 'B3', 'B4', 'S1', 'S2', 'S3', 'S4', 'S5'],
    stops: [
      { stationCode: 'SBC', stationName: 'KSR Bengaluru', arrivalTime: '19:20', departureTime: '19:20', haltMinutes: 15, dayOffset: 0, distanceKm: 0 },
      { stationCode: 'DMM', stationName: 'Dharmavaram Jn', arrivalTime: '22:45', departureTime: '22:50', haltMinutes: 5, dayOffset: 0, distanceKm: 193 },
      { stationCode: 'GTL', stationName: 'Guntakal Jn', arrivalTime: '00:35', departureTime: '00:45', haltMinutes: 10, dayOffset: 1, distanceKm: 295 },
      { stationCode: 'SC', stationName: 'Secunderabad Jn', arrivalTime: '06:20', departureTime: '06:35', haltMinutes: 15, dayOffset: 1, distanceKm: 652 },
      { stationCode: 'NGP', stationName: 'Nagpur Jn', arrivalTime: '15:10', departureTime: '15:20', haltMinutes: 10, dayOffset: 1, distanceKm: 1228 },
      { stationCode: 'BPL', stationName: 'Bhopal Jn', arrivalTime: '21:15', departureTime: '21:25', haltMinutes: 10, dayOffset: 1, distanceKm: 1617 },
      { stationCode: 'VGLJ', stationName: 'Virangana Lakshmibai Jhansi', arrivalTime: '01:05', departureTime: '01:13', haltMinutes: 8, dayOffset: 2, distanceKm: 1909 },
      { stationCode: 'NDLS', stationName: 'New Delhi', arrivalTime: '09:00', departureTime: '09:00', haltMinutes: 20, dayOffset: 2, distanceKm: 2368 },
    ],
  },
  {
    trainNumber: '12301',
    trainName: 'Howrah - New Delhi Rajdhani Express',
    origin: 'HWH (Howrah Jn)',
    destination: 'NDLS (New Delhi)',
    coaches: ['H1', 'A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'B5'],
    stops: [
      { stationCode: 'HWH', stationName: 'Howrah Jn', arrivalTime: '16:50', departureTime: '16:50', haltMinutes: 15, dayOffset: 0, distanceKm: 0 },
      { stationCode: 'DHN', stationName: 'Dhanbad Jn', arrivalTime: '19:50', departureTime: '19:55', haltMinutes: 5, dayOffset: 0, distanceKm: 259 },
      { stationCode: 'GAYA', stationName: 'Gaya Jn', arrivalTime: '22:17', departureTime: '22:20', haltMinutes: 3, dayOffset: 0, distanceKm: 458 },
      { stationCode: 'DDU', stationName: 'Pt. DD Upadhyaya Jn', arrivalTime: '00:35', departureTime: '00:45', haltMinutes: 10, dayOffset: 1, distanceKm: 661 },
      { stationCode: 'PRYJ', stationName: 'Prayagraj Jn', arrivalTime: '02:40', departureTime: '02:45', haltMinutes: 5, dayOffset: 1, distanceKm: 813 },
      { stationCode: 'CNB', stationName: 'Kanpur Central', arrivalTime: '04:50', departureTime: '04:55', haltMinutes: 5, dayOffset: 1, distanceKm: 1007 },
      { stationCode: 'NDLS', stationName: 'New Delhi', arrivalTime: '10:05', departureTime: '10:05', haltMinutes: 20, dayOffset: 1, distanceKm: 1451 },
    ],
  },
  {
    trainNumber: '12723',
    trainName: 'Telangana Superfast Express',
    origin: 'HYB (Hyderabad Deccan)',
    destination: 'NDLS (New Delhi)',
    coaches: ['A1', 'B1', 'B2', 'B3', 'B4', 'S1', 'S2', 'S3', 'S4'],
    stops: [
      { stationCode: 'HYB', stationName: 'Hyderabad Deccan', arrivalTime: '06:25', departureTime: '06:25', haltMinutes: 15, dayOffset: 0, distanceKm: 0 },
      { stationCode: 'SC', stationName: 'Secunderabad Jn', arrivalTime: '06:45', departureTime: '06:55', haltMinutes: 10, dayOffset: 0, distanceKm: 10 },
      { stationCode: 'KZJ', stationName: 'Kazipet Jn', arrivalTime: '08:38', departureTime: '08:40', haltMinutes: 2, dayOffset: 0, distanceKm: 141 },
      { stationCode: 'BPQ', stationName: 'Balharshah', arrivalTime: '12:20', departureTime: '12:25', haltMinutes: 5, dayOffset: 0, distanceKm: 376 },
      { stationCode: 'NGP', stationName: 'Nagpur Jn', arrivalTime: '15:15', departureTime: '15:22', haltMinutes: 7, dayOffset: 0, distanceKm: 586 },
      { stationCode: 'BPL', stationName: 'Bhopal Jn', arrivalTime: '21:10', departureTime: '21:20', haltMinutes: 10, dayOffset: 0, distanceKm: 975 },
      { stationCode: 'AGC', stationName: 'Agra Cantt', arrivalTime: '04:20', departureTime: '04:25', haltMinutes: 5, dayOffset: 1, distanceKm: 1482 },
      { stationCode: 'NDLS', stationName: 'New Delhi', arrivalTime: '07:40', departureTime: '07:40', haltMinutes: 20, dayOffset: 1, distanceKm: 1677 },
    ],
  },
];

const DEMO_USERS = [
  {
    name: 'Arjun Karthik',
    email: 'passenger@railmadad.in',
    password: 'Password123!',
    role: 'passenger',
    preferredLanguage: 'English',
  },
  {
    name: 'Suresh Electrical (Salem Jn)',
    email: 'electrical.sa@railmadad.in',
    password: 'Password123!',
    role: 'staff',
    department: 'Electrical',
    assignedStationCode: 'SA',
    preferredLanguage: 'Tamil',
  },
  {
    name: 'Meena Cleanliness (Salem Jn)',
    email: 'cleanliness.sa@railmadad.in',
    password: 'Password123!',
    role: 'staff',
    department: 'Cleanliness',
    assignedStationCode: 'SA',
    preferredLanguage: 'Tamil',
  },
  {
    name: 'Dr. Ramesh Medical (Vadodara Jn)',
    email: 'medical.brc@railmadad.in',
    password: 'Password123!',
    role: 'staff',
    department: 'Medical',
    assignedStationCode: 'BRC',
    preferredLanguage: 'Hindi',
  },
  {
    name: 'Divisional DRM Admin',
    email: 'admin@railmadad.in',
    password: 'Password123!',
    role: 'admin',
    preferredLanguage: 'English',
  },
];

const seedDatabase = async () => {
  try {
    await connectDB();

    for (const train of TRAIN_SCHEDULES) {
      await TrainSchedule.findOneAndUpdate(
        { trainNumber: train.trainNumber },
        train,
        { upsert: true, new: true, runValidators: true }
      );
    }
    console.log(`[Seed] Upserted ${TRAIN_SCHEDULES.length} Indian Railways train schedules.`);

    for (const demoUser of DEMO_USERS) {
      const exists = await User.findOne({ email: demoUser.email });
      if (!exists) {
        await User.create(demoUser);
      }
    }
    console.log(`[Seed] Ensured ${DEMO_USERS.length} RBAC demo accounts exist.`);
    console.log('[Seed] Done! Exiting.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('[Seed] Failed:', error);
    process.exit(1);
  }
};

seedDatabase();
