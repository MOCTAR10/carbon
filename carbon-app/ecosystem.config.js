// PM2 process configuration for Hyra Carbone (Next.js production).
//
// Deployed to /var/www/carbontrack/ecosystem.config.js by scripts/deploy/deploy.sh.
// The app binds to 127.0.0.1 only: nginx is the public entry point.
//
// Fork mode (1 process) keeps the in-memory rate limiter authoritative.
// To scale later: exec_mode 'cluster', instances >= 2, and move rate limiting to nginx/Redis.
const APP_ROOT = process.env.APP_ROOT || '/var/www/carbontrack'

module.exports = {
  apps: [
    {
      name: 'carbontrack',
      cwd: `${APP_ROOT}/current`,
      script: 'node_modules/next/dist/bin/next',
      args: `start -p ${process.env.PORT || 3000} -H 127.0.0.1`,

      autorestart: true,
      max_restarts: 10,
      min_uptime: '15s',
      restart_delay: 3000,
      kill_timeout: 5000,
      max_memory_restart: '900M',

      exec_mode: 'fork',
      instances: 1,

      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      out_file: '/var/log/pm2/carbontrack-out.log',
      error_file: '/var/log/pm2/carbontrack-error.log',
      merge_logs: true,
      watch: false,

      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: process.env.PORT || 3000,
        NODE_OPTIONS: '--max-old-space-size=896',
        // Injected by the deploy script so /api/health can prove which release is live.
        APP_COMMIT: process.env.APP_COMMIT || 'unknown',
      },
    },
  ],
}
