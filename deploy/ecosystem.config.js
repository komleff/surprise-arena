// PM2 конфигурация Surprise Arena
// Один процесс: MetaServer (Express) + MatchServer (Colyseus) в общем процессе
// Общий in-memory кэш для DuelCoordinator (Architecture 4.2, без Redis)

module.exports = {
  apps: [
    {
      name: 'surprise-arena',
      script: './server/dist/server/src/meta/server.js',
      cwd: '/opt/surprise-arena',
      instances: 1,
      max_memory_restart: '512M',
      error_file: '/var/log/surprise-arena/error.log',
      out_file: '/var/log/surprise-arena/out.log',
      merge_logs: true,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
}
