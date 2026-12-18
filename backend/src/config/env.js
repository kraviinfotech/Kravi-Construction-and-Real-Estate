export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/kravi_build',
  mongoDatabase: process.env.MONGODB_DATABASE || (process.env.NODE_ENV === 'production' ? undefined : 'construction'),
  accessSecret: process.env.JWT_ACCESS_SECRET,
  refreshSecret: process.env.JWT_REFRESH_SECRET,
  accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((v) => v.trim()),
  appUrl: process.env.APP_URL || 'http://localhost:5173',
};
