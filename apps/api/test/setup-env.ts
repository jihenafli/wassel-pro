// Load the root .env before defining test database URLs.
const path = require('path')
require('dotenv').config({
  path: path.resolve(__dirname, '../../../.env'),
})

process.env.NODE_ENV = 'test'

const adminSource =
  process.env.TEST_DATABASE_ADMIN_URL || process.env.DATABASE_ADMIN_URL

const appSource =
  process.env.TEST_DATABASE_URL || process.env.DATABASE_URL

if (!adminSource || !appSource) {
  throw new Error('DATABASE_ADMIN_URL ou DATABASE_URL manquante dans .env')
}

const adminUrl = new URL(adminSource)
const appUrl = new URL(appSource)

// Optional explicit host override; preserve the configured PostgreSQL port.
if (process.env.TEST_DB_HOST) {
  adminUrl.hostname = process.env.TEST_DB_HOST
  appUrl.hostname = process.env.TEST_DB_HOST
}

adminUrl.pathname = '/wassel_pro_test'
appUrl.pathname = '/wassel_pro_test'

process.env.DATABASE_ADMIN_URL = adminUrl.toString()
process.env.DATABASE_URL = appUrl.toString()
process.env.APP_DB_PASSWORD = 'wassel_app_password'
process.env.SESSION_SECRET = 'test_secret_test_secret_test_secret_123456'
