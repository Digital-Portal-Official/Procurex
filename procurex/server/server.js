require('dotenv').config();
require('express-async-errors');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const realtime = require('./realtime');
const { ensurePlatformDefaults } = require('./services/bootstrapService');

const app = express();

// Security headers & trust proxy for reverse-proxy deployments (Render/Nginx)
app.set('trust proxy', 1);
app.use(helmet());

const origins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

// Global API rate limit
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests, please slow down.' },
  })
);

app.get('/api/health', (req, res) =>
  res.json({
    ok: true,
    service: 'Ledger ProcureX API',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
  })
);

app.use('/api/auth', require('./routes/auth'));
app.use('/api/super-admin', require('./routes/superAdmin'));
app.use('/api/company', require('./routes/company'));
app.use('/api/departments', require('./routes/departments'));
app.use('/api/approval-policies', require('./routes/approvalPolicies'));
app.use('/api/users', require('./routes/users'));
app.use('/api/vendors', require('./routes/vendors'));
app.use('/api/products', require('./routes/products'));
app.use('/api/requisitions', require('./routes/requisitions'));
app.use('/api/quotations', require('./routes/quotations'));
app.use('/api/purchase-orders', require('./routes/purchaseOrders'));
app.use('/api/grns', require('./routes/goodsReceipts'));
app.use('/api/invoices', require('./routes/invoices'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/audit-logs', require('./routes/auditLogs'));

app.use('/api/*', (req, res) => res.status(404).json({ message: 'API endpoint not found' }));

// Safe centralized error handler (never leaks raw internals on 500)
app.use((err, req, res, next) => {
  console.error('[API Error]', err);
  if (err.code === 11000) {
    return res.status(409).json({ message: 'A duplicate record already exists.' });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ message: err.message || 'Validation failed' });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid identifier provided' });
  }
  const status = err.status || 500;
  res.status(status).json({
    message: status < 500 ? err.message : 'An unexpected server error occurred',
  });
});

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
realtime.init(server, origins);

connectDB()
  .then(() => ensurePlatformDefaults())
  .then(() => server.listen(PORT, () => console.log(`Ledger ProcureX API running on port ${PORT}`)))
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
