const fs = require('fs');
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const db = require('./config/db');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const ticketsRoutes = require('./modules/tickets/tickets.routes');
const messagesRoutes = require('./modules/messages/messages.routes');
const {
  ticketAttachmentsRouter,
  attachmentsRouter,
} = require('./modules/attachments/attachments.routes');
const metricsRoutes = require('./modules/metrics/metrics.routes');

const app = express();

// Ensure uploads directory exists on startup
if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

// Configure CORS for the Next.js frontend
app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Static serving for uploaded ticket attachments
app.use('/uploads', express.static(env.uploadDir));

// Live health check with PostgreSQL connectivity probe
app.get('/api/v1/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    return res.status(200).json({
      status: 'ok',
      service: 'helpdesk-pro-api',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      status: 'degraded',
      service: 'helpdesk-pro-api',
      database: 'disconnected',
      error: 'DatabaseUnavailable',
      message: 'Unable to reach PostgreSQL database.',
    });
  }
});

// Mount API v1 modules
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/tickets', ticketsRoutes);
app.use('/api/v1/tickets', messagesRoutes);
app.use('/api/v1/tickets', ticketAttachmentsRouter);
app.use('/api/v1/attachments', attachmentsRouter);
app.use('/api/v1/metrics', metricsRoutes);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
