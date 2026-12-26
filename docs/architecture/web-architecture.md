# Web Architecture

Vue 3와 TypeScript로 만든 사용자 웹입니다. 화면 하나에서 일정, 목표, 분류, 구독 정보를 함께 쓰므로 **화면이 늘어도 코드의 의존 관계가 엉키지 않게 하는 것**이 이 구조의 목표입니다.

## 디렉터리 구조

[Feature-Sliced Design(FSD)](https://feature-sliced.design/)의 여섯 레이어를 씁니다. 실제 폴더에서 주요 항목만 옮겼습니다.

```text
src/
├── app/        시작 코드, 전역 스타일, 로그인 상태에 따른 화면 전환
├── pages/      calendar, goals, market, my-templates, notes, statistics, trash …
├── widgets/    sidebar, day-planner, goal-detail, command-palette, onboarding …
├── features/   schedule, goal, note, import-template, edit-template …
├── entities/   planner, schedule, goal, template, subscription, holiday, session
└── shared/     ui(공통 컴포넌트), lib(도구), api(서버 통신), config
```

| 레이어 | 여기에 두는 기준 |
| --- | --- |
| `pages` | 메뉴 하나에 해당하는 화면. 아래 조각을 배치한다 |
| `widgets` | 여러 기능을 묶은 큰 조각. 하루 플래너, 목표 상세 |
| `features` | 사용자가 하는 행동 하나. 일정 수정, 템플릿 가져오기 |
| `entities` | 서비스가 다루는 대상과 상태. 일정, 목표, 구독 |
| `shared` | PlanGo를 몰라도 되는 코드. 버튼, 날짜 계산, HTTP 통신 |

## FSD를 적용한 방식

위 레이어만 아래 레이어를 불러 쓸 수 있습니다.

```mermaid
flowchart LR
  app --> pages --> widgets --> features --> entities --> shared
```

규칙을 문서에만 적지 않고 **ESLint 오류로 만들었습니다.** 두 가지를 검사합니다.

1. 아래 레이어에서 위 레이어를 불러 쓰면 실패합니다.
2. 화면 파일(`.vue`)에서 HTTP 클라이언트나 Repository를 불러 쓰면 실패합니다. 타입만 가져오는 것은 허용합니다.

두 번째 규칙이 실제로 더 유용합니다. 화면에서 API를 바로 부르기 시작하면 로딩, 오류, 중복 요청 처리가 화면마다 달라지기 때문입니다.

## UI와 업무 규칙의 분리

일정 카드를 예로 들면 책임이 네 곳으로 나뉩니다.

```mermaid
flowchart TB
  Card["PlannerScheduleCard<br/>features/schedule/ui"]
  View["ScheduleCard<br/>entities/schedule/ui"]
  Actions["useScheduleActions<br/>features/schedule/model"]
  Store["usePlanGoStore<br/>entities/planner/model"]
  Card -- "보여줄 값" --> View
  View -- "이벤트" --> Card
  Card -- "사용자의 행동" --> Actions
  Actions -- "데이터 변경" --> Store
  Store -- "분류, 목표, 마일스톤" --> Card
```

| 조각 | 아는 것 | 모르는 것 |
| --- | --- | --- |
| `ScheduleCard` | 일정을 어떻게 그리는지 | 스토어, 서버, 알림 |
| [`PlannerScheduleCard`](../../examples/web/PlannerScheduleCard.vue) | 어떤 데이터와 동작을 연결하는지 | 저장 방법, 화면의 세부 모양 |
| `useScheduleActions` | 완료, 미루기, 삭제의 결과를 어떻게 안내하는지 | 어느 화면에서 불렀는지 |
| `usePlanGoStore` | 하루 한도, 목표 기간 같은 규칙 | 토스트, 창 같은 화면 요소 |

이렇게 나눈 덕분에 캘린더, 마일스톤, 검색 결과가 같은 카드를 씁니다. 스토어는 한도를 넘으면 **오류를 던지기만** 합니다. 그 오류를 어떤 문장으로 보여줄지는 위 레이어가 정합니다. 저장 경로가 늘어나도 검사를 빠뜨리지 않습니다.

## 상태 관리 전략

상태를 모두 전역 스토어에 넣지 않고, **누가 함께 쓰는지**에 따라 위치를 정했습니다.

| 상태 | 두는 곳 | 이유 |
| --- | --- | --- |
| 일정, 목표, 마일스톤, 메모, 설정 | Pinia `usePlanGoStore` | 거의 모든 화면이 같은 데이터를 읽고 고친다 |
| 저장 상태와 비교 기준 | Pinia `useWorkspaceSyncStore` | 화면이 저장 과정을 몰라도 되게 데이터와 나눴다 |
| 구독, 마켓, 공휴일 | 대상별 Pinia 스토어 | 여러 화면이 함께 읽는다 |
| 검색 조건, 열린 창 | Composable | 그 화면을 벗어나면 필요 없다 |
| 개인 데이터의 영구 보관 | 두지 않음 | 공용 컴퓨터에 일정이 남지 않게 한다 |

데이터 스토어와 저장 스토어를 나눈 것이 핵심입니다. 화면의 동작은 `usePlanGoStore`만 바꾸고 **"저장해야 한다"는 표시를 하지 않습니다.** 저장 스토어가 변화를 지켜보다가 마지막 저장과 비교해 바뀐 항목을 찾습니다. 새 기능을 추가해도 저장 코드를 함께 고칠 필요가 없습니다.

비교는 화면이나 네트워크를 모르는 [순수 함수](../../examples/web/workspaceSyncService.ts)로 분리했습니다.

## 공통 컴포넌트 설계

`shared/ui`에는 PlanGo의 업무를 모르는 컴포넌트만 둡니다.

- **BaseModal**: 제목과 버튼은 고정하고 내용만 스크롤합니다. 닫기 버튼, 바깥 클릭, Esc를 모두 `close` 이벤트 하나로 알리므로 쓰는 쪽은 닫히는 이유를 구분하지 않아도 됩니다.
- **BaseSelect, TimePicker, MonthYearPicker**: 위치 계산과 바깥 클릭 처리를 `usePopover`로 공유합니다. 화면 아래 공간이 부족하면 위로 열립니다.
- **LimitInput**: 한글을 조합하는 중에도 글자 수를 정확히 셉니다.
- **CardCarousel**: 좌우 버튼과 쪽 표시가 실제 스크롤 위치를 따라갑니다.

여러 창이 겹쳤을 때 Esc가 **맨 위 창만** 닫도록 열린 창을 공용 스택으로 관리합니다. 브라우저 뒤로가기도 같은 스택을 써서, 창이 떠 있으면 화면을 옮기지 않고 창을 닫습니다.

색과 간격은 [디자인 토큰](../../examples/shared/design-tokens-generate.ts)에서 만든 CSS 변수만 씁니다.

## API 통신 구조

```mermaid
flowchart LR
  View[".vue"] --> Model["Store · Composable"] --> Provider["repositoryProvider"] --> Repo["Repository"] --> Http["HttpClient"] --> API["Server"]
```

| 단계 | 책임 |
| --- | --- |
| `HttpClient` | 요청을 보내고, 실패를 `ApiError` 하나로 바꾼다. 연결 문제인지 버전 충돌인지 구분할 수 있다 |
| `Repository` | 주소와 응답 형태를 안다. 응답 타입은 서버에서 자동 생성한 것을 쓴다 |
| `repositoryProvider` | Repository를 만들어 준다. 테스트에서는 여기서 가짜로 바꾼다 |
| `Store`, `Composable` | 로딩과 오류 상태, 늦게 온 응답 버리기, 화면에 줄 형태 |

좋아요처럼 빠르게 눌렀다 취소하는 버튼은 화면만 먼저 바꾸고, 잠시 뒤 **마지막 상태만** 보냅니다. 처음 상태로 돌아왔으면 요청하지 않습니다.

## 현재 구현 수준과 한계

| 항목 | 상태 |
| --- | --- |
| FSD 여섯 레이어, 의존 방향 검사 | 구현됨 |
| 자동 저장, 재시도, 충돌 시 최신 내용으로 복구 | 구현됨 |
| 브라우저 방문 기록과 연결된 뒤로가기 | 구현됨. Router 없이 직접 관리하며 화면마다 고유한 주소는 없다 |
| 바뀐 것만 받는 동기화 | 부분 구현. 휴지통 복구에만 쓰고, 나머지는 전체를 받는다 |
| 창 안에서만 Tab이 움직이는 포커스 관리 | 만들지 않음 |
| 오프라인 편집 | 의도적으로 제외. [결정 7](../decisions/technical-decisions.md#d7) |
