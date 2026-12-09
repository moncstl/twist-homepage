## 홈 화면에 추가 버튼 + PWA 시작 주소 수정

권우 님 요청: "홈화면 추가 버튼이 홈페이지에 있으면 좋겠네. 피씨든 모바일이든"

### 변경
1. **헤더에 설치 버튼** — `내 보유` 옆 `⬇ 앱으로 설치`
   - Chrome·Edge(PC·Android): `beforeinstallprompt` 캡처 후 클릭 시 실제 설치 프롬프트
   - iOS Safari: "공유 → 홈 화면에 추가" 3단계 안내 시트
   - 그 외 브라우저: 메뉴 안내 문구
   - 이미 설치(standalone) 상태면 버튼 숨김, 설치 후 "설치됨"
2. **`manifest.webmanifest` `start_url`** — `./index.html`(2버튼 랜딩) → `./market-detail.html#view/home`
   - 지금은 설치해도 랜딩이 열려 앱처럼 동작하지 않음
3. 신규 `install-prompt.js`(의존성 없음), 헤더 스타일 3줄

### 검수
- iOS 시트/일반 안내 분기
- 설치 후 버튼 숨김
- 키보드 Tab 도달, Enter 동작
- 기존 화면 회귀 없음(헤더 링크 4개 유지)
