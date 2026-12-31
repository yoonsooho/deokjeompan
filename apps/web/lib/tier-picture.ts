import type { CupEntry } from '../components/cup-game';
import { itemLabel, tierColors, tierName, type Tier } from './tier';
import { firstLetter } from './worldcup';

/** 티어표를 그림(PNG) 한 장으로 그린다. 사진 몇 장을 못 받아도 이름 첫 글자로 그린다. */

const width = 1080;
const margin = 36;
const labelWidth = 168;
const cell = { width: 118, image: 140, name: 48, gap: 9 };
const perLine = Math.floor((width - margin * 2 - labelWidth - 12) / (cell.width + cell.gap));
const lineHeight = cell.image + cell.name + 12;
const [ink, display, plain] = ['#2a2350', 'Jua, sans-serif', '"Noto Sans KR Variable", sans-serif'];

/** 다른 사이트의 그림은 브라우저가 파일로 만들지 못하게 막는다. 우리 주소를 거쳐 받는다. */
const ownAddress = (src: string) => src.startsWith('/') ? src : `/_next/image?${new URLSearchParams({ url: src, w: '256', q: '75' })}`;

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    const timer = setTimeout(() => resolve(null), 10_000);
    const done = (result: HTMLImageElement | null) => { clearTimeout(timer); resolve(result); };
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = ownAddress(src);
  });
}

/** 글자마다 줄을 바꾼다. 다 못 넣으면 …으로 줄인다. */
function wrap(context: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const result = [''];
  for (const letter of Array.from(text)) {
    const last = result.length - 1;
    if (!result[last] || context.measureText(result[last] + letter).width <= max) result[last] += letter;
    else if (result.length < lines) result.push(letter.trim());
    else {
      let short = result[last];
      while (short && context.measureText(`${short}…`).width > max) short = Array.from(short).slice(0, -1).join('');
      result[last] = `${short}…`;
      break;
    }
  }
  return result;
}

export async function drawTiers({ title, tiers, entries, spoiler }: { title: string; tiers: Tier[]; entries: CupEntry[]; spoiler: boolean }): Promise<Blob> {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const placed = tiers.flatMap(({ items }) => items).map((id) => byId.get(id)!);
  const labels = tiers.map(tierName);
  const words = `${title}스포일러있음덕점판…0123456789번${labels.join('')}${placed.map(({ name }) => name).join('')}`;
  const [pictures] = await Promise.all([
    Promise.all(placed.map(async ({ id, image }) => [id, image && await load(image)] as const)).then((loaded) => new Map(loaded)),
    // 글꼴을 못 받아도 기본 글꼴로 그린다.
    Promise.all([document.fonts.load('40px Jua', words), document.fonts.load('600 20px "Noto Sans KR Variable"', words)]).catch(() => []),
  ]);

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('그릴 수 없다');
  context.font = `52px ${display}`;
  const heading = wrap(context, title, width - margin * 2, 2);
  const top = margin + heading.length * 62 + (spoiler ? 44 : 0) + 16;
  const heights = tiers.map(({ items }) => Math.max(1, Math.ceil(items.length / perLine)) * lineHeight + 12);
  canvas.width = width;
  canvas.height = top + heights.reduce((sum, height) => sum + height + 8, 0) + 76;

  context.fillStyle = '#e9f7ff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.fillStyle = ink;
  context.font = `52px ${display}`;
  heading.forEach((line, index) => context.fillText(line, width / 2, margin + 31 + index * 62));
  if (spoiler) {
    context.font = `28px ${display}`;
    context.fillText('스포일러 있음', width / 2, margin + heading.length * 62 + 20);
  }

  let y = top;
  tiers.forEach((tier, index) => {
    const height = heights[index];
    context.fillStyle = '#fff';
    context.fillRect(margin, y, width - margin * 2, height);
    context.fillStyle = tierColors[tier.color].value;
    context.fillRect(margin, y, labelWidth, height);
    context.strokeStyle = ink;
    context.lineWidth = 4;
    context.strokeRect(margin, y, width - margin * 2, height);
    context.fillStyle = ink;
    const size = Array.from(labels[index]).length > 2 ? 34 : 72;
    context.font = `${size}px ${display}`;
    const label = wrap(context, labels[index], labelWidth - 20, 4);
    label.forEach((line, at) => context.fillText(line, margin + labelWidth / 2, y + height / 2 + (at - (label.length - 1) / 2) * size * 1.15));

    tier.items.forEach((id, at) => {
      const { name } = byId.get(id)!;
      const x = margin + labelWidth + 12 + (at % perLine) * (cell.width + cell.gap);
      const from = y + 12 + Math.floor(at / perLine) * lineHeight;
      context.save();
      context.beginPath();
      context.roundRect(x, from, cell.width, cell.image, 14);
      context.clip();
      context.fillStyle = '#cdeeff';
      context.fillRect(x, from, cell.width, cell.image);
      const picture = pictures.get(id);
      if (picture) {
        // 회원 사진은 얼굴이 잘리지 않게 전체를, AniList 그림은 칸을 채워서 그린다.
        const fit = byId.get(id)!.image!.startsWith('/') ? Math.min : Math.max;
        const scale = fit(cell.width / picture.naturalWidth, cell.image / picture.naturalHeight);
        const [w, h] = [picture.naturalWidth * scale, picture.naturalHeight * scale];
        context.drawImage(picture, x + (cell.width - w) / 2, from + (cell.image - h) / 2, w, h);
      } else {
        context.fillStyle = ink;
        context.font = `64px ${display}`;
        context.fillText(firstLetter(itemLabel(name, entries.findIndex((entry) => entry.id === id))), x + cell.width / 2, from + cell.image / 2);
      }
      context.restore();
      context.fillStyle = ink;
      context.font = `600 19px ${plain}`;
      if (name) wrap(context, name, cell.width, 2).forEach((line, row) => context.fillText(line, x + cell.width / 2, from + cell.image + 15 + row * 23));
    });
    y += height + 8;
  });
  context.fillStyle = ink;
  context.font = `32px ${display}`;
  context.fillText('덕점판', width / 2, y + 34);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('그림이 비었다')), 'image/png'));
}
