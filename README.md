# 버킷리스트 영수증

화면에서 버킷리스트를 적으면 바로 영수증으로 찍혀 나오는 개인 사이트예요.
설치할 것도, 서버도 필요 없는 순수 HTML · CSS · JavaScript 라서 VS Code 로 바로 고쳐 쓸 수 있어요.

## 실행하기

- 그냥 보기: `index.html` 을 더블클릭하면 브라우저에서 열려요.
- VS Code 에서 고치면서 보기: 추천 확장 **Live Server** 를 설치하고, `index.html` 에서 마우스 오른쪽 → **Open with Live Server**.
  파일을 저장할 때마다 브라우저가 알아서 새로고침돼요.

## 할 수 있는 것

- 항목 추가, 체크, 이름 바로 고치기
- 끌어서 순서 바꾸기: 항목·분류 왼쪽 손잡이(⠿)를 끌어요. 항목은 다른 분류로도 옮겨져요 (마우스·터치·키보드 위아래 화살표)
- 언제: 누르면 달력이 열려요. 하루 / 주간(월~일) / 월 / 연도, 직접 적기, 비우기
- 항목 옆 ⋯ 메뉴: 분류 옮기기, 지우기 (지운 건 알림에서 되돌릴 수 있어요)
- 분류: `+ 분류 추가` 로 만들고 이름은 바로 고쳐요. 분류 머리줄의 ＋ 를 누르면 그 분류 맨 아래에 입력 줄이 열려요 (Enter 로 계속 추가, Esc 로 닫기). ⋯ 는 순서 바꾸기·지우기
  - 영수증에는 디자인마다 어울리는 구분선 + 분류 이름으로만 나뉘어요. 분류가 없으면 예전과 똑같아요
- 정렬: 적은 순서 / 남은 것 먼저 / 이룬 것 먼저 / 시기 빠른 순 (분류 안에서)
- 디자인 5종: 클래식(감열지), 카페, 컬러, 테이블, 포토(색 종이)
- 사진 넣기: 눌러서 고르기 / 끌어다 놓기 / 붙여넣기
  - 모양: 사각, 둥근, 원, 하트 · 효과: 원본, 흑백, 도트(감열 인쇄 느낌) · 밝기 · 크기 · 사진 아래 문구
- 포인트 색: 기본 8색, 팔레트에서 아무 색이나, 색 코드 입력, 자주 쓰는 색 12개까지 저장
- 제목, 부제, 이름, 맺음말 바꾸기
- 이미지 저장 (PNG, 3배 해상도), 인쇄 (영수증만 80mm 폭)
- 모든 내용은 이 브라우저의 localStorage 에 자동 저장돼요. 사진은 긴 변 720px 이하로 줄여서 따로 저장해요.

키보드: 항목 칸에서 `Enter` 는 다음 줄로, 빈 칸에서 `Backspace` 는 그 줄 지우기, 디자인/색은 화살표 키로 고를 수 있어요.

## 파일 구조

```
index.html          화면 뼈대
css/style.css       사이트 화면 (색은 맨 위 :root 에서)
css/receipts.css    영수증 디자인 5종 (.t-classic, .t-cafe, .t-color, .t-table, .t-photo)
js/receipts.js      영수증을 그리는 함수들 (TEMPLATES)
js/photo.js         사진 줄이기, 모양 자르기, 흑백/도트 효과
js/when.js          '언제' 달력 (하루/주간/월/연도)
js/sync.js          GitHub(Gist) 동기화, 휴대폰 연결 QR
manifest.webmanifest, icons/   홈 화면·앱으로 설치할 때 쓰는 이름과 아이콘
js/app.js           목록 편집, 색, 사진, 저장, 이미지 저장
```

## 고치기

- **분류 구분선 모양**: `css/receipts.css` 의 `.cat` (디자인별로 `.t-이름 .cat`), 테이블은 `.t-table .tr.cat`.
- **새 영수증 디자인 추가**: `js/receipts.js` 의 `TEMPLATES` 에 `{ label, accent, render(d) }` 를 하나 더 넣고,
  `css/receipts.css` 에 `.t-이름` 스타일을, `index.html` 의 `#tpls` 에 버튼을 하나 추가하세요.
- **기본 포인트 색 바꾸기**: `js/app.js` 맨 위 `PRESETS` 배열.
- **도트 효과 다듬기**: `js/photo.js` 의 `dot()` 함수 (대비 1.15, 잉크 색 `INK`).
- **포토 디자인 종이 색 농도**: `js/receipts.js` 의 `tint(hex, 0.35)` 숫자.
- **처음 예시 목록**: `js/app.js` 의 `SAMPLE` 배열.
- **글꼴**: `index.html` 의 Google Fonts 링크와 `css/receipts.css` 의 `font` 값.

## 휴대폰과 맞추기 (GitHub)

목록을 내 GitHub의 **비공개 Gist** 에 저장해서 컴퓨터와 휴대폰이 같은 목록을 써요.

1. 사이트의 **휴대폰과 맞추기** 에서 `GitHub에서 열쇠 만들기` 를 눌러요.
   gist 에 체크된 그대로, Expiration 은 No expiration(또는 1년), 맨 아래 **Generate token**.
2. `ghp_` 로 시작하는 열쇠를 붙여 넣고 **연결**.
3. **휴대폰 연결하기** 를 누르면 QR이 나와요. 휴대폰 카메라로 찍으면 끝.

- 바꾼 내용은 1~2초 뒤 GitHub에 올라가고, 다른 기기는 창으로 돌아올 때와 1분마다 가져와요. 더 나중에 고친 쪽이 이겨요.
- 입력 중일 때 들어온 변경은 입력이 끝난 뒤에 반영돼요.
- 인터넷이 끊기면 이 기기에만 저장해 두었다가, 다시 연결되면 올려요.
- 처음 연결하는 기기에 이미 다른 목록이 있으면 어느 쪽을 쓸지 물어봐요.
- 열쇠는 그 브라우저에만 저장돼요. QR·링크에도 열쇠가 들어 있으니 남에게 보내지 마세요.
  열쇠가 새면 GitHub → Settings → Developer settings → Personal access tokens 에서 지우고 새로 만드세요.
- 코드: `js/sync.js` (Gist 안의 `bucket-receipt.json`, `bucket-receipt-photo.json` 두 파일).

## 인터넷에 올리기

### GitHub Pages (무료)

저장소 **Settings → Pages** 에서 Source 를 *Deploy from a branch*, Branch 를 `main` / `(root)` 로 저장하면
몇 분 뒤 `https://아이디.github.io/bucket-receipt/` 에 열려요. 이후에는 `main` 에 올릴 때마다 자동으로 바뀌어요.

### Netlify (무료)

1. 이 `bucket-receipt` 폴더를 준비해요 (zip 이면 먼저 압축 풀기).
2. https://app.netlify.com/drop 에 들어가 **먼저 로그인/가입** 해요 (Google·GitHub 계정으로 가능).
   로그인 없이 올리면 임시 비밀번호가 걸리고, 계정에 넣지 않으면 곧 지워져요.
3. 폴더를 화면의 상자에 끌어다 놓으면 `무작위이름.netlify.app` 주소가 바로 생겨요.
4. 주소를 바꾸려면 **Project configuration → General → Project details → Manage project name** 에서 이름을 바꿔요. 이름이 곧 주소예요 (예: `jimin-bucket` → `jimin-bucket.netlify.app`).
5. 고친 버전을 올릴 때는 그 사이트의 **Deploys** 화면 아래 상자에 폴더를 다시 끌어다 놓아요. 저장된 목록은 그대로예요.

목록은 사이트가 아니라 **내 브라우저**에 저장돼요. 그래서 주소가 공개여도 남이 들어오면 예시 목록만 보여요.
다른 곳(예: Claude 미리보기)에서 쓰던 목록은 거기서 **백업 파일 저장** → 새 사이트에서 **백업 불러오기** 로 옮겨요.

앱처럼 쓰기: 크롬은 주소창 오른쪽 설치 아이콘(또는 ⋮ → 전송, 저장, 공유 → 앱으로 설치), 아이폰 사파리는 공유 → 홈 화면에 추가.

GitHub Pages, Vercel, Cloudflare Pages 에 그대로 올려도 돼요 (빌드 과정 없는 정적 파일).
