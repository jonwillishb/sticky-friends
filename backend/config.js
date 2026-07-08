const path = require('node:path');

const HOST = 'localhost';
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'notes.json');

const AUTH_ISSUER_BASE_URL = (process.env.AUTH_ISSUER_BASE_URL || '').trim();
const AUTH_AUDIENCE = (process.env.AUTH_AUDIENCE || '').trim();
const AUTH_REQUIRED = (process.env.AUTH_REQUIRED || 'true').toLowerCase() !== 'false';
const AUTH_DEBUG = (process.env.AUTH_DEBUG || 'false').toLowerCase() === 'true';
const AUTH_ISSUER = AUTH_ISSUER_BASE_URL.endsWith('/')
  ? AUTH_ISSUER_BASE_URL
  : `${AUTH_ISSUER_BASE_URL}/`;

module.exports = {
  HOST,
  PORT,
  DATA_DIR,
  DATA_FILE,
  AUTH_ISSUER_BASE_URL,
  AUTH_AUDIENCE,
  AUTH_REQUIRED,
  AUTH_DEBUG,
  AUTH_ISSUER
};
