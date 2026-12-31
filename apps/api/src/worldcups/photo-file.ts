import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';

/** 저장하는 사진은 이보다 작다. */
const maxStored = 80 * 1024;
/** 풀었을 때의 점 개수. 파일은 작아도 풀면 메모리를 다 쓰는 사진을 막는다. 휴대폰 사진(1,200만)은 된다. */
const maxPixels = 16_000_000;
/** 앞의 것으로 만들어 보고, 크면 다음으로 */
const attempts = [[480, 80], [480, 60], [480, 40], [480, 20], [320, 20], [160, 20]] as const;

// 작은 서버에서 메모리를 아낀다.
sharp.cache(false);
sharp.concurrency(1);

/** sharp는 SVG 같은 것도 열 수 있으므로, 받기로 한 세 가지인지 파일의 첫 부분으로 먼저 본다. */
function isPhoto(file: Buffer) {
  return file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    || file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    || (file.toString('latin1', 0, 4) === 'RIFF' && file.toString('latin1', 8, 12) === 'WEBP');
}

let last: Promise<unknown> = Promise.resolve();

/** 긴 쪽 480px, 80KB 아래의 WebP로 다시 만든다. 여러 장이 와도 한 번에 한 장씩 한다. */
export function toStoredPhoto(file: Buffer): Promise<Buffer> {
  const result = last.then(() => convert(file));
  last = result.catch(() => undefined);
  return result;
}

async function convert(file: Buffer): Promise<Buffer> {
  const broken = new BadRequestException('이 사진은 열 수 없어요. 화면을 캡처해서 올려 보세요.');
  if (!isPhoto(file)) throw broken;
  // 움직이는 사진은 첫 장면만 읽고, 찍은 위치 같은 정보는 옮기지 않는 것이 sharp의 기본이다.
  const options = { limitInputPixels: maxPixels, failOn: 'error' } as const;
  try {
    const { width, height } = await sharp(file, { ...options, limitInputPixels: false }).metadata();
    if (width * height > maxPixels) throw new PayloadTooLargeException('사진의 가로세로가 너무 커요. 줄여서 올려 주세요.');
    // 휴대폰 사진은 돌려 놓은 방향이 정보에만 적혀 있으니, 정보를 지우기 전에 실제로 돌린다.
    const { data, info } = await sharp(file, options).autoOrient().resize(480, 480, { fit: 'inside', withoutEnlargement: true })
      .timeout({ seconds: 10 }).raw().toBuffer({ resolveWithObject: true });
    const raw = { width: info.width, height: info.height, channels: info.channels };
    for (const [side, quality] of attempts) {
      const photo = await sharp(data, { raw }).resize(side, side, { fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
      if (photo.length < maxStored) return photo;
    }
  } catch (error) {
    if (error instanceof PayloadTooLargeException) throw error;
  }
  throw broken;
}
