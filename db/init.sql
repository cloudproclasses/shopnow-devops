-- Schema + seed data. In AWS this runs once against RDS (via a migration job).
CREATE TABLE IF NOT EXISTS products (
  id     SERIAL PRIMARY KEY,
  name   TEXT NOT NULL,
  price  NUMERIC(10, 2) NOT NULL,
  stock  INTEGER NOT NULL CHECK (stock >= 0)
);

CREATE TABLE IF NOT EXISTS orders (
  id          SERIAL PRIMARY KEY,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  total       NUMERIC(10, 2) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO products (name, price, stock) VALUES
  ('Mechanical Keyboard', 79.00, 25),
  ('Wireless Mouse', 25.50, 100),
  ('27" 4K Monitor', 329.99, 8),
  ('USB-C Dock', 59.00, 40)
ON CONFLICT DO NOTHING;
