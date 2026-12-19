const request = require('supertest');
const { createApp } = require('../src/app');
const { MemoryRepository } = require('../src/repository');

describe('ShopNow API', () => {
  let app;

  beforeEach(() => {
    app = createApp(new MemoryRepository(), { chaosEnabled: true });
  });

  test('GET /healthz returns ok', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('GET /readyz returns ready', async () => {
    const res = await request(app).get('/readyz');
    expect(res.status).toBe(200);
  });

  test('GET /api/products lists the catalog', async () => {
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
  });

  test('GET /api/products/:id returns 404 for unknown product', async () => {
    const res = await request(app).get('/api/products/999');
    expect(res.status).toBe(404);
  });

  test('POST /api/orders creates an order and reduces stock', async () => {
    const res = await request(app).post('/api/orders').send({ productId: 1, quantity: 2 });
    expect(res.status).toBe(201);
    expect(res.body.total).toBe(158);

    const product = await request(app).get('/api/products/1');
    expect(product.body.stock).toBe(23);
  });

  test('POST /api/orders rejects bad input', async () => {
    const res = await request(app).post('/api/orders').send({ productId: 'abc', quantity: 0 });
    expect(res.status).toBe(400);
  });

  test('POST /api/orders rejects when stock is insufficient', async () => {
    const res = await request(app).post('/api/orders').send({ productId: 3, quantity: 1000 });
    expect(res.status).toBe(409);
  });

  test('GET /metrics exposes Prometheus metrics', async () => {
    await request(app).get('/api/products');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_requests_total');
  });

  test('chaos mode can be toggled', async () => {
    const res = await request(app).post('/api/chaos/on');
    expect(res.body.chaosMode).toBe(true);
  });

  test('CHAOS_FAILURE_RATE from config fails API calls', async () => {
    const broken = createApp(new MemoryRepository(), { failureRate: 1 });
    const res = await request(broken).get('/api/products');
    expect(res.status).toBe(500);
    const info = await request(broken).get('/api/info');
    expect(info.body.failureRate).toBe(1);
  });

  test('responses say which pod served them', async () => {
    const res = await request(app).get('/api/products');
    expect(res.headers['x-served-by']).toBeTruthy();
  });

  test('chaos failures are counted under an /api route so alerts fire', async () => {
    await request(app).post('/api/chaos/on');
    for (let i = 0; i < 30; i++) await request(app).get('/api/products');
    const res = await request(app).get('/metrics');
    expect(res.text).toMatch(/http_requests_total\{[^}]*route="\/api[^"]*",status="500"/);
  });
});
