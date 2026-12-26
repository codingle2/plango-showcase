# PlanGo Engineering Showcase

<div align="center">

<div align="right">
  <sub>👨‍💻 Solo Developer Project(1인 개발)</sub>
</div>

### 나만의 일정과 목표를 관리하는 올인원 플래너

일정 관리부터 목표 설정까지, 하나의 공간에서.

(테스트가 있어 구글 로그인 막아놨습니다. 카카오만 가능)<br>
(테스트가 있어 구글 로그인 막아놨습니다. 카카오만 가능)<br>
(테스트가 있어 구글 로그인 막아놨습니다. 카카오만 가능)<br>

<a href="https://plangoweb-production.up.railway.app/">
  <img src="https://img.shields.io/badge/🌐_Web_Service-2563EB?style=for-the-badge" />
</a>

<a href="#">
  <img src="https://img.shields.io/badge/📱_Mobile-Coming_Soon-999999?style=for-the-badge" />
</a>

<br/>

| Platform | Development Status |
|:---:|:---|
| Web | 🟡 CBT (Alpha Test) |
| Server | 🟡 Alpha Test |
| Android | 🔵 In Development |
| iOS | 🔵 In Development |

<br/>

### Web Application

<a href="https://plangoweb-production.up.railway.app/">
  <img src="./assets/mainimage.png" width="100%" alt="PlanGo Web Preview" />
</a>

### Mobile Application

**Currently in Development**

<img src="./assets/appimage.png" width="70%" alt="PlanGo Mobile Preview" />

</div>


Web, Admin, Mobile, Server로 이루어진 PlanGo를 **어떻게 설계했고, 무엇을 얻기 위해 무엇을 포기했는지** 정리한 저장소입니다. 서비스의 소스 코드는 비공개이며, 설계를 뒷받침하는 파일 7개만 원본 그대로 옮겼습니다.


| 처음 오셨다면 | |
| --- | --- |
| 서비스가 궁금할 때 | [PlanGo 플랫폼 소개](PLATFORM.md) |
| 5분만 볼 때 | [Technical Decisions의 요약표](docs/decisions/technical-decisions.md) → [`sync_service.dart`](examples/mobile/sync_service.dart) |
| 전체 구조를 볼 때 | [System Overview](docs/architecture/system-overview.md) → [Data Flow](docs/architecture/data-flow.md) |

## 1. 프로젝트 소개

PlanGo는 목표를 마일스톤과 일정으로 나누어 실행하게 돕는 플래너입니다. 완성한 계획은 템플릿으로 공유하고, 다른 사람의 계획을 가져와 내 날짜에 맞게 고칠 수 있습니다.

기능은 익숙하지만 조건을 합치면 시스템 문제가 됩니다. 같은 일정을 **연결이 끊긴 휴대폰과 웹에서 함께 고칠 수 있어야 하고**, 언어가 다른 앱들이 하나의 제품처럼 보여야 하며, 사용자가 쓴 내용은 어떤 경우에도 조용히 사라지면 안 됩니다.

## 2. 프로젝트의 핵심 목표

| 목표 | 설계에 준 영향 |
| --- | --- |
| **연결이 없어도 쓸 수 있다** | 앱은 네트워크가 아니라 기기 DB를 기준으로 동작한다 (Offline-First) |
| **사용자의 입력을 조용히 버리지 않는다** | 덮어쓰기 전에 충돌을 찾고, 거절할 때는 이유를 알린다 |
| **규칙의 기준은 하나다** | 한도와 충돌은 서버만 확정하고, 화면은 안내만 한다 |
| **코드가 아니라 약속을 공유한다** | Vue와 Flutter는 디자인 값과 API 계약(API Contract)을 함께 쓴다 |

## 3. 시스템 아키텍처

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

클라이언트에서 PostgreSQL로 가는 선이 없습니다. 직접 연결하는 것은 로그인뿐이고, 데이터는 모두 서버의 검증을 거칩니다. 각 시스템의 책임과 배포 구성은 [System Overview](docs/architecture/system-overview.md)에 있습니다.

## 4. 기술 스택

| 영역 | 기술 | 구조 |
| --- | --- | --- |
| Web | Vue 3, TypeScript, Pinia, Vite | Feature-Sliced Design(FSD) |
| Admin | Vue 3, TypeScript, Vue Router, Vite | FSD |
| Server | NestJS, TypeScript, zod | 기능별 폴더, Controller · Service · Repository |
| Mobile | Flutter, Dart, sqflite | Feature-first, Offline-First |
| Database | PostgreSQL(서버), SQLite(앱) | 기준과 작업 공간의 분리 |
| Infrastructure | Supabase(PostgreSQL, Auth), GitHub Actions 워크플로 | 앱별 독립 빌드. 호스팅 서비스는 미정 |
| 공통 | Design Tokens, OpenAPI 3.1 | npm workspaces 모노레포 |
| Test | Vitest, PGlite(내장 PostgreSQL), flutter_test | 실제 migration과 HTTP 요청으로 검사 |

## 5. Web / Admin / Server / Mobile의 역할

| 영역 | 맡는 일 | 설계에서 가장 신경 쓴 점 |
| --- | --- | --- |
| [**Web**](docs/architecture/web-architecture.md) | 넓은 화면에서 계획하기, 템플릿 마켓 | 화면이 저장 과정을 모르게 하고, 의존 방향을 도구로 검사 |
| [**Admin**](docs/architecture/admin-architecture.md) | 신고 처리, 서비스 상태 확인 | 조회 조건은 주소에, 모든 변경에는 처리 기록을 |
| [**Server**](docs/architecture/server-architecture.md) | 규칙의 최종 판단, 저장, 동기화 | 여러 항목의 변경을 한 트랜잭션으로 처리 |
| [**Mobile**](docs/architecture/mobile-architecture.md) | 이동 중 확인과 수정, 오프라인 편집 | 데이터와 보낼 변경을 함께 저장하고 순서대로 전송 |

## 6. 주요 기술적 의사결정

| 결정 | 얻은 것 | 감수한 것 |
| --- | --- | --- |
| [앱은 Outbox, 웹은 차이 비교](docs/decisions/technical-decisions.md#d7) | 환경에 맞는 복잡도 | 두 전략을 모두 이해하고 테스트 |
| [버전 비교와 두 단계 재전송 확인](docs/decisions/technical-decisions.md#d8) | 덮어쓰기와 중복 저장 방지 | 사용자가 골라야 할 때가 있음 |
| [변경 묶음 하나를 한 트랜잭션으로](docs/decisions/technical-decisions.md#d9) | 일부만 저장된 상태가 없음 | 하나가 틀리면 묶음 전체를 거절 |
| [API 계약을 서버 코드에서 생성](docs/decisions/technical-decisions.md#d11) | 명세와 서버가 어긋나지 않음 | 생성 도구를 직접 유지 |
| [컴포넌트 대신 디자인 값을 공유](docs/decisions/technical-decisions.md#d3) | 플랫폼에 맞는 화면과 같은 인상 | 비슷한 컴포넌트를 여러 번 구현 |

12개 결정의 배경, 검토한 선택지, 한계는 [Technical Decisions](docs/decisions/technical-decisions.md)에 있습니다.

## 7. 대표 구현 사례

앞의 세 파일은 **"여러 기기의 데이터를 어떻게 맞추는가"** 라는 한 문제를 앱, 서버, 웹에서 각각 푼 코드입니다.

| 파일 | 보여주는 것 | 설계 설명 |
| --- | --- | --- |
| [mobile/sync_service.dart](examples/mobile/sync_service.dart) | 막힌 변경과 이어진 것만 멈추고 나머지는 계속 보내는 동기화 | [Mobile](docs/architecture/mobile-architecture.md#서버와의-동기화) |
| [server/version-check.ts](examples/server/version-check.ts) | 다른 기기와의 충돌과 단순 재전송을 구분 | [결정 8](docs/decisions/technical-decisions.md#d8) |
| [web/workspaceSyncService.ts](examples/web/workspaceSyncService.ts) | 마지막 저장과 비교해 바뀐 항목만 찾는 순수 함수 | [Data Flow](docs/architecture/data-flow.md#1-web--server--database) |
| [web/PlannerScheduleCard.vue](examples/web/PlannerScheduleCard.vue) | 그리는 컴포넌트와 업무 동작을 연결만 하는 FSD Feature | [Web](docs/architecture/web-architecture.md#ui와-업무-규칙의-분리) |
| [admin/useListPage.ts](examples/admin/useListPage.ts) | 검색 조건을 주소에 담고 타입을 선언에서 추론 | [Admin](docs/architecture/admin-architecture.md#데이터-관리-구조) |
| [server/holiday.controller.ts](examples/server/holiday.controller.ts) | 검증하고 넘기기만 하는 Controller | [Server](docs/architecture/server-architecture.md#계층별-책임) |
| [shared/design-tokens-generate.ts](examples/shared/design-tokens-generate.ts) | JSON 하나로 CSS, TypeScript, Dart를 만들고 글자 대비를 검사 | [결정 3](docs/decisions/technical-decisions.md#d3) |

실제 구현에서 **고치지 않고** 옮긴 발췌본입니다. 공개하지 않은 파일을 불러 쓰므로 이 저장소에서 단독으로 실행되지 않습니다.

## 8. 현재 구현 상태

2026년 12월 27일 기준이며, 정식 출시 전입니다.

| 상태 | 내용 |
| --- | --- |
| **구현됨** | Web, Admin, Server, Mobile의 주요 기능. 오프라인 편집과 동기화, 충돌 해결, 디자인 토큰, API 계약 생성 |
| **부분 구현** | Web의 변경분 동기화(휴지통 복구에만 적용), Dart 모델(명세를 보고 직접 작성), 여러 서버 운영 대비 |
| **구현했으나 실제 환경에서 검증 전** | 실제 계정 로그인, 운영 DB 연동, 실제 결제와 환불, iOS 실행, CI 워크플로 실행 |
| **미정 · 만들지 않음** | 호스팅 서비스와 자동 배포, 실시간 수신, 백그라운드 동기화 |

서버와 동기화는 테스트용 DB에서, 모바일 앱은 Android 에뮬레이터에서 확인했습니다. 사용자 수나 성능처럼 측정하지 않은 값은 적지 않았습니다.

## 9. 프로젝트에서 해결한 기술적 문제

**응답만 끊긴 저장이 충돌로 보이는 문제**
서버는 저장했는데 응답을 잃으면, 다시 보낸 요청은 버전이 달라 충돌로 거절됩니다. 요청 번호로 처음 결과를 돌려주고, 번호가 없는 요청은 내용이 똑같은지 비교해 구분했습니다. → [결정 8](docs/decisions/technical-decisions.md#d8)

**충돌 하나가 모든 동기화를 막는 문제**
Outbox를 순서대로만 보내면 첫 번째 충돌에서 전체가 멈춥니다. 막힌 항목과 연결된 변경만 남기고, 관계없는 변경은 앞질러 보냅니다. → [Mobile](docs/architecture/mobile-architecture.md#서버와의-동기화)

**영구 삭제된 데이터가 다른 기기에 남는 문제**
"바뀐 것만 받기"에는 사라진 항목이 나타나지 않습니다. 삭제 기록을 일정 기간 보관해 함께 보내고, 너무 오래 쉰 기기에는 전체를 다시 받게 했습니다. → [Data Model](docs/database/data-model-overview.md#삭제의-세-단계)

**순서 때문에 올바른 변경이 거절되는 문제**
일정을 옮기고 새로 넣는 동작을 하나씩 검사하면 중간 상태가 한도를 넘을 수 있습니다. 모두 저장한 뒤 최종 상태로 검사하고, 어긋나면 되돌립니다. → [Server](docs/architecture/server-architecture.md#트랜잭션과-데이터-일관성)

**디자인 값이 바뀌면서 글자가 읽히지 않는 문제**
테마마다 색을 눈으로 확인하는 대신, 토큰을 생성할 때 글자와 배경의 대비를 계산해 기준보다 낮으면 실패하게 했습니다. → [결정 3](docs/decisions/technical-decisions.md#d3)

## 10. 공개 범위 안내

이 저장소는 **공개보다 비공개를 기본값으로** 합니다.

| 공개 | 비공개 |
| --- | --- |
| 아키텍처와 데이터 흐름, 기술적 의사결정, 개념 수준의 데이터 모델 | 전체 소스 코드와 Git 이력 |
| 설계를 보여주는 코드 7개 | 인증, 권한, 결제, 구독의 구현 |
| 구현 상태와 알려진 한계 | DB 테이블 정의, 접근 정책, migration |
| | 전체 API 명세, 환경 설정, 배포 정보 |

### 문서 목록

- 아키텍처: [System Overview](docs/architecture/system-overview.md) · [Web](docs/architecture/web-architecture.md) · [Admin](docs/architecture/admin-architecture.md) · [Server](docs/architecture/server-architecture.md) · [Mobile](docs/architecture/mobile-architecture.md) · [Data Flow](docs/architecture/data-flow.md)
- 설계 판단: [Technical Decisions](docs/decisions/technical-decisions.md) · [Data Model Overview](docs/database/data-model-overview.md)
- 다이어그램 원본: [System Context](docs/diagrams/system-context.mmd) · [Deployment](docs/diagrams/deployment.mmd) · [Data Flow](docs/diagrams/data-flow.mmd)

오픈소스 라이선스를 적용하지 않습니다. 이용 조건은 [LICENSE.md](LICENSE.md)에 있습니다.
