import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/environment';
import prisma from './config/prisma';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';

// Module Routers
import { authRouter } from './modules/auth/auth.controller';
import { invitationsRouter } from './modules/invitations/invitations.controller';
import { buildingsRouter } from './modules/buildings/buildings.controller';
import { flatsRouter } from './modules/flats/flats.controller';
import { attendanceRouter } from './modules/attendance/attendance.controller';
import { paymentsRouter } from './modules/payments/payments.controller';
import { visitorsRouter } from './modules/visitors/visitors.controller';
import { deliveriesRouter } from './modules/deliveries/deliveries.controller';
import { payrollRouter } from './modules/payroll/payroll.controller';
import { issuesRouter } from './modules/issues/issues.controller';
import { noticesRouter } from './modules/notices/notices.controller';
import { bookingsRouter } from './modules/bookings/bookings.controller';
import { aiRouter } from './modules/ai/ai.controller';
import { notificationsRouter } from './modules/notifications/notifications.controller';
import { searchRouter } from './modules/search/search.controller';
import { healthRouter } from './modules/health/health.controller';

const app: Application = express();

const allowedOrigins = config.frontendUrl
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// Security & Parsing Middleware
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, Postman)
      if (!origin) return callback(null, true);
      const normalizedOrigin = origin.replace(/\/+$/, '');
      if (
        allowedOrigins.includes(normalizedOrigin) ||
        normalizedOrigin.startsWith('http://localhost:') ||
        normalizedOrigin.startsWith('http://127.0.0.1:')
      ) {
        return callback(null, true);
      }
      return callback(new Error('Blocked by CORS policy'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

if (config.nodeEnv === 'development') {
  app.use(morgan('dev'));
}

// System Health & Telemetry Endpoints
app.use('/health', healthRouter);
app.use('/api/health', healthRouter);

// Mount API Modules
app.use('/api/auth', authRouter);
app.use('/api/invitations', invitationsRouter);
app.use('/api/buildings', buildingsRouter);
app.use('/api/flats', flatsRouter);
app.use('/api/attendance', attendanceRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/visitors', visitorsRouter);
app.use('/api/deliveries', deliveriesRouter);
app.use('/api/payroll', payrollRouter);
app.use('/api/issues', issuesRouter);
app.use('/api/notices', noticesRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/search', searchRouter);

// 404 Route Handler
app.use(notFoundHandler);

// Global Error Handler
app.use(errorHandler);

export default app;
