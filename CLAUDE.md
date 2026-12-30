# Claude Usage Astro

> VS Code 확장. Claude Code 사용량을 상태바와 패널에 보여준다.
> **발행됨**: VS Code 마켓플레이스 `saegim.claude-usage-crab` (2026-07-21).
> **이름**: 1.53.0(2026-12-17)에 「Claude Usage Crab」에서 바꿨다. 마스코트는 게가 아니라 작은 클로드다.
> 확장 ID(`claude-usage-crab`)는 그대로 둔다. 바꾸면 새 등록이 되어 기존 설치자가 업데이트를 못 받는다.

---

## 스택

| | |
|---|---|
| 형태 | VS Code 확장 (`engines.vscode ^1.75.0`) |
| 언어 | **순수 JavaScript.** TypeScript 아님 |
| 의존성 | **0개.** 빌드 스텝도 번들러도 없다 |
| 규모 | 제품 약 17K줄 + 테스트 약 15K줄 (2026-11-06) |

**의존성 0과 빌드 스텝 0은 의도된 설계다.** 라이브러리를 추가하려면 그 값을 먼저 설명해야 한다.

## 카지노는 디렉터리다

게임 7개가 있고(1.25.0 에서 아홉을 폐지했고, 1.58.0 에 인형뽑기 `claw` 가 들어왔다), **게임 하나 = 디렉터리 하나**다. `games/<id>/meta.js` + `games/<id>/panel.js`.
`games/registry.js`가 디렉터리를 읽어서 목록을 만들므로 **게임을 추가할 때 공유 파일을 고칠 일이 없다.**
`extension.js`·`webview.js`·`html.js`·`styles.js`에 게임 이름이 한 번도 안 나온다. 그 성질을 깨지 않는다.

```
games/<id>/meta.js    등록 정보 + 호스트 쪽(table 스펙 또는 createHandler)
games/<id>/panel.js   화면. 웹뷰 스크립트로 로드된다
<id>.js (루트)        엔진. 판정과 가격은 전부 여기
```

| 무엇 | 어디 |
|---|---|
| 계약(파일 배치·메시지·검증) | `games/README.md` |
| 화면 규격(폭·골격·바닥·결·연출 ms) | `docs/game-panels.md` |
| 공유 바닥 | `webview.js`의 `window.CUC`, `games/casino.js` |

**호스트가 판정하고 웹뷰는 그린다.** 패널이 배수·확률·배당·잔액을 계산하면 결함이다.
진행 중인 라운드의 `seed`는 `phase === 'done'` 전에는 화면에 오지 않는다.
**지불에 쓰이는 돈은 병합되는 기록 안에 둔다.** 창 단위 카운터에 두면 두 창이 같은 것을 두 번 받는다.

**이 프로젝트의 코드 주석은 영어로 쓴다.** 모노레포 기본은 한국어지만 여기는 공개 미러로 나가고,
엔진 머리말이 전부 영어라 섞으면 한 파일 안에서 언어가 갈린다. 채팅 답변과 문서는 그대로 한국어다.
(2026-11-05. 엔진 담당 에이전트 둘이 같은 질문을 올려서 적는다.)

## 데이터 출처

관측 대상이 협조하지 않는다. Claude Code는 이 확장을 위한 API를 열어주지 않는다.
그래서 **이미 디스크에 쓰이는 것과 이미 네트워크로 오가는 것만** 읽는다.

| 데이터 | 출처 |
|---|---|
| 토큰·요청·컨텍스트 | `~/.claude` 트랜스크립트 JSONL. append된 바이트만 증분 파싱 |
| 세션·주간 사용량 | `/api/oauth/usage` (크레덴셜 토큰) |

훅이 없다는 건 **에이전트 실행을 방해할 방법이 구조적으로 없다**는 뜻이기도 하다. 이 성질을 깨지 않는다.

### 공유 서버는 이 저장소가 아니다

`team.js` 가 치는 `https://saegimai.up.railway.app/api/v1/usage-share` 는 **다른 저장소에서 배포된다.**

```
모노레포   projects/saegim-ai/backend        작업본. 여기 커밋해도 안 올라간다
배포 레포   gnldnd11/saegim-backend          Railway 가 보는 곳. 루트에 Dockerfile
```

Railway 가 모노레포 서브디렉터리의 Dockerfile 을 못 잡아서 떼어 놨다.
**`git push saegimAI main` 으로는 백엔드가 배포되지 않는다.** 배포 레포를 클론해서
바뀐 파일을 복사하고 `git push origin HEAD:main` 해야 Railway 가 돈다.

**확인은 라우터로 한다.** 서버가 살아 있어도 그 문만 없을 수 있다.

```
/health                      200  서버는 뜸
/api/v1/weather              422  v1 라우터는 붙음
/api/v1/usage-share/summary  404  이 문이 없음   <- 404 면 라우터 미등록
                             422  있으면 쿼리 누락으로 422
```

*** 왜 여기 적나 ***
`/api/v1/usage-share` 를 2026-11-11 에 모노레포에 냈는데 배포 레포로 싱크를 안 했다.
배포 레포의 마지막 모노레포 싱크는 09-17 이었다. 그래서 **12일 동안 그 문이 없었고**,
확장은 404 를 「Sharing server not reachable」 로 그려 왔다. 그 사이 서버가 필요 없는
로컬 계산(`othersFloor`)만 돌아서 화면이 그럴듯했고, 11-23 에 사용자가 그 줄을 보고 물었다.
**백엔드를 고쳤으면 배포 레포에 올렸는지 위 404 로 확인한다.**

---

## 발행 절차 (순서 중요)

```
0. 미러의 이슈를 읽는다  gh issue list --repo gnldnd11/claude-usage-monitor --state open
1. subtree push          (공개 미러 레포로 먼저)
2. 워크플로를 돌린다      gh workflow run publish.yml --repo gnldnd11/claude-usage-monitor
3. 결과를 본다           gh run watch --repo gnldnd11/claude-usage-monitor
```

**순서를 바꾸면 사고다.** 2번이 1번에 기대고 있어서다. 워크플로는 **미러의 main 을 체크아웃해서**
발행한다. subtree push 를 먼저 안 하면 **직전 판이 한 번 더 나간다.**

### 로컬 `vsce publish` 는 더 이상 안 된다 (2026-12-06)

마켓 발행 토큰은 **「All accessible organizations」 범위의 PAT** 여야 하는데, Azure DevOps 가
그 종류를 **2026-12-01 에 폐지**했다. 1.50.1 은 아침에 그 토큰으로 나갔고 1.51.0 은 오후에
거부됐다. **만료가 아니라 종류가 없어진 것이라 새 PAT 를 만들어도 안 된다.**

그래서 발행이 GitHub Actions 의 **Trusted Publishing** 으로 옮겼다. 깃허브가 수명 짧은 OIDC
토큰을 마켓에 건네므로 **저장할 비밀이 없다.** 이 저장소에도, 누구 노트북에도 없다.

```
워크플로   projects/claude-usage-monitor/.github/workflows/publish.yml
미러에서   .github/workflows/publish.yml          (subtree 가 루트로 보낸다)
정책       marketplace.visualstudio.com/manage -> saegim -> Trusted Publishing
```

**정책이 파일 이름을 묶는다.** 저장소 소유자·저장소명·**워크플로 파일명**이 정책과 정확히
같아야 교환이 된다. `publish.yml` 을 옮기거나 이름을 바꾸면 **정책을 먼저 고쳐야** 한다.

**방아쇠가 push 가 아니라 버튼인 이유.** 미러의 main 은 릴리스가 아닐 때도 움직인다.
push 에 걸면 동기화가 곧 발행이 된다. 발행은 사람이 하는 일로 남긴다.

**막히면 손으로 올린다.** `npx vsce package --out <경로>` 로 만든 `.vsix` 를
`marketplace.visualstudio.com/manage/publishers/saegim` 에서 Update 로 올리면 토큰이 필요 없다.
**관리 페이지의 `Installs` 칸이 업로드 직후 0 으로 보이는 일이 있는데 숫자가 사라진 것이 아니다.**
공개 집계로 확인한다(아래). 2026-12-06 에 0 을 보고 놀랐고 실제값은 731 이었다.

```
curl -s -X POST https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery \
  -H 'Content-Type: application/json' -H 'Accept: application/json;api-version=3.0-preview.1' \
  --data '{"filters":[{"criteria":[{"filterType":7,"value":"saegim.claude-usage-crab"}],"pageSize":1,"pageNumber":1}],"flags":914}'
```

그리고 `--packagePath`를 쓰지 않는다.

**0번이 왜 절차인가.** 이 절차에 「보낸다」만 있고 「돌아온 것을 읽는다」가 없었다.
그래서 2026-11-13 까지 이슈 둘을 아무도 몰랐다. 하나는 09-26 에 올라와 7주를 방치했다.
미러 저장소의 watcher 가 0 이라 깃허브도 메일을 안 보낸다. **묻지 않으면 안 온다.**
`~/.claude/scripts/crab-metrics.py` 가 매일 이슈 수를 찍지만 그건 사후 통보이고,
발행 전에 읽는 것은 이 줄이 한다.

- 원본: 이 모노레포 `projects/claude-usage-monitor`
- 공개 미러: github `gnldnd11` (remote `usage-monitor`, subtree)
- 상세 절차와 보안 체크리스트는 저장소 문서 참조

### Open VSX (미등록, 2026-11-20 확인)

Cursor·Windsurf 같은 VS Code 포크는 MS 마켓을 못 쓰고 **Open VSX** 를 본다.
거기 없으면 그 사람들은 이 확장을 **검색으로 못 찾는다.** 코드 변경은 없고 발행만 추가하면 된다.

```
현재   https://open-vsx.org/api/saegim  ->  Namespace not found
```

**사람이 먼저 해야 하는 두 가지.** 토큰은 사용자 것이고 세션이 찾지 않는다.

```
1. open-vsx.org 에 GitHub 로 로그인
2. Settings -> Access Tokens 에서 토큰 발급
```

그 뒤는 명령 둘이다. `vsce` 와 같이 `npx` 로 부르고 패키지를 설치하지 않는다.

```
npx ovsx create-namespace saegim -p <토큰>
npx ovsx publish -p <토큰>
```

**순서는 MS 마켓 발행 뒤**다. 둘이 어긋나면 포크 쪽이 구버전을 받는데, 먼저 올려 두면 되돌릴 방법이 없다.

## README·CHANGELOG 문체 (2026-12-23)

**짧게 쓴다. 마켓 첫 화면이고, 경쟁 확장들과 나란히 읽힌다.**
사용자 지적: 「우린 너무 꼬투리 설명이 다 길어」, 「고작 제일 위에 거 하나 움직이게 한 게 다임?」. 마켓의 Claude Code 확장들을 재 보니
한 항목이 「굵은 이름 + 한 줄」이었고 우리는 한 문단이 370단어까지 갔다. 1.56.3 에서 README 를 2,847 → 857 단어로 줄였다.

```
README     히어로 GIF -> 한 줄 가치 -> 기능마다 혜택 제목(## 동사구) + 한 문단 + 그림 하나(움직이면 GIF)
           -> Make it yours / Also included 글머리표 -> 고지 -> 시작 -> 끝에 녹화 출처 한 줄
CHANGELOG  항목 하나 = 굵은 이름 + 한 문장. 길어도 두 문장
```

**예외·이유·측정값은 여기에 안 쓴다.** 코드 주석과 `docs/` 가 그 자리다. 사용자가 읽을 것만 남긴다.
**개인정보 고지는 줄여도 빼지 않는다.** 무엇이 어디로 가는지, 언제 묻는지, 끄는 법은 남긴다.
이모지·긴 줄표 금지는 그대로다(경쟁작은 쓰지만 우리 규칙이 이긴다). 옛 CHANGELOG 항목은 이력이라 고치지 않는다.

## 리스팅 그림

`media/` 가 README 와 마켓 첫 화면에 그대로 나간다. 둘로 갈린다.

| 무엇 | 어떻게 | 왜 |
|---|---|---|
| 게임 5종 + 주간 시트 (라이트·다크 12장) | `node tools/shoot-panels.mjs` | 엔진이 시드로 만든 **진짜 라운드**다 |
| `usage-panel.png` | `node tools/shoot-panels.mjs --only usage-live` | **이 PC 가 실제로 읽은 수치**로 그린다 |
| `agents-appearance-human.png`<br>`agents-appearance-monster.png` | `node tools/shoot-panels.mjs --only appearance-human,appearance-monster` | 같은 길. **이 PC 에 실제로 있는 에이전트**의 시트를 연다 |
| `agents-room.png`<br>`agents-crew-card.png` | `node tools/shoot-panels.mjs --only room,crew-card` | 같은 길. **열린 폴더의 진짜 크루**를 그린다 |
| `agents-running.png` | **사람이 자기 화면을 캡처** | 이 길로는 못 찍는다(아래) |
| `agents-room.gif` (README 첫 그림) | `node tools/record-gifs.mjs capture` 를 띄우고 서브에이전트를 두세 개 부른 뒤 `room <폴더> --out media/agents-room.gif` (`--out` 없으면 캡처 폴더에 쓴다) | **진짜 서브에이전트가 드나든 리딩**을 진짜 패널에 차례로 넣어 녹화한다 |
| `blackjack-table.gif` 외 게임 셋 | `node tools/record-gifs.mjs games --into media` | 스틸과 같은 시드 라운드. 진짜 버튼을 누르고 엔진 답을 그 요청 번호로 돌려준다 |
| `usage-panel.gif` | `node tools/record-gifs.mjs usage --out media/usage-panel.gif` | `usage-live` 와 같은 리딩. 마스코트가 노트북 클로드(Typing 단계)가 아니면 거부한다 |
| `mascot-*.gif` | 루트 `mascot-<키>.png`(APNG)를 ffmpeg 로 1/3 축소 변환 | 제품 그림 그대로. 다섯 단계 기본 그림(float·coding·snowball·dozing·stunned) |

**움직이는 그림은 시간만 자른다(2026-12-23).** 시세 화면은 GIF 가 없다. 7초 동안 가격이 한 번도 안 움직여서 PNG 와 같은 그림이었다. 같은 사람·같은 상태인 리딩은 한 장면으로 묶고 장면마다
같은 박자(2초)를 준다. 순서는 읽은 순서 그대로이고 장면을 지어내거나 빼거나 바꾸지 않는다.
**빈 방에서 시작해 빈 방으로 끝나야 한다**(GIF 는 반복된다). 아니면 `room` 이 거부한다.
Waiting 블록(남이 친 작업 설명)이 뜬 리딩과 크루 넷 미만도 스틸과 같은 검사로 거부한다. `test/record-gifs.test.js` 가 자르는 규칙과 거부를 박아 둔다.
**GIF 의 틀은 같은 실행이 찍은 스틸의 높이다.** 사용량 탭 카드는 `min-height:100vh` 라서 페이지 높이로 창을 키우면 카드가 같이 자란다(3,278px 가 나왔다).
**사용량 GIF 의 노트북 클로드는 고르는 것이 아니라 기다리는 것이다(2026-12-23 사용자 요청).** 5분 안에 답이 있고 drive 2.0 미만일 때 뜬다.
Claude Code 가 일하는 중에 돌리면 되고, 다른 단계면 녹화기가 거부한다. 방에 외형을 입혀 넣는 것은 하지 않는다(취향은 안 읽는다).
캡처는 `tools/.record/` 에 남고 git 에 안 들어간다. 돌고 있는 에이전트의 리딩에는 작업 설명이 실려 있어서다.
같은 폴더에서 다른 세션이 부른 에이전트도 그대로 찍힌다(진짜 활동이라서). 그 세션이 끝날 때까지 캡처를 켜 둔다.
12월에 찍으면 눈 내리는 층만 숨긴다. 철 그림이 일 년 내내 걸리면 안 되어서다.

도구에 `usage`·`agents`·`cross`·`shop` 샷이 있지만 **`measure: true` 라 `tools/.measure/` 로만 나간다.**
그 선은 의도된 것이다(`tools/shoot-panels.mjs` 머리말). 바꾸려면 그 판단부터 뒤집어야 한다.

**막은 것은 「렌더」가 아니라 「지어낸 숫자」였다.** 2026-12-03 에 그 구분이 코드가 됐다.
`tools/live-readings.cjs` 가 **확장이 평소에 디스크에 남긴 것만** 읽어서(globalState 의
`usageCacheV1`·`creditLedgerV1`, `~/.claude` 트랜스크립트) 진짜 `activate()` 를 돌리고,
제품 자신의 `push()` 가 만든 `data` 를 그대로 하네스에 넘긴다. 네트워크·크레덴셜·키체인은 닫혀 있다.

```
usage-live             media/usage-panel.png                수치 하나라도 비면 그 이름을 대고 거부한다
appearance-human       media/agents-appearance-human.png    그 이름의 에이전트가 없으면 거부한다
appearance-monster     media/agents-appearance-monster.png
room                   media/agents-room.png                크루가 네 명 미만이면 거부한다
crew-card              media/agents-crew-card.png           호버 샷(누르면 닫힌다)
measure-live           tools/.measure/                      같은 수치, 요구 없음. 거부되는 상태도 그려 볼 수 있다
measure-appearance-crab tools/.measure/                     게 탭. 잠긴 칸 두 개를 눈으로 볼 때
```

**5시간 창은 「없는 것」만 통과한다(2026-12-03 결정).** 인증 Ultra 계정에는 5시간 한도가 아예
없고(2026-10-30 요금제 변경), 1.32.0 이 그 경우의 레이아웃을 따로 만들었다. 빈 칸이 아니라 없는
칸이므로 그려도 된다. **「아직 안 왔다」(`usageLoading`)와 「아무것도 못 읽었다」(주간도 없다)는
계속 거부다.** 판별은 웹뷰의 `noSessionWindow()` 와 같은 식을 쓰고, 시험 셋이 셋을 다 박아 둔다.

**이 탭의 샷은 `still` 이 필수다.** 막대 폭이 전부 CSS 전환이고 가상 시계에서는 전환이 아예 안 갈
수 있다. 첫 발행본이 「Weekly 38%」 글자 옆에 **빈 막대**를 달고 나갔다. 샷 정의에 `still: true`
가 박혀 있다(플래그가 아니라 샷 속성이다. 이 그림은 그것 없이는 틀린다).

**지어낸 숫자가 `media/` 로 못 가는 것은 규칙 셋이 지킨다.** `test/shots.test.js` 가 셋 다 박아 둔다.

1. `usage-panel.png` 를 쓰는 샷은 하나뿐이고 그 샷은 `live` 다
2. `usage:` 블록(지어낸 수치)을 든 샷은 `measure: true` 여야 한다 = `media/` 금지
3. 수치를 지어내는 플래그(`--pct`·`--warn`·`--no-session` 등)는 `live` 샷과 같은 실행에 못 선다

**기본 실행(`--only` 없이)에는 `live` 샷이 없다.** 열두 장은 어느 PC 에서나 같은 그림이고
`usage-live` 는 이 PC 의 한 순간이라서, 기본값이 기계를 타면 안 된다. 이름을 대고 부른다.

**취향은 안 따라간다.** 산 패널 테마·장면에 넣은 게·에이전트 별명은 **읽지도 않는다**
(`READING_KEYS` 에 없다). 리스팅 그림은 갓 설치한 사람이 보는 화면이어야 한다.
**출처가 없는 칸은 `signedIn` 하나**다(토큰이 키체인에 있어 못 읽는다). 로그인 배너는 수치가
아니라 패널을 쥔 사람에게 하는 말이라 꺼서 그린다.

**외형 고르개 두 장은 2026-12-03 에 렌더로 넘어갔다.** 시트에는 경로도 폴더명도 안 나오고
별명·역할 칸은 안 읽는 취향이라 빈 자리표로 그려진다. 그래서 **워크스페이스 없이** 찍힌다.
7월 캡처는 별명 `Quea`·역할 `QA` 가 박혀 있었고 탭이 둘(게 탭은 1.46.0 에 생겼다)이라,
사용자 이름이 나간 그림이자 구버전 그림이었다. 새 두 장은 셋 다 고쳤다.

**고르개 샷에서 조심할 것 둘.**
`.sheet-card{max-height:100%}` 가 `#shot-vp` 를 기준으로 풀려서, 뷰포트가 1px 이면 마지막
스프라이트 줄과 [Hide] 가 잘린다. 세 샷 다 `tall: true` 가 필요하다.
그리고 **잠긴 칸을 칠하는 것은 호스트가 주는 `shop.npcLocked` 다.** 목록이 없는
푸시는 「아무것도 안 잠겼다」와 똑같이 생겨서, 파는 외형 넷이 공짜로 광고된다. 하네스 자신의
푸시에 이게 빠져 있었다(2026-12-03 수정). 지금은 요구 목록에 박혀 있어 없으면 거부한다.
**1.55.0 부터 잠긴 칸의 표식은 꼬리표 글리프가 아니라 값이다**(`100K`, 오른쪽 위). 값은 같은 푸시의
`shop.npcPrices` 가 싣고, 하네스는 `shop.push()` 를 그대로 부르므로 따로 챙길 것이 없다.
**호버·포커스에 칸 한가운데 `BUY` 가 뜨는 모습은 샷에 안 나온다.** 샷 직전에 포커스를 풀고, 보낸
마우스 이벤트로는 CSS `:hover` 가 안 걸린다. 그 상태를 보려면 CSS 를 강제한 사본으로 따로 찍는다.
**칸이 `buy` 로 그려질지 `short` 로 그려질지는 이 PC 의 실제 잔액이 정한다**(값 대 `freeFor`).
**그 잠긴 칸 넷(`crab_machete`·`crab_snowboard`·`crab_astro_rainbow`·`crab_astro_cosmic`)은 게 탭에 있다.**
human·monster 그림에는 안 나온다. 보려면 `measure-appearance-crab`.

**방과 크루 카드는 「열린 폴더」가 있어야 한다(`folder: true`).** 로스터를 **열린 폴더의
`.claude/agents`** 에서 먼저 읽기 때문이다(`readAgents`). 폴더 경로는 적어 두지 않고 이 체크아웃
위로 올라가며 `.claude/agents` 가 있는 첫 폴더를 찾는다(`folderWithAgents`, `--folder` 로 덮어씀).
**패널은 경로도 폴더명도 안 그린다.** 세 군데(`activeProjectPaths`·`readAgents`·에이전트 감시자)
다 `uri.fsPath` 만 쓰고 `name` 은 아무도 안 읽는다. 2026-12-03 에 호출부를 다 읽어 확인했다.

**이 탭에서 사람이 쓴 글자는 셋뿐이고, 셋 다 선이 그어져 있다.**
별명과 역할은 **안 읽는다**(`READING_KEYS`). 남은 하나가 **서브에이전트에 친 작업 설명**인데,
접힌 크루 띠(`cm-desc`)와 Waiting 블록(`wb-desc`) 두 군데에만 그려진다. 방 샷은 크루를 펼친
상태라 띠는 안 나오고, Waiting 블록은 접히지 않는 설계라서 **`REQUIRED_ROOM` 이 `stuck` 한 줄이라도
있으면 거부한다.** 적은 그림이 아니라 남의 작업이 적힌 그림이기 때문이다.

**`agents-running.png` 은 이 길로 못 찍는다.** 그 그림이 보여 주는 것이 접힌 크루 띠 자체이고,
띠의 본문이 곧 사용자가 친 작업 설명이다. 비우면 지어내는 것이고 그대로 두면 선을 넘는다.
게다가 돌고 있는 에이전트가 있어야만 나오는 화면이라 재현도 안 된다. **7월 캡처를 그대로 둔다.**
그 캡처에는 별명 `Quea` 와 작업 설명 `렌더 점검` 이 들어 있다. 바꾸려면 **사람이 별명을 비우고
직접 캡처**하는 수밖에 없다.

**새 두 장에서 눈에 띄는 것 둘(2026-12-03, 수치가 아니라 판단).**
하나, **역할이 없으면 이름이 두 번 찍혔다. 같은 날 제품 쪽에서 고쳤다.** `displayRole()` 이 역할
없을 때 이름으로 떨어져서(`rr[name] || name`) 카드마다 같은 낱말이 검정·주황으로 두 줄이 됐다.
지금은 빈 문자열을 돌려준다. **글자만 비우고 자리는 지킨다.** 역할을 정한 칸과 안 정한 칸이 섞인
로스터가 정상이라 한 줄이 통째로 사라지면 격자가 어긋나기 때문이다. 역할 줄은 늘 그려지고 높이는
`min-height:1.2em` 이 잡는다(같은 규칙에 이미 선언된 `line-height` 를 다시 쓴 것이라 새 수치가 아니다).
실측(진짜 패널을 크롬으로): 역할 0개일 때 열한 칸 전부 `68.25 x 93.98`, 넷을 정해도 같은 값이고
격자 줄 꼭대기 셋(`394.06 / 496.05 / 598.03`)도 안 움직인다. 글자 축소가 걸리는 좁은 폭에서도
같다(`--cr-scale 0.55` 에서 열한 칸 전부 `65.19`). 방의 머리 위 꼬리표는 배경과 여백이 있는 알약이라
비면 빈 자리가 아니라 검은 덩이가 되므로 `:empty` 로 아예 걷는다(절대 위치라 걷어도 아무것도 안 밀린다).
크루 카드는 사진(46px)이 높이를 쥐고 있어 역할 줄이 빠져도 `186 x 168.47` 그대로다.
**고르개 두 장(`appearance-*`)은 이 변경으로 1바이트도 안 바뀐다.** 시트가 로스터를 덮고 있고
시트의 Role 칸은 입력란 자리글자라서다. 넷을 다시 찍어도 바뀌는 것은 `agents-room` 과 `agents-crew-card` 둘뿐이다.
둘, **12월에 찍으면 머리 게가 겨울 모자를 쓴다.** `snowNow()` 가 `getMonth() === 11` 하나로
정하는 진짜 제품 상태라 지어낸 것은 아니지만, 리스팅 그림은 열두 달 걸려 있다.
중립적인 머리가 필요하면 **1월 이후에 다시 찍으면 된다.**

## 방 테마 추가

방은 **정사각형이 아니라 1.8:1 실내 비네트**다.
절차 원장은 `docs/room-authoring.md`. 매번 새로 조사하지 않는다.

- 배경 투명화를 시도하지 않는다. 여러 번 실패했다
- 방 이름은 상표를 피한다

## 마스코트

다섯 단계(장면)와 기본 그림: Quiet `float` · Typing `coding` · Working `snowball` · Burning `dozing` · Spent `stunned`.
정본은 `shop.js` 의 `SLOTS` 와 `webview.js` 의 `MASCOT_ART` 이고 시험이 둘을 대조한다.
**책상 그림 둘(`working`, `despair`)은 1.57.0(2026-12-23)에 사용자가 버렸다. 다시 넣지 않는다.**
**`sleep`(침대) · `digging`(100K 곡괭이) · `stocking`(첫 양말)은 1.58.0(2026-12-24)에 사용자가 품질을 이유로 판매를 내렸고, 1.58.2(같은 날)에 사용자가 산 사람에게서도 빼라고 했다. 다시 넣지 않는다.**
산 사람도 이제 그 장면의 기본 그림을 본다. 기록(`owned`·`spent`)은 `shop.js` 의 `RETIRED` 가 그대로 지키고 잔액도 안 움직인다. 환불은 없다. 그림 파일과 배선도 뺐다.
패널 테마는 다르다. 판매를 내린 테마는 산 사람이 계속 입는다(2026-11-28). 둘을 서로 맞추지 않는다.
**에이전트 외형의 첫 양말 `crab_stocking` 도 1.58.1(2026-12-24)에 같은 이유로 뺐다.** 공짜라 산 사람이 없어서 시트째 지웠다(`sprites.js`, `sprite-data.js`, `sprite-bbox.json`). 두 번째 양말 `merry` 는 상점과 외형 양쪽에 남는다.
그림은 사용자가 준다. 새 그림은 GIF 를 잉크에 맞춰 자르고 투명 여백만 붙여 몸 높이를 기존 그림과 맞춘다
(`tools/fit-mascot.mjs --pad`, 픽셀은 안 건드림). 이모지·SF Symbol을 쓰지 않는다.
**1.60.0(2026-12-24)에 사용자가 준 그림 둘을 넣었다.** 붕어빵 먹는 클로드는 Quiet 장면의 둘째 칸 `fishbun`(8프레임이라 10K)이자 공짜 에이전트 외형 `crab_fishbun` 이다.
장터 좌판 클로드는 상점 문 그림 `hero-stall.png`(움직이는 APNG)이고, 동작 줄이기 설정에서는 첫 프레임 `hero-stall-still.png` 가 대신 선다. 옛 `hero-shop.png` 는 지웠다.
**그 그림의 검은 바탕은 1.60.2(2026-12-30)에 투명으로 바꿨다.** 사용자가 카드 위의 검은 상자를 보고 「트랜스페어런트가 안 되어 있음」이라고 했다. 가장자리에서 이어지는 검은 영역과 틈(다리 사이, 등불 고리)으로 보이는 검은 영역을 지우고, 얼굴에 둘러싸인 눈만 남겼다(네 프레임 모두). 원본 GIF 는 검은 바탕 그대로 `docs/sprite-sources/` 에 있다.
**큰 마스코트는 패널을 접으면(머리의 꺾쇠) 숨는다.** 「체크했는데 안 나온다」면 접힘부터 본다(2026-12-30, 회사 PC). 그때 접어도 카드가 안 줄어서 접힌 줄 몰랐다. 1.60.3 부터 접으면 카드가 막대 셋만 남기고 확 줄어든다(300px 사이드바에서 1292 -> 246).

## 크리스마스 선물 (2026 한정, 1.59.0)

헤더 말풍선의 하트 자리에 픽셀 선물 상자가 뜨고, 누르면 상자가 열리며 **122,500 크레딧**과 영문 편지가 나온다.
기간은 **읽는 사람 PC 의 현지 날짜로 2026-12-24 부터 2027-01-01 까지**(양 끝 포함)이고 **PC 하나(크레딧 원장 하나)에 한 번**이다.
2027-01-02 부터는 호스트가 상자를 아예 내보내지 않으므로 코드를 지우지 않아도 저절로 사라진다. 지울 때는 아래를 한꺼번에 뺀다.

| 무엇 | 어디 |
|---|---|
| 기간·수령 판정·금액·편지 문구·메일 주소 | `gift.js` (호스트, 순수 모듈) |
| 원장 기록 `gift: { 'xmas-2026': 1 }` 의 정리·병합·잔액 항 | `credits.js` (`gift.clean` / `merge` / `netOf`) |
| 메시지 `openGift`·`giftMail`, 푸시의 `gift` | `extension.js` |
| 여는 장면 (승인된 시안 `docs/xmas-gift-mockup/` A안을 그대로 옮김) | `giftscene.js` (웹뷰), `styles.js` 맨 끝 `.gx` 블록 |
| 말풍선의 네 번째 상태, 헤더 잔액 붙잡기 | `webview.js` (`renderBubble`, `settleGiftHeader`) |
| 글리프·그림 | `icons.js` 의 `gift`, `mascot-merry-still.png`, `mascot-snowball-still.png` |
| 시험 | `test/gift.test.js`, `test/host.test.js` 의 gift 넷, `test/webview/games/_gift.js` |

**금액은 기록에 없다.** 기록은 「이 PC 가 열었다」는 고정 키 하나이고 병합은 합집합이라, 창 두 개가 동시에 눌러도 키는 하나고 잔액에는 `gift.netOf` 가 한 번만 더한다.
**편지의 메일 주소는 사용자가 이 편지에만 쓰라고 준 것이다.** 로그·공유 서버·다른 화면에 내보내지 않는다.
웹뷰 시험 하네스는 선물 시계를 6월로 고정한다(`table.test.js`, `GIFT_AT`). 안 그러면 기간 중에 돌린 시험에서 모든 헤더에 상자가 뜬다.
**VS Code 는 모든 웹뷰에 `img { max-width:100%; max-height:100% }` 를 넣는다(1.60.1, 2026-12-24).** 두 클로드 그림은 일부러 몸통 상자보다 크게, 음수 위치로 놓기 때문에
그 규칙이 그림을 상자 크기로 줄이고 눈 아래로 가라앉혔다. 1.59.0 의 「너무 작다」와 1.60.0 의 「위치가 엉망」이 둘 다 이것이었다. 크롬에는 그 규칙이 없어 시안과 촬영 도구에서는 멀쩡했다.
지금은 `.gx-cl img` 가 둘 다 `none` 으로 풀고, `test/panel-css.test.js` 가 상자 밖에 놓인 그림이 그 규칙을 푸는지 막는다. `tools/shoot-panels.mjs` 도 모든 샷에 같은 규칙(`VSCODE_DEFAULTS`)을 넣지만, 선물 장면 자체는 그 도구로 찍지 않는다.
두 클로드가 등장하기 전 기다리는 자리도 패널 폭에서 구한다(`run.castOff`). 고정 170px 일 때는 넓은 패널에서 1초쯤 카드 안에 서 있었다.
배율은 좁은 패널에서 1 아래로도 내려가 카드 안에 들어간다(최소 0.3, 최대 2).

## 탄광 광부 (1.60.0)

**탄광의 곡괭이 클로드는 사용자가 준 그림이다(2026-12-24).** 원본 `docs/sprite-sources/mine-pick.gif`(4프레임)를 같은 사각형으로 잘라
`mine-swing.png`(한 칸 126x106, 화면에서는 63x53 CSS px)로 구웠다. 옛 `mine-dig.png` 는 지웠다. 자르는 사각형과 타격점 실측은 `games/mine/tools.js` 주석에 있다.
**등급별 곡괭이 그림(옛 `.mn-pick`, PICKS, 빛, 들어 올리기)은 뺐다.** 그림 속 광부가 자기 곡괭이를 들고 있어서 겹쳐 그릴 자리가 없다. 다시 넣지 않는다.
**업그레이드는 내려치는 속도다.** 한 번 휘두르는 시간은 호스트의 `tier`(0~10)가 정하고 1400ms 에서 450ms 까지 기하급수로 줄어든다(`games/mine/panel.js` 의 `MN_SWING`).
마스코트 단계(활동)는 휘두를지 쉴지만 정하고 속도는 안 건드린다. 등급 이름 판(`Iron pick 4/10`)·가격·사다리·돈은 그대로다.

---

## 검증

빌드 스텝이 없으므로 타입 체크나 번들 검증이 없다.
**확장을 실제로 로드해서 동작을 봐야 한다.** 상태바 갱신, 패널 렌더, 트랜스크립트 파싱을 눈으로 확인한다.

수백 MB짜리 트랜스크립트가 실제로 존재한다. 증분 파싱이 깨지지 않는지가 핵심 회귀 지점이다.
