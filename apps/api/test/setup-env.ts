// Base de test dédiée : jamais la base de développement.
const host = process.env.TEST_DB_HOST ?? 'localhost'
process.env.NODE_ENV = 'test'
process.env.DATABASE_ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL ?? `postgresql://wassel:wassel_password@${host}:5432/wassel_pro_test`
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? `postgresql://wassel_app:wassel_app_password@${host}:5432/wassel_pro_test`
process.env.APP_DB_PASSWORD = 'wassel_app_password'
process.env.SESSION_SECRET = 'test_secret_test_secret_test_secret_123456'
