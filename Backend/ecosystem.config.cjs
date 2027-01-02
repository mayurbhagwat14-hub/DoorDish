/**
 * PM2 ecosystem for DoorDish API + BullMQ workers.
 *
 * Usage:
 *   pm2 start ecosystem.config.cjs
 *   pm2 reload ecosystem.config.cjs
 *   pm2 stop ecosystem.config.cjs
 */
module.exports = {
  apps: [
    {
      name: 'doordish-api',
      script: './server.js',
      cwd: __dirname,
      // Socket.IO runs inside this process so order events reach the panels.
      // Without Redis, keep exactly one instance (sockets live in its memory).
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 5020,
        SOCKET_SEPARATE_SERVER: 'false',
      },
    },
    {
      name: 'doordish-worker-order',
      script: './src/queues/workers/order.worker.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      stop_exit_codes: [0],
      max_memory_restart: '256M',
      restart_delay: 5000,
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'doordish-worker-payment',
      script: './src/queues/workers/payment.worker.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      stop_exit_codes: [0],
      max_memory_restart: '256M',
      restart_delay: 5000,
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'doordish-worker-notification',
      script: './src/queues/workers/notification.worker.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      stop_exit_codes: [0],
      max_memory_restart: '256M',
      restart_delay: 5000,
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'doordish-worker-tracking',
      script: './src/queues/workers/tracking.worker.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      stop_exit_codes: [0],
      max_memory_restart: '256M',
      restart_delay: 5000,
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'doordish-worker-otp',
      script: './src/queues/workers/otp.worker.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      stop_exit_codes: [0],
      max_memory_restart: '256M',
      restart_delay: 5000,
      env: { NODE_ENV: 'production' },
    },
  ],
};
