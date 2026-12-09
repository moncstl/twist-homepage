# 공통 시각화·UI 기술 스택 표준 v1

- 작성: 2026-12-10 (KST)
- 적용 대상: 공개 홈페이지, 모바일 웹, 향후 앱 포장
- 결정: 아래 오픈소스를 용도별로 전부 채택한다. 단, 같은 화면에 같은 역할의 라이브러리를 중복으로 넣지 않고, 무거운 라이브러리는 그 화면에서만 지연 로드한다.

## 1. 채택 목록

### 차트·시각화

| 라이브러리 | 버전(확인일) | 라이선스 | 맡는 일 | 붙일 곳 |
| --- | --- | --- | --- | --- |
| TradingView Lightweight Charts | 5.0.0 | Apache-2.0 | 가격 캔들·이동평균·마커·줌 | 우리 차트 |
| Apache ECharts | 6.1.0 | Apache-2.0 | 트리맵·생키·관계도·게이지·캘린더·타임라인 | 히트맵, 섹터 자금 흐름, 수급 캘린더 |
| D3 | 7.9.2 | ISC | 도형·축·커스텀 다이어그램 | 우리만의 설명 그림, 특수 시각화 |
| Mermaid | 12.4.1 | MIT | 텍스트로 흐름도·시퀀스·간트 | 기술문서, 가이드 |
| vis-network | 최신 | Apache-2.0/MIT | 노드·엣지 관계망, 자동 배치 | 공급망·종목 연관 지도 |
| Cytoscape.js | 최신 | MIT | 그래프 분석·관계망 | 관계 분석 화면 |
| uPlot | 최신 | MIT | 초고속 시계열 | 분봉·틱 차트(추후) |
| Konva | 최신 | MIT | 캔버스 도형 편집·드래그 | 커뮤니티 스티커, 도형 편집 |
| Fabric.js | 최신 | MIT | 캔버스 객체 편집 | 도형 편집 보조 |
| Rough.js | 최신 | MIT | 손그림 도형 | 설명 카드, 가이드 그림 |
| three.js | 최신 | MIT | 3D | 추후(지금은 미사용) |

### UI·모바일·운영

| 라이브러리 | 버전(확인일) | 라이선스 | 맡는 일 | 붙일 곳 |
| --- | --- | --- | --- | --- |
| Pretendard | 1.3.9 | SIL OFL 1.1 | 한글 본문·제목 타이포 | 전 페이지 |
| Lucide | 최신 | ISC | 아이콘 SVG | 메뉴·버튼·상태 |
| Swiper | 14.5.0 | MIT | 터치 슬라이더 | 지수 스트립, 관련 종목, 리포트 카드 |
| Floating UI | 1.8.0 | MIT | 툴팁·팝오버 위치 | 차트 마커, `?` 도움말 |
| Driver.js | 최신 | MIT | 첫 방문 투어·하이라이트 | 보는 법, 온보딩 |
| FullCalendar Standard | 최신 | MIT | 경제지표·실적 달력 | 일정 화면 |
| a11y-dialog | 최신 | MIT | 접근성 모달 | 로그인·공지·확인 |
| Workbox | 7 | MIT | 서비스 워커·오프라인 캐시 | PWA |
| Capacitor | 최신 | MIT | 웹을 앱으로 포장 | 추후 iOS·Android |

## 2. 사용 원칙

1. **중복 금지**: 같은 화면에 같은 역할의 라이브러리를 두 개 넣지 않는다. 예를 들어 가격 차트는 Lightweight Charts만, 일반 통계 차트는 ECharts만 쓴다.
2. **지연 로드**: ECharts·FullCalendar·Mermaid처럼 큰 라이브러리는 해당 화면에서만 `script`로 불러온다. 첫 화면 번들에 넣지 않는다.
3. **버전 고정**: CDN은 `@latest`를 쓰지 않고 확인된 버전을 고정한다. 가능하면 저장소에 직접 보관한다.
4. **고지 의무**: MIT·ISC·Apache-2.0·OFL 모두 저작권 고지가 필요하다. `assets/vendor/LICENSES.md`에 라이브러리명, 버전, 라이선스, 원문 링크, 저작권 문구를 모은다. Lightweight Charts는 TradingView 제작자 표기와 링크를 페이지에 노출한다.
5. **접근성**: 아이콘 버튼에는 `aria-label`, 모달은 포커스 가둠, 모션은 `prefers-reduced-motion`을 따른다.
6. **성능 예산**: 한 화면의 스크립트 총량을 300KB(압축 후) 안으로 두고, 이를 넘으면 그 화면에서 지연 로드하거나 기능을 나눈다.
7. **한국어 우선**: 모든 라이브러리의 라벨·툴팁·빈 상태 문구는 한국어로 제공한다.

## 3. 모바일 기본기(라이브러리 이전에 지킬 것)

- `100dvh`와 `env(safe-area-inset-*)`로 노치·홈 인디케이터를 피한다.
- 터치 목표는 최소 44px.
- 하단 탭 또는 상단 고정 내비게이션 중 하나로 통일한다.
- 카드 가로 목록은 `scroll-snap` 또는 Swiper.
- 긴 목록은 `content-visibility: auto`와 이미지 `loading="lazy"`.
- `prefers-reduced-motion`에서 애니메이션을 끈다.
- 공유는 Web Share API, 복사는 Clipboard API.
- 설치형 웹앱: 매니페스트, 아이콘, 오프라인 대체 화면.

## 4. 적용 순서

- 1단계(공통): Pretendard, Lucide, 라이선스 고지 파일.
- 2단계(모바일 상호작용): Swiper, Floating UI, Driver.js, a11y-dialog.
- 3단계(데이터 화면): Lightweight Charts 교체, ECharts(생키·캘린더), FullCalendar.
- 4단계(문서·관계): Mermaid, vis-network 또는 Cytoscape.
- 5단계(운영·확장): Workbox, Capacitor, uPlot, Konva/Fabric/Rough, three.js는 필요할 때.

## 5. 검수 기준

- 각 라이브러리는 실제 화면에서 데스크톱·모바일 양쪽으로 동작을 확인한다.
- 콘솔 오류 0, 레이아웃 깨짐 0, 터치 스크롤 충돌 0.
- 라이선스 고지 누락 0.
- 적용 전후 스크린샷과 측정값(전송량, 로드 시간)을 남긴다.

## 6. 소유와 기록

- 표준 문서 위치: 중앙실 기술문서 수집소(등록 후 링크 기재).
- 변경은 이 문서를 개정하고, 홈페이지 저장소 `docs/open-source-stack.md`에도 같은 내용을 둔다.
- 등록 담당: Dot. 검수: Pickle. 승인: 권우 님.
