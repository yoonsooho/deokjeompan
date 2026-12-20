# HTTPS와 프록시는 어떻게 설정했나

덕점판 서버에서 HTTPS와 프록시를 어떻게 설정했는지 정리한 문서예요. 지금 쓰는 **Caddy** 설정을 먼저 보고, 같은 일을 **Nginx**로 하려면 어떻게 하는지도 비교해요.

---

## 1. 전체 그림

```text
방문자 ──HTTPS(443)──▶ [proxy: Caddy] ──HTTP──▶ [web: Next.js :3100] ──HTTP──▶ [api: NestJS :4000]
          HTTP(80) ──▶    │
                          └─ 인증서 발급·갱신, http → https 이동
```

- 바깥(인터넷)에 열린 포트는 **80과 443뿐**이고, 둘 다 proxy 컨테이너가 받아요.
- web(3100)과 api(4000)는 Docker 내부 네트워크에서만 보여요. EC2 보안 그룹에서도 열지 않았어요.
- 방문자와 Caddy 사이만 암호화(HTTPS)하고, Caddy에서 안쪽으로는 같은 서버 안이라 그냥 HTTP로 넘겨요. 이걸 **TLS 종료(TLS termination)**라고 불러요.

---

## 2. Caddy로 한 방법 (지금 설정)

관련 파일은 세 개예요.

### ① `Caddyfile` — 프록시 설정 전부

```text
{$SITE_HOST} {
    reverse_proxy web:3100
}
```

| 부분 | 뜻 |
|---|---|
| `{$SITE_HOST}` | 환경변수 `SITE_HOST` 값(예: `54-181-0-164.sslip.io`)이 들어가요. **이 이름으로 HTTPS 인증서를 자동 발급**받아요 |
| `reverse_proxy web:3100` | 받은 요청을 `web` 컨테이너의 3100번 포트로 넘겨요. `web`은 compose의 서비스 이름이고, Docker가 이 이름을 컨테이너 주소로 바꿔줘요 |

Caddy는 주소에 도메인 이름이 적혀 있으면 아래 일을 **설정 없이 알아서** 해요.
- Let's Encrypt에서 인증서 발급 (HTTP-01 챌린지, 3장 참고)
- 만료(90일) 전에 자동 갱신
- `http://`로 온 요청을 `https://`로 이동(리다이렉트)
- `X-Forwarded-For`, `X-Forwarded-Proto` 같은 "원래 요청 정보" 헤더를 붙여서 넘기기

### ② `compose.yaml`의 `proxy` 서비스

```yaml
  proxy:
    image: caddy:2-alpine          # Caddy 공식 이미지
    restart: unless-stopped        # 죽으면 다시 살림
    environment:
      SITE_HOST: ${SITE_HOST:?...} # .env의 SITE_HOST를 Caddyfile에 전달
    ports:
      - "80:80"                    # 서버의 80번 → 컨테이너 80번 (인증서 발급 확인, http→https)
      - "443:443"                  # 서버의 443번 → 컨테이너 443번 (실제 사이트)
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro   # 위 설정 파일을 읽기 전용으로 넣음
      - certificates:/data                    # 발급받은 인증서를 볼륨에 저장
    depends_on:
      - web
```

- `ports`가 있는 서비스는 **proxy뿐**이에요. 그래서 바깥에서는 proxy로만 들어올 수 있어요.
- `certificates` 볼륨이 없으면 컨테이너를 다시 만들 때마다 인증서를 새로 발급받아야 해요. 그러다 Let's Encrypt 발급 횟수 제한에 걸릴 수 있어요.

### ③ 앱 쪽: `SITE_URL`과 Secure 쿠키

```yaml
  web:
    environment:
      SITE_URL: https://${SITE_HOST}
```

```ts
// apps/web/app/login/actions.ts
secure: process.env.SITE_URL?.startsWith('https://') ?? false,
```

- 로그인 쿠키에 `Secure`를 붙여서 **HTTPS에서만 쿠키가 전송**되게 해요. 로컬 개발(`http://127.0.0.1`)에서는 꺼져요.
- 그래서 HTTPS가 없으면 로그인이 유지되지 않아요. 443을 꼭 열어야 하는 이유 중 하나예요.

---

## 3. 인증서는 어떻게 발급됐나 (공통 원리)

인증 기관은 **Let's Encrypt**예요. 무료고, ACME라는 프로토콜로 자동 발급해 줘요. Caddy와 certbot 둘 다 이 방식을 써요.

```text
① 프록시 → Let's Encrypt : "54-181-0-164.sslip.io 인증서 주세요"
② Let's Encrypt          : "진짜 주인이면 이 토큰 파일을 80번 포트에 올려봐"
③ 프록시                 : http://주소/.well-known/acme-challenge/<토큰> 에 파일을 올림
④ Let's Encrypt          : 그 주소에 접속해서 확인 → 맞으면 인증서 발급 (유효기간 90일)
```

- 이 확인 방식을 **HTTP-01 챌린지**라고 해요. 그래서 **80번 포트가 열려 있어야** 해요.
- 인증서는 **도메인 이름**에 발급돼요. IP만으로는 안 돼서 `sslip.io` 주소를 썼어요. `54-181-0-164.sslip.io`는 DNS에서 `54.181.0.164`로 연결돼요.

---

## 4. 같은 일을 Nginx로 하면

Nginx는 **인증서를 직접 받지 못해요.** 그래서 **certbot**이라는 도구가 따로 필요하고, 순서도 직접 맞춰야 해요.

### ① 폴더 구조

```text
/opt/deokjeompan/
├── compose.yaml
├── .env
└── nginx/
    └── default.conf.template
```

### ② `compose.yaml`의 proxy 부분 (Caddy 대신)

```yaml
  proxy:
    image: nginx:1.27-alpine
    restart: unless-stopped
    environment:
      SITE_HOST: ${SITE_HOST:?Set SITE_HOST}
    ports:
      - "80:80"
      - "443:443"
    volumes:
      # nginx 공식 이미지는 templates 폴더의 ${변수}를 환경변수로 바꿔서 conf.d에 넣어줘요
      - ./nginx:/etc/nginx/templates:ro
      - certbot-www:/var/www/certbot:ro      # 인증서 확인용 파일 (certbot이 씀)
      - letsencrypt:/etc/letsencrypt:ro      # 발급된 인증서 (certbot이 씀)
    depends_on:
      - web

  certbot:
    image: certbot/certbot
    volumes:
      - certbot-www:/var/www/certbot
      - letsencrypt:/etc/letsencrypt
    profiles: ["tools"]   # up -d 할 때는 안 뜨고, 필요할 때 run으로만 실행

volumes:
  database:
  certbot-www:
  letsencrypt:
```

### ③ `nginx/default.conf.template`

```nginx
# 80번: 인증서 확인 파일을 보여주고, 나머지는 https로 보낸다
server {
    listen 80;
    server_name ${SITE_HOST};

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    location / {
        return 301 https://$host$request_uri;
    }
}

# 443번: 실제 사이트
server {
    listen 443 ssl;
    http2 on;
    server_name ${SITE_HOST};

    ssl_certificate     /etc/letsencrypt/live/${SITE_HOST}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${SITE_HOST}/privkey.pem;

    location / {
        proxy_pass http://web:3100;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

- `http2 on;`은 Nginx 1.25.1부터 쓸 수 있는 문법이에요. 위 compose처럼 `nginx:1.27` 이미지를 쓰면 돼요.
- `${SITE_HOST}`처럼 **환경변수 이름**인 것만 바뀌어요. `$host`, `$scheme` 같은 Nginx 자체 변수는 그대로 남아요.
- `proxy_set_header`들은 Caddy가 자동으로 해주던 "원래 요청 정보 넘기기"를 직접 적은 거예요.

### ④ 처음 발급 (닭과 달걀 문제)

443 블록은 **인증서 파일이 있어야 Nginx가 켜져요.** 그런데 인증서를 받으려면 **Nginx가 80번에서 확인 파일을 보여줘야** 해요. 그래서 처음에는 순서를 나눠요.

1. 템플릿에서 **443 server 블록을 잠깐 지우고** 80번만 남긴 채 띄워요.
   ```bash
   sudo docker compose up -d
   ```
2. certbot으로 인증서를 받아요.
   ```bash
   sudo docker compose run --rm certbot certonly --webroot -w /var/www/certbot \
     -d 54-181-0-164.sslip.io --email 내이메일 --agree-tos --no-eff-email
   ```
3. 443 블록을 다시 넣고 Nginx를 다시 만들어요. 템플릿은 컨테이너가 시작될 때 변환되기 때문이에요.
   ```bash
   sudo docker compose up -d --force-recreate proxy
   ```

### ⑤ 갱신 (직접 걸어야 함)

인증서는 90일이면 만료돼요. 서버 크론에 하루 한 번 갱신을 걸어요. certbot은 만료 30일 전부터만 실제로 새로 받아요.

```bash
sudo crontab -e
```
```text
0 4 * * * cd /opt/deokjeompan && docker compose run --rm certbot renew --quiet && docker compose exec proxy nginx -s reload
```

- `nginx -s reload`: 새 인증서 파일을 다시 읽게 해요. 이걸 빼먹으면 파일은 갱신돼도 Nginx는 옛 인증서를 계속 써요.

---

## 5. 한눈에 비교

| | Caddy (지금) | Nginx + certbot |
|---|---|---|
| 설정 파일 | 3줄 | 20~30줄 + certbot 서비스 |
| 인증서 첫 발급 | 자동 | certbot으로 직접 (순서 주의) |
| 갱신 | 자동 | 크론 + reload 직접 |
| http → https | 자동 | `return 301` 직접 |
| 헤더 전달 | 자동 | `proxy_set_header` 직접 |
| 실무 사용 | 늘어나는 중 | **압도적으로 많음** |
| 세밀한 튜닝·자료 | 적음 | 많음 |

**요약**: 프록시가 하는 일(인증서, 암호화, 요청 넘기기)은 똑같고, **Caddy는 그걸 기본값으로 해주고 Nginx는 하나하나 직접 적는다**는 차이예요.
