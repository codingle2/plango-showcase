# PlanGo Engineering Showcase

<div align="right">
  <sub>👨‍💻 Solo Developer Project (1인 개발)</sub>
</div>

<div align="center">

### 목표를 실행 가능한 일정으로 바꾸는 올인원 플래너

일정 관리부터 목표 설정, 계획 공유까지 하나의 공간에서.

<a href="https://plango.ai.kr/">
  <img src="https://img.shields.io/badge/🌐_Web_Service-2563EB?style=for-the-badge" alt="Web Service" />
</a>
<a href="#mobile-application">
  <img src="https://img.shields.io/badge/📱_Mobile-Coming_Soon-999999?style=for-the-badge" alt="Mobile Coming Soon" />
</a>

<br />

| Platform | Development Status |
|:---:|:---|
| Web | 🟡 CBT (Alpha Test) |
| Server | 🟡 Alpha Test |
| Android | 🔵 In Development |
| iOS | 🔵 In Development |

<br />

### Web Application

<a href="https://plango.ai.kr/">
  <img src="./assets/mainimage.png" width="100%" alt="PlanGo Main Dashboard Preview" />
</a>

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Calendar</strong><br />
      <img src="./assets/calendarimage.png" width="100%" alt="PlanGo Calendar Preview" />
    </td>
    <td align="center" width="50%">
      <strong>Marketplace</strong><br />
      <img src="./assets/marketimage.png" width="100%" alt="PlanGo Marketplace Preview" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Marketplace Categories</strong><br />
      <img src="./assets/marketcategoryimage.png" width="100%" alt="PlanGo Marketplace Categories Preview" />
    </td>
    <td align="center" width="50%">
      <strong>Template Detail</strong><br />
      <img src="./assets/templateimage.png" width="100%" alt="PlanGo Template Preview" />
    </td>
  </tr>
</table>

<a id="mobile-application"></a>
### Mobile Application

**Currently in Development**

<img src="./assets/appimage.png" width="70%" alt="PlanGo Mobile Preview" />

</div>

PlanGo는 목표를 마일스톤과 일정으로 나누어 실행하고, 완성한 계획을 템플릿으로 공유할 수 있는 플래너입니다.

이 저장소는 Web, Admin, Mobile, Server로 이루어진 PlanGo를 **어떻게 설계했고, 무엇을 얻기 위해 무엇을 포기했는지** 정리한 엔지니어링 쇼케이스입니다. 서비스 소스 코드는 비공개이며, 설계를 뒷받침하는 파일 7개만 원본 그대로 옮겼습니다.

## 처음 오셨다면

| 보고 싶은 내용 | 추천 경로 |
|---|---|
| 서비스가 궁금할 때 | [플랫폼 소개](#1-플랫폼-소개) |
| 5분만 볼 때 | [Technical Decisions 요약표](docs/decisions/technical-decisions.md) → [`sync_service.dart`](examples/mobile/sync_service.dart) |
| 전체 구조를 볼 때 | [System Overview](docs/architecture/system-overview.md) → [Data Flow](docs/architecture/data-flow.md) |
| 코드 예제를 볼 때 | [대표 구현 사례](#7-대표-구현-사례) |

---

## 1. 플랫폼 소개

### 풀려는 문제

"3개월 안에 자격증 따기" 같은 목표를 적는 일은 쉽습니다. 어려운 것은 그다음입니다. 이번 주에 무엇을 해야 하는지 정하려면 목표를 단계로 나누고, 단계마다 일정을 잡고, 날짜를 맞춰야 합니다.

PlanGo는 **목표와 오늘 할 일 사이를 잇는 것**에 집중합니다.

1. **목표, 마일스톤, 일정을 연결합니다.** 마일스톤을 하나씩 끝내면 목표의 진행률이 올라갑니다. 마일스톤이 없는 목표는 연결된 일정의 완료율로 계산합니다.
2. **다른 사람의 계획을 가져와 시작합니다.** 목표 하나에 포함된 마일스톤과 일정을 템플릿으로 공유하고, 가져온 사람은 자신의 날짜에 맞게 자유롭게 수정할 수 있습니다.

### 누구를 위한 서비스인가

| 사용자 | 하려는 일 |
|---|---|
| 일정을 관리하려는 사람 | 오늘 할 일과 이번 달 일정을 한곳에서 확인합니다. |
| 목표를 이루고 싶은 사람 | 목표를 단계로 나누고 얼마나 진행했는지 확인합니다. |
| 계획을 잘 세우는 사람 | 완성한 계획을 템플릿으로 게시하고 다른 사람의 반응을 받습니다. |
| 운영자 | 신고를 처리하고 서비스에 문제가 없는지 확인합니다. |

직업이나 나이로 대상을 좁히지 않습니다.

### 핵심 흐름

```mermaid
flowchart LR
  Goal["목표 만들기"] --> Milestone["마일스톤으로<br/>나누기"] --> Schedule["일정 연결"] --> Check["하루 플래너에서<br/>체크"] --> Progress["진행률 확인"]
  Publish["목표를 템플릿으로<br/>게시"] --> Market["마켓에서<br/>미리보기"] --> Import["내 목표로<br/>가져오기"] --> Edit["자유롭게 수정"]
```

위 흐름은 계획을 실행하는 과정이고, 아래 흐름은 계획을 공유하는 과정입니다. 마켓에서 가져온 목표도 내 계획이 되어 실행 흐름으로 이어집니다.

처음 방문한 사용자는 관심 있는 공식 템플릿을 고르거나 빈 목표로 시작할 수 있습니다. 마켓은 로그인하지 않아도 둘러볼 수 있습니다.

### 주요 기능

#### 계획하고 실행하기

- **일정**: 하루, 기간, 반복, 여러 날짜 일정과 체크리스트를 관리합니다. 내일로 미루기, 고정, 순서 바꾸기를 지원합니다.
- **캘린더와 하루 플래너**: 한 달의 일정을 확인하면서 선택한 날짜의 일정을 바로 처리합니다. 목표에 속한 일정은 목표 색상으로 구분합니다.
- **목표와 마일스톤**: 단계별 상태(완료, 진행 중, 예정, 기간 지남)와 진행률을 확인합니다.
- **메모**: 색상을 고르고 중요한 메모를 고정할 수 있습니다.
- **공휴일과 기념일**: 운영자가 관리하며 웹과 앱에 같은 내용을 표시합니다.
- **휴지통**: 삭제한 항목을 7일 동안 복구할 수 있습니다. 목표와 함께 삭제한 마일스톤과 일정도 한 번에 복구합니다.

#### 계획을 나누기

- **마켓**: 카테고리, 최근 등록, 많이 가져간 템플릿을 기준으로 탐색하고 전체 내용을 미리 볼 수 있습니다.
- **가져오기**: 마일스톤, 일정, 체크리스트 중 가져올 항목을 선택하면 독립된 복사본이 만들어집니다. 원본이 바뀌어도 내 계획은 영향을 받지 않습니다.
- **게시와 버전**: 내 목표를 템플릿으로 게시하고 새 버전으로 수정할 수 있습니다.
- **반응**: 좋아요, 저장, 후기, 신고를 지원하며 여러 템플릿을 컬렉션으로 묶을 수 있습니다.

#### 돌아보기

- **통계**: 기간별 완료율과 지연된 일정을 확인합니다.
- **검색과 필터**: 이름, 분류, 중요도, 목표, 기간, 완료 여부로 일정을 찾습니다.

### 플랫폼마다 다른 역할

| 구분 | Web | Mobile | Admin |
|---|---|---|---|
| 어울리는 상황 | 책상에서 넓은 화면으로 계획을 세울 때 | 이동하면서 확인하고 체크할 때 | 서비스를 운영할 때 |
| 화면 이동 | 왼쪽 사이드바 | 아래쪽 탭 | 왼쪽 사이드바 |
| 긴 입력 | 창(모달) | 전체 화면 또는 하단 시트 | 창(모달) |
| 연결이 없을 때 | 저장을 계속 다시 시도합니다. | 일정, 목표, 메모를 만들고 수정할 수 있습니다. | 사용할 수 없습니다. |
| 테마 | 6가지 | 6가지 | 밝은 테마 |

같은 색상과 용어, 같은 규칙을 사용하지만 화면 배치와 조작 방식은 각 환경에 맞춥니다. 웹 화면을 단순히 줄여서 앱에 넣지 않았습니다.

### Free와 Pro

Free에서도 일정, 목표, 메모, 템플릿 가져오기를 사용할 수 있으며 항목 수에 한도가 있습니다. Pro는 사용 한도를 늘리고 검색과 필터, 통계, 추가 테마, 컬렉션, 템플릿 버전 관리를 제공합니다. 앱 광고는 Free 사용자에게만 표시됩니다.

웹과 앱 중 어디에서 구독하더라도 모든 기기에 적용되는 것을 목표로 합니다. 구독이 끝나도 데이터는 삭제하지 않습니다. 사용량이 한도를 넘은 동안에는 새 항목 생성만 제한하고 조회, 수정, 삭제는 계속 허용합니다.

### 제품 원칙

| 원칙 | 제품에서의 모습 |
|---|---|
| 계획은 실행으로 이어집니다. | 목표 화면에서 끝나지 않고 오늘 실행할 일정까지 이어집니다. |
| 가져다 쓰기 쉬워야 합니다. | 가져오기 전에 내용과 날짜를 확인하고, 가져온 뒤에는 자유롭게 수정합니다. |
| 편리함이 먼저입니다. | 저장 버튼을 누르지 않아도 저장되고, 삭제한 항목은 되돌릴 수 있습니다. |
| 하나의 제품, 각자의 구현 | 웹과 앱의 용어와 결과는 같고 조작은 각 플랫폼에 맞춥니다. |
| 개인의 계획은 개인의 것입니다. | 운영자 화면에도 사용자의 일정, 목표, 메모 내용을 표시하지 않습니다. |

---

## 2. 프로젝트의 핵심 설계 목표

기능 자체는 익숙하지만, 조건을 함께 만족시키려면 시스템 설계가 필요했습니다. 같은 일정을 **연결이 끊긴 휴대폰과 웹에서 함께 수정할 수 있어야 하고**, 언어가 다른 앱들이 하나의 제품처럼 보여야 하며, 사용자가 입력한 내용은 어떤 경우에도 조용히 사라지면 안 됩니다.

| 목표 | 설계에 준 영향 |
|---|---|
| **연결이 없어도 쓸 수 있다** | 모바일 앱은 네트워크가 아니라 기기 DB를 기준으로 동작합니다(Offline-First). |
| **사용자의 입력을 조용히 버리지 않는다** | 덮어쓰기 전에 충돌을 확인하고, 변경을 거절할 때는 이유를 알립니다. |
| **규칙의 기준은 하나다** | 한도와 충돌은 서버만 최종 판단하고 화면은 안내를 담당합니다. |
| **코드가 아니라 약속을 공유한다** | Vue와 Flutter는 디자인 값과 API 계약(API Contract)을 함께 사용합니다. |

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

클라이언트에서 PostgreSQL로 직접 연결하는 경로는 없습니다. 로그인만 Supabase Auth에 직접 연결하고, 데이터 요청은 모두 서버의 검증을 거칩니다. 각 시스템의 책임과 배포 구성은 [System Overview](docs/architecture/system-overview.md)에 정리했습니다.

## 4. 기술 스택

| 영역 | 기술 | 구조 |
|---|---|---|
| Web | Vue 3, TypeScript, Pinia, Vite | Feature-Sliced Design(FSD) |
| Admin | Vue 3, TypeScript, Vue Router, Vite | FSD |
| Server | NestJS, TypeScript, zod | 기능별 폴더, Controller · Service · Repository |
| Mobile | Flutter, Dart, sqflite | Feature-first, Offline-First |
| Database | PostgreSQL(서버), SQLite(앱) | 기준 데이터와 작업 공간의 분리 |
| Infrastructure | Supabase(PostgreSQL, Auth), GitHub Actions 워크플로 | 앱별 독립 빌드. 정식 운영용 호스팅 및 자동 배포 구성은 미정 |
| 공통 | Design Tokens, OpenAPI 3.1 | npm workspaces 모노레포 |
| Test | Vitest, PGlite(내장 PostgreSQL), flutter_test | 실제 migration과 HTTP 요청으로 검사 |

## 5. Web / Admin / Server / Mobile의 역할

| 영역 | 맡는 일 | 설계에서 가장 신경 쓴 점 |
|---|---|---|
| [**Web**](docs/architecture/web-architecture.md) | 넓은 화면에서 계획하기, 템플릿 마켓 | 화면이 저장 과정을 몰라도 되게 하고, 의존 방향을 도구로 검사합니다. |
| [**Admin**](docs/architecture/admin-architecture.md) | 신고 처리, 서비스 상태 확인 | 조회 조건은 주소에 담고, 모든 변경에는 처리 기록을 남깁니다. |
| [**Server**](docs/architecture/server-architecture.md) | 규칙의 최종 판단, 저장, 동기화 | 여러 항목의 변경을 하나의 트랜잭션으로 처리합니다. |
| [**Mobile**](docs/architecture/mobile-architecture.md) | 이동 중 확인과 수정, 오프라인 편집 | 데이터와 전송할 변경을 함께 저장하고 순서대로 전송합니다. |

## 6. 주요 기술적 의사결정

| 결정 | 얻은 것 | 감수한 것 |
|---|---|---|
| [앱은 Outbox, 웹은 차이 비교](docs/decisions/technical-decisions.md#d7) | 환경에 맞는 복잡도 | 두 전략을 모두 이해하고 테스트해야 합니다. |
| [버전 비교와 두 단계 재전송 확인](docs/decisions/technical-decisions.md#d8) | 덮어쓰기와 중복 저장 방지 | 충돌 상황에서 사용자가 직접 선택해야 할 수 있습니다. |
| [변경 묶음 하나를 한 트랜잭션으로](docs/decisions/technical-decisions.md#d9) | 일부만 저장된 상태가 생기지 않습니다. | 하나의 항목이 잘못되면 묶음 전체를 거절합니다. |
| [API 계약을 서버 코드에서 생성](docs/decisions/technical-decisions.md#d11) | 명세와 서버 구현이 어긋날 가능성을 줄입니다. | 생성 도구를 직접 유지해야 합니다. |
| [컴포넌트 대신 디자인 값을 공유](docs/decisions/technical-decisions.md#d3) | 플랫폼에 맞는 화면을 만들면서 같은 인상을 유지합니다. | 비슷한 컴포넌트를 플랫폼별로 여러 번 구현합니다. |

12개 결정의 배경, 검토한 선택지, 한계는 [Technical Decisions](docs/decisions/technical-decisions.md)에서 확인할 수 있습니다.

## 7. 대표 구현 사례

앞의 세 파일은 **여러 기기의 데이터를 어떻게 맞추는가**라는 하나의 문제를 앱, 서버, 웹에서 각각 해결한 코드입니다.

| 파일 | 보여주는 것 | 설계 설명 |
|---|---|---|
| [mobile/sync_service.dart](examples/mobile/sync_service.dart) | 막힌 변경과 이어진 변경만 멈추고 나머지는 계속 보내는 동기화 | [Mobile](docs/architecture/mobile-architecture.md#서버와의-동기화) |
| [server/version-check.ts](examples/server/version-check.ts) | 다른 기기와의 충돌과 단순 재전송을 구분 | [결정 8](docs/decisions/technical-decisions.md#d8) |
| [web/workspaceSyncService.ts](examples/web/workspaceSyncService.ts) | 마지막 저장 상태와 비교해 바뀐 항목만 찾는 순수 함수 | [Data Flow](docs/architecture/data-flow.md#1-web--server--database) |
| [web/PlannerScheduleCard.vue](examples/web/PlannerScheduleCard.vue) | UI 컴포넌트와 업무 동작을 연결만 하는 FSD Feature | [Web](docs/architecture/web-architecture.md#ui와-업무-규칙의-분리) |
| [admin/useListPage.ts](examples/admin/useListPage.ts) | 검색 조건을 주소에 담고 타입을 선언에서 추론 | [Admin](docs/architecture/admin-architecture.md#데이터-관리-구조) |
| [server/holiday.controller.ts](examples/server/holiday.controller.ts) | 검증하고 서비스 계층으로 넘기는 Controller | [Server](docs/architecture/server-architecture.md#계층별-책임) |
| [shared/design-tokens-generate.ts](examples/shared/design-tokens-generate.ts) | JSON 하나로 CSS, TypeScript, Dart를 만들고 글자 대비를 검사 | [결정 3](docs/decisions/technical-decisions.md#d3) |

실제 구현에서 **고치지 않고** 옮긴 발췌본입니다. 공개하지 않은 파일을 불러 쓰므로 이 저장소에서 단독으로 실행되지는 않습니다.

## 8. 프로젝트에서 해결한 기술적 문제

### 응답만 끊긴 저장이 충돌로 보이는 문제

서버는 저장을 마쳤지만 응답이 유실되면, 다시 보낸 요청은 버전이 달라졌다는 이유로 충돌 처리될 수 있습니다. 요청 번호가 있으면 최초 처리 결과를 돌려주고, 요청 번호가 없는 경우에는 내용이 같은지 비교해 재전송인지 구분했습니다. → [결정 8](docs/decisions/technical-decisions.md#d8)

### 충돌 하나가 모든 동기화를 막는 문제

Outbox를 순서대로만 보내면 첫 번째 충돌에서 전체 전송이 멈춥니다. 막힌 항목과 연결된 변경만 보류하고, 관계없는 변경은 먼저 전송하도록 했습니다. → [Mobile](docs/architecture/mobile-architecture.md#서버와의-동기화)

### 영구 삭제된 데이터가 다른 기기에 남는 문제

변경된 항목만 내려받는 방식에서는 삭제된 항목이 응답에 나타나지 않습니다. 삭제 기록을 일정 기간 보관해 함께 전달하고, 너무 오래 동기화하지 않은 기기는 전체 데이터를 다시 받도록 했습니다. → [Data Model](docs/database/data-model-overview.md#삭제의-세-단계)

### 순서 때문에 올바른 변경이 거절되는 문제

일정을 옮기고 새로 넣는 동작을 각각 검사하면 중간 상태에서 한도를 넘을 수 있습니다. 모든 변경을 적용한 뒤 최종 상태를 검사하고, 조건을 만족하지 못하면 트랜잭션 전체를 되돌리도록 했습니다. → [Server](docs/architecture/server-architecture.md#트랜잭션과-데이터-일관성)

### 디자인 값이 바뀌면서 글자가 읽히지 않는 문제

테마마다 색상을 눈으로 확인하는 대신, 토큰을 생성할 때 글자와 배경의 대비를 계산합니다. 기준보다 낮은 조합이 있으면 생성 단계에서 실패하도록 했습니다. → [결정 3](docs/decisions/technical-decisions.md#d3)

## 9. 현재 구현 상태

2026년 12월 27일 기준이며, 정식 출시 전입니다. 기능 구현 여부와 실제 운영 환경에서의 검증 여부를 구분해 기록했습니다.

| 상태 | 내용 |
|---|---|
| **구현됨** | Web, Admin, Server, Mobile의 주요 기능. 오프라인 편집과 동기화, 충돌 해결, 디자인 토큰, API 계약 생성 |
| **부분 구현** | Web의 변경분 동기화(휴지통 복구에만 적용), Dart 모델(명세를 보고 직접 작성), 여러 서버 운영 대비 |
| **구현했으나 실제 환경에서 검증 전** | 실제 계정 로그인, 운영 DB 연동, 실제 결제와 환불, iOS 실행, CI 워크플로 실행 |
| **미정 · 만들지 않음** | 정식 운영용 호스팅 구성과 자동 배포, 실시간 수신, 백그라운드 동기화 |

서버와 동기화는 테스트용 DB에서, 모바일 앱은 Android 에뮬레이터에서 확인했습니다. 사용자 수나 성능처럼 측정하지 않은 값은 기재하지 않았습니다.

## 10. 공개 범위 안내

이 저장소는 **공개보다 비공개를 기본값**으로 합니다. 전체 소스 코드 대신 아키텍처, 설계 판단, 구현 사례를 통해 기술적 선택을 설명합니다.

| 공개 | 비공개 |
|---|---|
| 아키텍처와 데이터 흐름, 기술적 의사결정, 개념 수준의 데이터 모델 | 전체 소스 코드와 Git 이력 |
| 설계를 보여주는 코드 7개 | 인증, 권한, 결제, 구독의 구현 |
| 구현 상태와 알려진 한계 | DB 테이블 정의, 접근 정책, migration |
| | 전체 API 명세, 환경 설정, 배포 정보 |

### 문서 목록

- **아키텍처**: [System Overview](docs/architecture/system-overview.md) · [Web](docs/architecture/web-architecture.md) · [Admin](docs/architecture/admin-architecture.md) · [Server](docs/architecture/server-architecture.md) · [Mobile](docs/architecture/mobile-architecture.md) · [Data Flow](docs/architecture/data-flow.md)
- **설계 판단**: [Technical Decisions](docs/decisions/technical-decisions.md) · [Data Model Overview](docs/database/data-model-overview.md)
- **다이어그램 원본**: [System Context](docs/diagrams/system-context.mmd) · [Deployment](docs/diagrams/deployment.mmd) · [Data Flow](docs/diagrams/data-flow.mmd)

오픈소스 라이선스를 적용하지 않습니다. 이용 조건은 [LICENSE.md](LICENSE.md)에 있습니다.
