import { AwsClient } from 'aws4fetch';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

// Private file storage. Files are never public: every read goes through a short-lived signed URL.
export type Store = {
  put(key: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  remove(keys: string[]): Promise<void>;
  url(key: string): Promise<string>;
};

const TTL = 600; // seconds a read URL stays valid

function r2(account: string, bucket: string, accessKeyId: string, secretAccessKey: string): Store {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
  const base = `https://${account}.r2.cloudflarestorage.com/${bucket}/`;
  return {
    async put(key, bytes) {
      const res = await client.fetch(base + key, { method: 'PUT', body: bytes, headers: { 'content-type': 'image/jpeg' } });
      if (!res.ok) throw new Error(`r2 put ${res.status}`);
    },
    async remove(keys) {
      await Promise.all(keys.map((k) => client.fetch(base + k, { method: 'DELETE' })));
    },
    async url(key) {
      return (await client.sign(new Request(`${base}${key}?X-Amz-Expires=${TTL}`), { aws: { signQuery: true } })).url;
    },
  };
}

// Dev and tests only: files in memory, read through /api/photos/file/:key with an HMAC-signed expiry.
export const memoryFiles = new Map<string, Uint8Array<ArrayBuffer>>();
const secret = randomUUID();
const sign = (key: string, exp: number) => createHmac('sha256', secret).update(`${key}:${exp}`).digest('hex');
export function memoryRead(key: string, exp: number, sig: string) {
  const good = Buffer.from(sign(key, exp));
  const ok = exp > Date.now() / 1000 && sig.length === good.length && timingSafeEqual(Buffer.from(sig), good);
  return ok ? memoryFiles.get(key) : undefined;
}
const memory: Store = {
  async put(key, bytes) {
    memoryFiles.set(key, bytes);
  },
  async remove(keys) {
    keys.forEach((k) => memoryFiles.delete(k));
  },
  async url(key) {
    const exp = Math.floor(Date.now() / 1000) + TTL;
    return `${process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'}/api/photos/file/${key}?exp=${exp}&sig=${sign(key, exp)}`;
  },
};

// R2 when its keys are set; memory outside production; none in production without keys (uploads are refused).
export function storeFromEnv(env = process.env): Store | null {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = env;
  if (R2_ACCOUNT_ID && R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) return r2(R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY);
  return env.NODE_ENV === 'production' ? null : memory;
}
