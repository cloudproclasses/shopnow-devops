const { Pool } = require('pg');

const SEED = [
  { id: 1, name: 'Mechanical Keyboard', price: 79.0, stock: 25 },
  { id: 2, name: 'Wireless Mouse', price: 25.5, stock: 100 },
  { id: 3, name: '27" 4K Monitor', price: 329.99, stock: 8 },
  { id: 4, name: 'USB-C Dock', price: 59.0, stock: 40 },
];

/** In-memory store: used by unit tests and when no DATABASE_URL is set. */
class MemoryRepository {
  constructor() {
    this.products = SEED.map((p) => ({ ...p }));
    this.orders = [];
  }
  async ping() {}
  async listProducts() {
    return this.products;
  }
  async getProduct(id) {
    return this.products.find((p) => p.id === id) || null;
  }
  async createOrder(productId, quantity, total) {
    const product = await this.getProduct(productId);
    product.stock -= quantity;
    const order = { id: this.orders.length + 1, productId, quantity, total, createdAt: new Date().toISOString() };
    this.orders.push(order);
    return order;
  }
  async listOrders() {
    return this.orders;
  }
}

/** PostgreSQL store: used in docker-compose, Kubernetes and AWS (RDS). */
class PostgresRepository {
  constructor(connectionString) {
    this.pool = new Pool({ connectionString, max: 10 });
  }
  async ping() {
    await this.pool.query('SELECT 1');
  }
  async listProducts() {
    const { rows } = await this.pool.query('SELECT id, name, price::float AS price, stock FROM products ORDER BY id');
    return rows;
  }
  async getProduct(id) {
    const { rows } = await this.pool.query('SELECT id, name, price::float AS price, stock FROM products WHERE id = $1', [id]);
    return rows[0] || null;
  }
  async createOrder(productId, quantity, total) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [quantity, productId]);
      const { rows } = await client.query(
        `INSERT INTO orders (product_id, quantity, total) VALUES ($1, $2, $3)
         RETURNING id, product_id AS "productId", quantity, total::float AS total, created_at AS "createdAt"`,
        [productId, quantity, total],
      );
      await client.query('COMMIT');
      return rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  async listOrders() {
    const { rows } = await this.pool.query(
      `SELECT id, product_id AS "productId", quantity, total::float AS total, created_at AS "createdAt"
       FROM orders ORDER BY id DESC LIMIT 50`,
    );
    return rows;
  }
}

function createRepository() {
  return process.env.DATABASE_URL ? new PostgresRepository(process.env.DATABASE_URL) : new MemoryRepository();
}

module.exports = { createRepository, MemoryRepository, PostgresRepository };
