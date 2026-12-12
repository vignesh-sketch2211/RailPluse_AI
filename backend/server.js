require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const connectDB = require('./config/db');
const { verifySocketToken } = require('./middleware/authMiddleware');
const { startSlaEscalationWorker } = require('./jobs/slaCron');

const authRoutes = require('./routes/authRoutes');
const incidentRoutes = require('./routes/incidentRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const trainRoutes = require('./routes/trainRoutes');

const app = express();
const server = http.createServer(app);

const allowedOrigin = process.env.CLIENT_URL || 'https://railpluseai-frontend-kop4.vercel.app/login';

const io = new Server(server, {
  cors: {
    origin: allowedOrigin,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    credentials: true,
  },
});

// Store io instance on app so controllers can emit real-time events
app.set('io', io);

// Security & Parsing Middleware
app.use(helmet());
app.use(
  cors({
    origin: allowedOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '12mb' })); // Supports base64 offline queue media payloads
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

// API Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again shortly.',
  },
});
app.use('/api', apiLimiter);

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'RailMadad AI Command API',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/trains', trainRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[API Error]', err);

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: messages.join('; '),
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid identifier format for field "${err.path}".`,
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Duplicate resource conflict.',
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

// Socket.io Authentication & RBAC Room Subscription
io.use(verifySocketToken);

io.on('connection', (socket) => {
  const { _id, role, department, assignedStationCode } = socket.user;

  socket.join(`user:${_id}`);
  socket.join(`role:${role}`);

  if (role === 'staff') {
    if (department) socket.join(`dept:${department}`);
    if (assignedStationCode) socket.join(`station:${assignedStationCode}`);
  }

  socket.on('incident:subscribe', (incidentId) => {
    if (incidentId) socket.join(`incident:${incidentId}`);
  });

  socket.on('train:subscribe', (trainNumber) => {
    if (trainNumber) socket.join(`train:${String(trainNumber).trim()}`);
  });

  socket.on('disconnect', () => {
    // Cleanup handled automatically by Socket.io
  });
});

// Bootstrap Server, Database & SLA Cron Worker
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    startSlaEscalationWorker(io);

    server.listen(PORT, () => {
      console.log(`[Server] RailMadad AI Backend running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
    });
  } catch (error) {
    console.error('[Startup Fatal]', error.message);
    process.exit(1);
  }
};

startServer();
