const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://helpdesk:helpdesk_dev_pass@localhost:5432/helpdesk_pro',
  jwtSecret: process.env.JWT_SECRET || 'dev_insecure_secret_change_in_env',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads'),
  maxUploadSizeBytes: Number(process.env.MAX_UPLOAD_SIZE_BYTES) || 5 * 1024 * 1024,
};

module.exports = env;
