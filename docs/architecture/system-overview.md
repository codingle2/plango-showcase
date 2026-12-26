# System Overview

PlanGo는 클라이언트 세 개(Web, Mobile, Admin)와 서버 하나로 이루어져 있습니다. 이 문서는 각 시스템이 **무엇을 책임지고, 무엇을 책임지지 않는지**를 설명합니다.

2026년 12월 27일의 코드를 기준으로 썼습니다. 만들지 않은 부분에는 `설계 예정`이나 `미정`이라고 표시했습니다.

## 시스템 구성

```mermaid
flowchart LR
  User["사용자"]
  Operator["운영자"]
  subgraph Clients["클라이언트"]
    Web["Web<br/>Vue 3"]
    Mobile["Mobile<br/>Flutter"]
    Admin["Admin<br/>Vue 3"]
  end
  Local[("기기 DB<br/>SQLite")]
  API["Server<br/>NestJS"]
  DB[("PostgreSQL<br/>Supabase")]
  Auth["로그인<br/>Supabase Auth"]
  Pay["결제 대행사<br/>앱 스토어"]
  User --> Web
  User --> Mobile
  Operator --> Admin
  Mobile <--> Local
  Web --> API
  Mobile --> API
  Admin --> API
  API --> DB
  API --> Pay
  Clients -. "로그인만 직접 연결" .-> Auth
```

원본: [system-context.mmd](../diagrams/system-context.mmd)

이 그림에서 가장 중요한 것은 **없는 선**입니다. 클라이언트에서 PostgreSQL로 가는 선이 없습니다. Supabase는 브라우저가 DB를 직접 읽는 방식도 제공하지만 PlanGo는 로그인에만 직접 연결하고, 데이터는 모두 서버를 거칩니다.

## 설계 원칙

1. **판단은 서버에서 한 번만 한다.** 이용 한도, 충돌, 접근 여부는 서버가 정합니다. 화면에도 같은 검사가 있지만 미리 안내하기 위한 것입니다.
2. **코드가 아니라 약속을 공유한다.** Vue와 Flutter는 컴포넌트를 함께 쓸 수 없습니다. 대신 디자인 값과 API 계약을 공유합니다.
3. **사용자가 쓴 내용을 조용히 버리지 않는다.** 저장하지 못했으면 이유를 알리고, 앱에서는 어느 쪽을 남길지 고르게 합니다.
4. **필요해질 때까지 시스템을 늘리지 않는다.** 예약 작업과 상태 기록은 이미 있는 서버와 PostgreSQL로 처리합니다. 바꿔야 할 조건은 미리 적어 둡니다.

## 각 시스템의 책임과 경계

| 시스템 | 책임 | 책임지지 않는 것 |
| --- | --- | --- |
| **Web** | 넓은 화면의 일정·목표 편집, 템플릿 마켓, 통계 | 개인 데이터를 브라우저에 보관하지 않는다 |
| **Mobile** | 연결 없이도 되는 편집, 서버와 동기화, 충돌 해결 화면 | 이용 한도를 스스로 확정하지 않는다 |
| **Admin** | 신고 처리, 사용자와 구독 관리, 서비스 상태 확인 | 사용자의 일정·목표·메모 내용을 보여주지 않는다 |
| **Server** | 입력 검증, 규칙 판단, 저장, 동기화, 예약 작업 | 화면의 모양과 문장 배치에 관여하지 않는다 |
| **PostgreSQL** | 데이터의 기준, 트랜잭션, 참조 무결성, 버전 증가 | 업무 규칙 전체를 떠맡지 않는다 |
| **SQLite** | 기기에서 보는 데이터의 사본, 보내지 못한 변경 | 여러 기기 사이의 기준이 되지 않는다 |

경계를 이렇게 나누면 "이 규칙은 어디에 있나?"라는 질문의 답이 하나로 정해집니다. 예를 들어 공휴일의 반복 규칙은 서버만 계산합니다. Web과 Mobile은 계산된 날짜를 받아 표시하므로, 윤년 처리 같은 규칙이 두 언어에서 어긋날 일이 없습니다. ([입력을 받는 코드](../../examples/server/holiday.controller.ts))

## 시스템 간 의존성

네 앱은 한 저장소에 있지만 **서로의 코드를 불러 쓰지 않습니다.** 앱 사이에 오가는 것은 자동으로 만든 결과물뿐입니다.

```mermaid
flowchart TB
  Tokens["디자인 토큰<br/>tokens.json"]
  Server["Server<br/>라우트 · zod 스키마 · 반환 타입"]
  Contract["API 계약<br/>OpenAPI · TypeScript 타입"]
  Web["Web"]
  Admin["Admin"]
  Mobile["Mobile"]
  Server -- "자동 생성" --> Contract
  Tokens -- "CSS 변수" --> Web
  Tokens -- "CSS 변수" --> Admin
  Tokens -- "Dart 상수" --> Mobile
  Contract -- "타입" --> Web
  Contract -- "타입" --> Admin
  Contract -. "모델을 직접 만들 때의 기준" .-> Mobile
```

- **방향이 한쪽입니다.** 서버 코드가 계약을 만들고, 계약이 클라이언트의 타입을 정합니다. 클라이언트에 필요한 값이 없으면 화면에서 타입을 덧붙이지 않고 서버를 먼저 고칩니다.
- **생성된 파일은 직접 고치지 않습니다.** 원본에서 다시 만든 결과와 비교하는 검사를 CI 워크플로에 넣었습니다.
- **점선 하나가 약한 고리입니다.** Mobile의 Dart 모델은 명세를 보고 사람이 작성합니다. Web처럼 타입 검사로 차이를 바로 찾지 못합니다.

## 데이터가 이동하는 과정

| 흐름 | 요약 |
| --- | --- |
| Web → Server → DB | 화면을 먼저 바꾸고, 바뀐 항목만 모아 한 요청으로 저장 |
| Admin → Server → DB | 조건에 맞는 목록을 조회하고, 사유와 함께 조치. 변경과 기록을 한 트랜잭션으로 저장 |
| Mobile → SQLite | 데이터와 보낼 변경을 한 트랜잭션으로 저장. 네트워크를 기다리지 않음 |
| Mobile ↔ Server | 쌓인 변경을 순서대로 보낸 뒤, 마지막으로 받은 번호 이후의 변경만 받음 |

단계별 설명과 실패했을 때의 처리는 [Data Flow](data-flow.md)에 있습니다.

## 외부 서비스

| 서비스 | 쓰는 곳 | 경계 |
| --- | --- | --- |
| Supabase PostgreSQL | Server | 서버만 연결한다 |
| Supabase Auth | 모든 클라이언트 | 카카오·구글 로그인. 클라이언트가 Supabase를 직접 부르는 유일한 경우다 |
| 결제 대행사 | Server, Web | 결과는 서버가 직접 확인한다 |
| App Store, Google Play | Server, Mobile | 앱이 보낸 결과를 믿지 않고 서버가 스토어에 다시 묻는다 |
| 광고 SDK | Mobile | 표시할지는 서버가 준 값으로 정한다 |

서버에서 외부 결제와 스토어는 추상 클래스 뒤에 있습니다. 테스트에서는 가짜 구현으로 바꾸므로 외부 서비스 없이 전체 흐름을 검사할 수 있습니다. 실제 연동 코드는 공개하지 않습니다.

## 배포 구성

`배포 단위는 구현됨, 호스팅 서비스는 미정`

```mermaid
flowchart LR
  subgraph Repo["모노레포 (비공개)"]
    WebSrc["apps/web"]
    AdminSrc["apps/admin"]
    ApiSrc["apps/api"]
    MobileSrc["apps/mobile"]
    Sql["DB migration"]
  end
  subgraph Undecided["배포 대상 (호스팅 서비스 미정)"]
    WebHost["정적 호스팅"]
    AdminHost["정적 호스팅<br/>Web과 다른 주소"]
    Node["Node.js 22 서버"]
  end
  Store["App Store<br/>Google Play"]
  Supabase[("Supabase<br/>PostgreSQL · Auth")]
  WebSrc -. "정적 파일" .-> WebHost
  AdminSrc -. "정적 파일" .-> AdminHost
  ApiSrc -. "서버 빌드" .-> Node
  MobileSrc -. "앱 번들" .-> Store
  Sql -- "사람이 직접 적용" --> Supabase
  Node -.-> Supabase
```

원본: [deployment.mmd](../diagrams/deployment.mmd). 점선은 아직 실제로 배포하지 않은 경로입니다.

네 앱의 빌드 결과는 서로 독립적입니다. 한 앱만 고쳤으면 그 앱만 배포합니다. API가 바뀌었을 때만 순서를 지킵니다.

```mermaid
flowchart LR
  Migration["1. DB migration"] --> Api["2. Server"] --> Front["3. Web · Admin"] --> App["4. Mobile"]
```

이 순서가 필요한 이유는 **앱의 옛 버전이 계속 남기 때문**입니다. 웹은 새로고침하면 새 버전이 되지만 앱은 사용자가 업데이트해야 합니다. 그래서 API는 응답 필드를 없애거나 뜻을 바꾸지 않고 추가만 합니다. 서버는 필요한 migration이 적용되지 않은 DB를 만나면 시작하지 않습니다.

## 품질을 지키는 장치

| 장치 | 막는 문제 | 상태 |
| --- | --- | --- |
| 레이어 방향 ESLint 규칙 | 아래 레이어가 위 레이어를 불러 쓰는 순환 | 구현됨 |
| 계약 비교 검사 | 서버를 고치고 명세를 갱신하지 않은 경우 | 구현됨 |
| 토큰 비교와 대비 검사 | 색을 바꾼 뒤 글자가 읽히지 않는 경우 | 구현됨 |
| 내장 PostgreSQL 테스트 | 가짜 객체로는 찾지 못하는 SQL과 트랜잭션 오류 | 구현됨 |
| 앱별 CI 워크플로 | 관련 없는 앱까지 매번 검사하는 낭비 | 작성됨, 실제 실행은 확인 전 |

## 더 읽기

- 영역별: [Web](web-architecture.md) · [Admin](admin-architecture.md) · [Server](server-architecture.md) · [Mobile](mobile-architecture.md)
- [Data Flow](data-flow.md) · [Data Model](../database/data-model-overview.md) · [Technical Decisions](../decisions/technical-decisions.md)
