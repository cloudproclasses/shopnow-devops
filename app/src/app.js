const express = require('express');
const path = require('path');
const { register, metricsMiddleware, ordersCreated } = require('./metrics');

function createApp(repo, opts = {}) {
  const app = express();
  const version = process.env.APP_VERSION || 'dev';
  const chaosEnabled = opts.chaosEnabled ?? process.env.CHAOS_ENABLED === 'true';
  // A fraction of API calls that fail on purpose, set from config (a ConfigMap in Kubernetes).
  // Lets you demo "a bad config change broke production" entirely through Git.
  const failureRate = Math.min(Math.max(Number(opts.failureRate ?? process.env.CHAOS_FAILURE_RATE ?? 0) || 0, 0), 1);
  const hostname = require('os').hostname();
  let chaosMode = false;

  // Every response says which pod/container served it (the ops page uses this to show load balancing)
  app.use((_req, res, next) => {
    res.set('X-Served-By', hostname);
    next();
  });
  app.use(express.json());
  app.use(metricsMiddleware);
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // ---- Health checks (used by Docker, Kubernetes liveness/readiness probes) ----
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));

  app.get('/readyz', async (_req, res) => {
    try {
      await repo.ping();
      res.json({ status: 'ready' });
    } catch (err) {
      res.status(503).json({ status: 'not-ready', error: err.message });
    }
  });

  // ---- Prometheus metrics ----
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  });

  // ---- Version info: shows which build is running (great for demoing a rollout) ----
  app.get('/api/info', (_req, res) => {
    res.json({
      app: 'shopnow-api',
      version,
      hostname,
      environment: process.env.APP_ENV || 'local',
      chaosMode,
      failureRate,
    });
  });

  // Chaos middleware: the chaos switch fails half of the API calls, CHAOS_FAILURE_RATE fails that
  // fraction -> error rate climbs on Grafana and the HighErrorRate alert fires
  app.use('/api', (req, res, next) => {
    const rate = chaosMode ? Math.max(0.5, failureRate) : failureRate;
    if (rate > 0 && !req.path.startsWith('/chaos') && Math.random() < rate) {
      return res.status(500).json({ error: 'simulated failure (chaos mode)' });
    }
    next();
  });

  // ---- Business API ----
  app.get('/api/products', async (_req, res, next) => {
    try {
      res.json(await repo.listProducts());
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products/:id', async (req, res, next) => {
    try {
      const product = await repo.getProduct(Number(req.params.id));
      if (!product) return res.status(404).json({ error: 'product not found' });
      res.json(product);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders', async (req, res, next) => {
    try {
      const { productId, quantity } = req.body || {};
      if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ error: 'productId and quantity (>=1) must be integers' });
      }
      const product = await repo.getProduct(productId);
      if (!product) return res.status(404).json({ error: 'product not found' });
      if (product.stock < quantity) return res.status(409).json({ error: 'insufficient stock' });

      const order = await repo.createOrder(productId, quantity, product.price * quantity);
      ordersCreated.inc();
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders', async (_req, res, next) => {
    try {
      res.json(await repo.listOrders());
    } catch (err) {
      next(err);
    }
  });

  // ---- Chaos switch (only when CHAOS_ENABLED=true) ----
  app.post('/api/chaos/:state', (req, res) => {
    if (!chaosEnabled) return res.status(403).json({ error: 'chaos endpoint disabled' });
    chaosMode = req.params.state === 'on';
    res.json({ chaosMode });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(JSON.stringify({ level: 'error', msg: err.message, stack: err.stack }));
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

module.exports = { createApp };
