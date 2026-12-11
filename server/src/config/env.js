import { z } from 'zod';

const environment = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/.+/),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^[1-9]\d{0,4}[smhd]$/)
    .default('1h'),
  CLIENT_URL: z
    .url()
    .refine(
      (value) => /^https?:/.test(value) && new URL(value).origin === value,
      'Use an exact HTTP origin',
    ),
});
export function readConfig(values) {
  const result = environment.safeParse(values);
  if (!result.success)
    throw new Error(
      'Invalid environment settings: ' +
        result.error.issues.map((issue) => issue.path.join('.')).join(', '),
    );
  if (
    result.data.NODE_ENV === 'production' &&
    !result.data.CLIENT_URL.startsWith('https://')
  )
    throw new Error('Production CLIENT_URL requires HTTPS');
  return result.data;
}
