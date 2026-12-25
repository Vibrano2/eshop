import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initDatabase } from './db.js';

import productsRouter from './routes/products.js';
import ordersRouter from './routes/orders.js';
import loyaltyRouter from './routes/loyalty.js';
import promoRouter from './routes/promo.js';
import newsletterRouter from './routes/newsletter.js';
import authRouter from './routes/auth.js';
import adminRouter from './routes/admin.js';
import paymentRouter from './routes/payment.js';
import reviewsRouter, { seedInitialReviews } from './routes/reviews.js';
import accountRouter from './routes/account.js';
import alertsRouter from './routes/alerts.js';
import clientErrorsRouter from './routes/clientErrors.js';
import { syncCatalog } from './services/catalogSync.js';
import { getLegalIdentity } from './services/legal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.resolve(__dirname, '../dist');

// Load environment variables from .env if present
try {
  if (typeof process.loadEnvFile === 'function') {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  }
} catch (envErr) {
  // Silent catch if .env is missing or already defined in environment
}

import { securityHeaders } from './middleware/securityHeaders.js';
import { generalApiRateLimiter } from './middleware/rateLimiter.js';

const app = express();
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Trust proxy: only when explicitly configured via TRUST_PROXY.
// Unset/'false' -> false (X-Forwarded-For ignored), 'true' -> true,
// a number -> that many proxy hops, otherwise a comma-separated list
// of trusted addresses/subnets (or a single value such as 'loopback').
function parseTrustProxy(value) {
  if (value === undefined || value === null) return false;
  const trimmed = String(value).trim();
  if (!trimmed || trimmed.toLowerCase() === 'false') return false;
  if (trimmed.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const list = trimmed.split(',').map((part) => part.trim()).filter(Boolean);
  return list.length > 1 ? list : list[0];
}
app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
app.disable('x-powered-by');

// Security Headers
app.use(securityHeaders);

// CORS: strict allowlist from CLIENT_URL (comma-separated). Localhost
// origins are additionally allowed outside production only. A '*'
// entry is ignored — credentials are never combined with a wildcard.
// Disallowed origins get no Access-Control-Allow-Origin header.
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter((u) => u && u !== '*');

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
        return callback(null, true);
      }
      if (NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
  })
);

// Body parser with 1MB safety limit and rawBody capture for webhook signature verification
app.use(
  express.json({
    limit: '1mb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    }
  })
);

// General rate limiter for /api routes
app.use('/api', generalApiRateLimiter);

// Initialize SQLite database and sync authoritative catalog
initDatabase();
syncCatalog();
seedInitialReviews();

// Health check: minimal, no environment/memory details leaked.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
});

// Public legal identity (from LEGAL_* / RETURNS_* env; nulls and
// configured:false until the real registered entity is configured).
app.get('/api/legal', (req, res) => {
  res.json(getLegalIdentity());
});

// Mount API Routes
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/payment', paymentRouter);
app.use('/api/products', productsRouter);
app.use('/api/products', reviewsRouter);
app.use('/api', reviewsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/loyalty', loyaltyRouter);
app.use('/api/promo', promoRouter);
app.use('/api/newsletter', newsletterRouter);
app.use('/api/account', accountRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/client-errors', clientErrorsRouter);

// 404 Handler for undefined /api routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint API introuvable' });
});

// Serve compiled Vite production frontend if dist exists
if (fs.existsSync(distPath)) {
  console.log(`📦 Serving static frontend from: ${distPath}`);
  app.use(express.static(distPath, {
    setHeaders: (res, filePath) => {
      if (/\/assets\//.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (/\.(?:png|jpe?g|webp|svg|ico)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=2592000');
      } else if (/\.(?:html|webmanifest)$/i.test(filePath) || filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  }));

  // SPA fallback for page routes only: missing asset files 404 honestly
  // instead of returning index.html with a 200.
  app.use((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(404).json({ success: false, error: 'Introuvable' });
    }
    if (/\.[a-z0-9]{2,5}$/i.test(req.path)) {
      return res.status(404).type('text/plain').send('Not found');
    }
    return res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ success: false, error: 'Erreur interne du serveur' });
});

const isMainModule = process.argv[1] && (
  process.argv[1].endsWith('server/index.js') ||
  process.argv[1].endsWith('server\\index.js')
);

let server = null;
if (isMainModule) {
  server = app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`🚀 eshopstore.shop unified server running on port ${PORT}`);
    console.log(`   Environment:  ${NODE_ENV}`);
    console.log(`   Health check: http://localhost:${PORT}/api/health`);
    console.log(`   API routes:   http://localhost:${PORT}/api/products`);
    if (fs.existsSync(distPath)) {
      console.log(`   Frontend SPA: http://localhost:${PORT}/ (serving dist)`);
    }
    console.log(`====================================================`);
  });

  // Graceful shutdown handling
  const gracefulShutdown = (signal) => {
    console.log(`\n🛑 Received ${signal}. Closing HTTP server gracefully...`);
    server.close(() => {
      console.log('✅ HTTP server closed cleanly. Database connections safely released.');
      process.exit(0);
    });
    setTimeout(() => {
      console.error('⚠️ Forcefully terminating server after timeout');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

export default app;
