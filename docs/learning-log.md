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

- 내 말로:
- 헷갈렸던 것:
- 다음에 할 것: EC2 서버 만들고 SSH 접속
