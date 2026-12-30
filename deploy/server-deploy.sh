#!/bin/sh
# EC2 서버에서 실행되는 배포 스크립트.
# GitHub Actions(deploy.yml)가 SSM으로 서버에 "이 파일을 받아서 실행해"라고 보낸다.
#
#   sh server-deploy.sh <커밋 SHA 40자리>
#
# 하는 일: 그 커밋의 compose.yaml·Caddyfile을 받고, .env의 IMAGE_TAG를 바꾼 뒤,
#          GHCR에서 이미지를 받아 컨테이너를 새 버전으로 교체한다.
set -eu

SHA="${1:-}"
case "$SHA" in
  *[!0-9a-f]* | '') echo "커밋 SHA가 올바르지 않아요: '$SHA'" >&2; exit 1 ;;
esac
[ "${#SHA}" -eq 40 ] || { echo "커밋 SHA는 40자리여야 해요: '$SHA'" >&2; exit 1; }

APP_DIR=/opt/deokjeompan
RAW="https://raw.githubusercontent.com/yoonsooho/deokjeompan/$SHA"
cd "$APP_DIR"

# 1. 이 버전의 설정 파일 받기 (다 받은 다음에 바꿔치기해서 중간에 실패해도 기존 파일이 남는다)
curl -fsSL -o compose.yaml.new "$RAW/compose.yaml"
curl -fsSL -o Caddyfile.new "$RAW/Caddyfile"
caddy_changed=0
cmp -s Caddyfile Caddyfile.new || caddy_changed=1
mv compose.yaml.new compose.yaml
mv Caddyfile.new Caddyfile

# 2. 지금 켜져 있지 않은 옛 이미지를 지워서 자리를 만든다. (DB와 인증서 볼륨은 건드리지 않는다)
#    -a가 없으면 이름표가 붙은 옛 버전이 남아서, 배포할 때마다 쌓이다가 디스크가 꽉 찬다.
docker image prune -af > /dev/null

# 3. 버전 바꾸기 (이미지 받기에 실패하면 원래 버전으로 되돌린다)
previous=$(sed -n 's/^IMAGE_TAG=//p' .env)
sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$SHA/" .env
if ! docker compose pull --quiet; then
  sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$previous/" .env
  echo "이미지를 받지 못해서 원래 버전($previous)으로 되돌렸어요." >&2
  exit 1
fi

# 4. 새 버전으로 교체. 바뀐 컨테이너만 다시 만든다. (DB와 인증서는 볼륨에 있어서 그대로 남는다)
docker compose up -d --remove-orphans
[ "$caddy_changed" -eq 0 ] || docker compose restart proxy
docker image prune -af > /dev/null

echo "배포 완료: $previous -> $SHA"
docker compose ps
df -h / | tail -1
