import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

// 백업 파일의 모양: 표시(8) + salt(16) + iv(12) + tag(16) + 압축해서 암호를 건 DB
const mark = Buffer.from('DUCKBAK1');
const headerSize = mark.length + 16 + 12 + 16;
const maxSize = 500 * 1024 * 1024;

const deriveKey = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

export async function seal(database: Buffer, password: string): Promise<Buffer> {
  const [salt, iv] = [randomBytes(16), randomBytes(12)];
  const cipher = createCipheriv('aes-256-gcm', await deriveKey(password, salt, 32), iv);
  const body = Buffer.concat([cipher.update(await promisify(gzip)(database)), cipher.final()]);
  return Buffer.concat([mark, salt, iv, cipher.getAuthTag(), body]);
}

/** 백업 파일이 아니거나, 비밀번호가 다르거나, 내용이 바뀌었으면 null */
export async function unseal(file: Buffer, password: string): Promise<Buffer | null> {
  if (file.length <= headerSize || !file.subarray(0, 8).equals(mark)) return null;
  const decipher = createDecipheriv('aes-256-gcm', await deriveKey(password, file.subarray(8, 24), 32), file.subarray(24, 36));
  decipher.setAuthTag(file.subarray(36, headerSize));
  try {
    const body = Buffer.concat([decipher.update(file.subarray(headerSize)), decipher.final()]);
    return await promisify(gunzip)(body, { maxOutputLength: maxSize }) as Buffer;
  } catch {
    return null;
  }
}
