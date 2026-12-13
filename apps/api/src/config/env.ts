import { config as loadDotenv } from 'dotenv'
import path from 'path'
import { z } from 'zod'

// .env à la racine du monorepo (ou dans apps/api). Les variables déjà définies gagnent.
loadDotenv({ path: path.resolve(process.cwd(), '../../.env') })
loadDotenv({ path: path.resolve(process.cwd(), '.env') })

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL est requise (connexion du rôle wassel_app)'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET doit faire au moins 32 caractères'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(60).default(7),
  LLM_API_KEY: z.string().optional(),
  LLM_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
})

export type Env = z.infer<typeof schema>

function load(): Env {
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Configuration invalide :\n${issues}\nCopiez .env.example vers .env puis complétez-le.`)
  }
  return parsed.data
}

export const env: Env = load()
export const isProd = env.NODE_ENV === 'production'
