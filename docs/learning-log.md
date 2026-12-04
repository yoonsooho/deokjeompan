# 덕점판 CI/CD·인프라 학습 노트

주제 하나를 끝낼 때마다 **내 말로** 한두 줄 정리한다.

---

## 지금까지 한 것 (요약)

- **Git 훅 (Husky)**: 커밋 전에 공백 검사, 푸시 전에 리뷰 권한 테스트
- **CI (`verify`)**: PR·main 푸시마다 타입 검사 → 통합 테스트 → 프론트 빌드
- **이미지 발행 (`publish`)**: main에서 CI 통과 시 `linux/arm64` 이미지를 `ghcr.io/yoonsooho/deokjeompan:<커밋 SHA>`로 올림
- **Compose 변경 (PR #1)**: `build: .` → `image: ghcr.io/...:${IMAGE_TAG}`

---

## 2026-12-04 · 이미지는 어디서 만들고, 서버는 무엇을 하나

- 내 말로: 이미지는 GitHub Actions가 빌드할 때 만들어서 GHCR에 올리고, EC2는 그 이미지 태그로 GHCR에서 내려받아 실행해서 컨테이너를 만든다.
- 헷갈렸던 것:
  - `build: .` = compose를 실행하는 컴퓨터가 현재 폴더 소스로 직접 빌드 / `image:` = 이미 만들어진 이미지를 내려받음
  - `${IMAGE_TAG:?메시지}` = Compose 변수 문법. 값이 없으면 메시지를 띄우고 시작 전에 멈춤 → 배포할 버전을 꼭 고르게 하고, 롤백은 이 값만 이전 SHA로 바꾸면 됨
  - GHCR(`ghcr.io`, GitHub 운영) ≠ Docker Hub(`hub.docker.com`, Docker 운영). 둘 다 이미지 저장소지만 덕점판은 GHCR에 있음
- 다음에 할 것: EC2 서버 만들고 SSH 접속
