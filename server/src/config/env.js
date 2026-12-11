import { z } from 'zod';

const TRUSTED_PROXY_NAMED = new Set(['loopback', 'linklocal', 'uniquelocal']);
const IPV4_OR_CIDR =
  /^(?:\d{1,3}\.){3}\d{1,3}(?:\/(?:[0-9]|[1-2][0-9]|3[0-2]))?$/;

export function parseTrustProxy(raw) {
  if (raw === undefined || raw === null || raw === '' || raw === false) {
    return false;
  }
  if (raw === true) {
    throw new Error(
      'TRUST_PROXY cannot be boolean true; specify hop count or subnet',
    );
  }
  const value = String(raw).trim();
  if (!value || value === 'false' || value === '0') return false;
  if (value === 'true') {
    throw new Error(
      'TRUST_PROXY cannot be "true"; specify hop count or subnet',
    );
  }
  if (/^[1-9]\d{0,2}$/.test(value)) {
    const hops = Number(value);
    if (hops <= 10) return hops;
  }
  const tokens = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (
    tokens.length > 0 &&
    tokens.every((t) => TRUSTED_PROXY_NAMED.has(t) || IPV4_OR_CIDR.test(t))
  ) {
    return tokens.length === 1 ? tokens[0] : tokens;
  }
  throw new Error('Invalid TRUST_PROXY setting');
}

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
  TRUST_PROXY: z.union([z.string(), z.boolean(), z.number()]).optional(),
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
  const trustProxy = parseTrustProxy(result.data.TRUST_PROXY);
  return { ...result.data, TRUST_PROXY: trustProxy };
}
