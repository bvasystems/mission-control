module.exports = {
  apps: [
    {
      name: "mission-control",
      script: "npm",
      args: "start",
      cwd: "/root/.openclaw/workspace/mission-control",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      watch: false,
      autorestart: true,
      max_restarts: 5,
      restart_delay: 3000,
    },
  ],
};
