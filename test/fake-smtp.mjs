// 실제로 메일을 보내지 않고 받은 편지를 모아 두는 가짜 메일 서버. API 테스트와 E2E가 함께 쓴다.
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';
import { pathToFileURL } from 'node:url';

/** messages에는 { to, text, raw(편지 원문) }가 쌓인다. reject()가 true면 받기를 거절한다. */
export function startSmtp(port = 0, reject = () => false) {
  const messages = [];
  const server = createServer((socket) => {
    let buffer = '';
    let to = '';
    let reading = false;
    const reply = (line) => socket.write(`${line}\r\n`);
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      buffer += chunk;
      for (;;) {
        const end = buffer.indexOf(reading ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (reading ? 5 : 2));
        if (reading) {
          reading = false;
          const body = part.slice(part.indexOf('\r\n\r\n') + 4);
          messages.push({ to, text: Buffer.from(body, 'base64').toString('utf8'), raw: part });
          reply('250 OK');
        } else if (/^RCPT TO:/i.test(part)) {
          to = part.match(/<([^>]*)>/)[1];
          reply(reject() ? '550 No such user' : '250 OK');
        } else if (/^DATA/i.test(part)) {
          reading = true;
          reply('354 Go ahead');
        } else if (/^QUIT/i.test(part)) {
          reply('221 Bye');
          socket.end();
        } else reply('250 OK');
      }
    });
    reply('220 fake');
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({
    url: `smtp://127.0.0.1:${server.address().port}`, messages, close: () => server.close(),
  })));
}

// 직접 실행하면 E2E용: 4202로 메일을 받고 4203에서 받은 편지를 보여준다.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { messages } = await startSmtp(4202);
  createHttp((_, response) => response.setHeader('Content-Type', 'application/json').end(JSON.stringify(messages))).listen(4203, '127.0.0.1');
}
