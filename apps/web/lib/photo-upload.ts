import { fitSize } from './worldcup-draft';

/** 브라우저에서 사진을 줄여 우리 웹 서버의 /worldcup-photos로 보낸다. API를 직접 부르지 않는다. */

export const maxPhotoBytes = 1024 * 1024;

export type UploadResult = { id: string } | { message: string; /** 다시 로그인해야 하면 true */ login: boolean };

/** 긴 쪽을 800px 이하 JPEG로 줄인다. 열 수 없는 사진이면 null */
async function shrink(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { width, height } = fitSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    const context = canvas.getContext('2d');
    if (!context) return null;
    // JPEG에는 투명한 곳이 없어서, 칠하지 않으면 검게 나온다.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    for (const quality of [0.85, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= maxPhotoBytes) return blob;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadPhoto(file: File): Promise<UploadResult> {
  const photo = await shrink(file);
  if (!photo) return { message: '이 사진은 열 수 없어요. 화면을 캡처해서 올려 보세요.', login: false };
  try {
    const response = await fetch('/worldcup-photos', { method: 'POST', body: photo, signal: AbortSignal.timeout(60_000) });
    const body = await response.json().catch(() => null) as { id?: string; message?: string } | null;
    if (response.ok && body?.id) return { id: body.id };
    return { message: body?.message ?? '사진을 올리지 못했어요.', login: response.status === 401 };
  } catch {
    return { message: '사진을 올리지 못했어요. 인터넷 연결을 확인해 주세요.', login: false };
  }
}
