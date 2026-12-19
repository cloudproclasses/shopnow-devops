const client = require('prom-client');

const register = new client.Registry();
register.setDefaultLabels({ app: 'shopnow-api' });
client.collectDefaultMetrics({ register });

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [register],
});

const ordersCreated = new client.Counter({
  name: 'shopnow_orders_created_total',
  help: 'Number of orders placed (a business metric)',
  registers: [register],
});

function metricsMiddleware(req, res, next) {
  if (req.path === '/metrics') return next();
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    // Use the matched route pattern (/api/products/:id) to keep label cardinality low
    // (originalUrl, because req.path is rewritten inside mounted middleware such as app.use('/api'))
    const route = req.route
      ? req.baseUrl + req.route.path
      : req.originalUrl.startsWith('/api')
        ? '/api/unmatched'
        : 'static';
    const labels = { method: req.method, route, status: String(res.statusCode) };
    httpRequests.inc(labels);
    end(labels);
  });
  next();
}

module.exports = { register, metricsMiddleware, ordersCreated };
