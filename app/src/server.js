const { createApp } = require('./app');
const { createRepository } = require('./repository');

const port = Number(process.env.PORT) || 3000;
const repo = createRepository();
const app = createApp(repo);

const server = app.listen(port, () => {
  console.log(
    JSON.stringify({
      level: 'info',
      msg: 'shopnow-api started',
      port,
      version: process.env.APP_VERSION || 'dev',
      storage: process.env.DATABASE_URL ? 'postgres' : 'memory',
    }),
  );
});

// Graceful shutdown: Kubernetes sends SIGTERM before killing a pod during rollouts
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    console.log(JSON.stringify({ level: 'info', msg: `received ${signal}, shutting down` }));
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  });
}
