# 모일곳 클라이언트

React·TypeScript·Vite로 모임방, 장소 후보, 투표와 결과 화면을 제공합니다. 업무 요청은 [모일곳 서버](https://github.com/josj5435/moilgot-server)의 API로 보냅니다.

## 로컬 실행

Node.js 24 이상과 npm 11 이상이 필요합니다. 서버와 PostgreSQL을 먼저 실행하고, `.env.example`을 `.env`로 복사해 카카오 지도 JavaScript 키를 설정합니다. 카카오 SDK 도메인에 `http://localhost:5173`을 등록합니다.

```powershell
npm ci
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. Vite가 `/api`를 기본 `127.0.0.1:3001`에 전달합니다. API 포트가 다르면 `VITE_API_PROXY_TARGET`을 변경하고, 서버의 `APP_BASE_URL`에는 실제 화면 주소를 설정합니다. Supabase 구글 로그인의 로컬 복귀 주소는 `http://localhost:5173/auth/callback`입니다.

## 빌드와 배포

`npm run build`의 결과는 `dist/`에 생성됩니다. Vercel에는 이 저장소를 연결하고, [Vercel 설정 예제](deploy/vercel.json.example)를 루트의 `vercel.json`으로 복사해 실제 Render 호스트로 바꿉니다. `/api` 전달 규칙과 `/auth/callback` 등 화면 주소의 리라이트를 함께 적용합니다. 환경변수에는 `VITE_KAKAO_MAP_JS_KEY`를 추가합니다.

운영 주소를 카카오 SDK 도메인에 추가하고, Supabase에 해당 주소의 `/auth/callback`을 등록합니다. 서버의 `APP_BASE_URL`은 같은 Vercel 주소를 사용합니다. 설정 예제의 API 주소를 운영 호스트로 바꾼 후 배포하세요.
