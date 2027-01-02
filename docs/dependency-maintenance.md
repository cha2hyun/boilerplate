# 의존성 유지보수

Dependabot PR은 일반 버전 업데이트일 수도 있고 보안 수정일 수도 있습니다. 봇이 만든 PR이라는 이유만으로 취약점이라고 부르거나 자동으로 머지하지 않습니다. 알림의 advisory, 영향 버전, 심각도, 실제 사용 경로와 수정 버전을 확인해 우선순위를 정합니다.

devDependency와 전이 의존성도 조사 대상입니다. production bundle 포함 여부뿐 아니라 로컬 개발·CI·생성 도구에서 공격자가 제어한 입력에 도달하는지 확인하고, 개발용이라는 이유만으로 알림을 무시하지 않습니다.

## 시작과 완료 시 확인

작업 시작과 완료 때 열린 Dependabot PR과 보안 알림을 확인합니다. GitHub Actions CI 조회·대기는 사용자가 요청한 경우에만 수행하며, 아래 원격 CI 검증 절차는 그때 적용합니다. PR 목록이 비었다는 사실만으로 보안 알림이 없다고 판단하지 않습니다. 알림 API의 권한 오류나 조회 실패도 알림 0건이 아니며, 확인할 수 없는 범위와 이유를 남깁니다.

각 PR의 패키지/Action, 기존·제안 버전, 보안 수정 여부, 충돌과 호환성 영향을 확인합니다. CI 확인을 요청받았고 최신 실행이 실패했다면 로그와 실패 job을 먼저 읽습니다. 완료할 때는 처음 읽은 SHA를 재사용하지 말고 원격 최신 SHA와 미처리 PR을 다시 조회합니다.

## 처리 우선순위와 보류

- 악용이 확인됐거나 critical/high인 보안 알림은 즉시 조사하고 수정합니다. 패치·minor로 안전하게 해결할 수 있는 보안/일반 업데이트도 같은 유지보수 세션에서 처리합니다. 긴급한 보안 수정을 다음 정기 그룹 업데이트까지 기다리게 하지 않습니다.
- 그 외 보안 알림도 영향 범위와 수정 가능성을 확인하고, 수정 버전이 있으면 검증해 반영합니다. major 변경이라는 이유만으로 보안 수정 검토를 생략하지 않습니다.
- 일반 major 업데이트는 릴리스 노트, 런타임/peer 요구사항, 사용 중인 API와 마이그레이션 범위를 확인합니다. 필요한 호환성 수정이 작고 검증 가능하면 같은 세션에서 함께 처리합니다.
- 수정 버전 부재, 명확한 API 비호환, 지원 런타임 변경, 외부 서비스 장애 등 구체적인 차단 사유가 있으면 대상 PR/알림, 이유와 영향, 재검토 조건을 아래 보류 기록 또는 연결된 이슈에 남깁니다. 보안 알림은 도달 가능한 입력/실행 경로, 적용한 완화 조치와 남은 위험, 추적 담당자도 기록합니다. 단순히 작업량이 늘어난다는 이유로 검토 없이 미루지 않습니다.

수정 버전이 없으면 상위 패키지의 대응과 실제 입력 경로를 조사해 완화·대체 가능성을 평가합니다. 스캔 결과만 없애기 위한 취약 버전 다운그레이드나 패치 근거 없는 임의 대체는 하지 않습니다. 전이 의존성 override도 실제 수정 여부와 상위 패키지 호환성을 확인하고 검증한 경우에만 사용합니다.

오탐 처리는 공식 advisory 철회나 CVE 발급기관의 거절 등 확인 가능한 근거가 있을 때만 해당 알림에 한정합니다. 근거 링크·확인 날짜·재검토 조건을 남기고, 단순히 CI가 통과하거나 패치가 없다는 이유로 dismiss하지 않습니다.

PR을 다른 변경으로 대체했다면 실제 버전과 lockfile/Action SHA 반영을 확인하고 대체 변경을 연결해 원본 PR을 정리합니다. 보류 PR을 닫는 경우에도 이유와 재검토 조건을 남깁니다. 큐가 비어 보이게 만들기 위한 일괄 종료, 알림 해제, 영구 버전 ignore는 하지 않습니다.

## 업데이트와 자동화 설정

패키지 작업에는 pnpm만 사용합니다. 직접 의존성은 `package.json`의 정확한 버전을 유지하고, 의도적인 업데이트와 `pnpm-lock.yaml` 변경을 함께 제출합니다. 예상 밖의 전이 의존성 변경과 peer/engine 경고를 검토하고 frozen lockfile 설치가 가능한 상태를 유지합니다. Node 실행 버전, `@types/node`, `packageManager`와 CI 환경의 계약도 함께 확인합니다.

GitHub Actions는 릴리스와 대응 관계를 확인한 전체 commit SHA에 고정하고 버전 주석을 함께 갱신합니다. tag만으로 바꾸거나, 새 버전이 요구하는 runtime/input/권한 변경을 확인하지 않은 채 SHA만 교체하지 않습니다. 메타데이터 전용 workflow의 읽기 전용 권한과 PR 코드를 실행하지 않는 경계를 유지합니다.

[Dependabot 설정](../.github/dependabot.yml)은 다음 원칙을 따릅니다.

- 일반 버전 확인은 매일 수행합니다. 호환되는 npm minor/patch는 한 그룹, Actions 버전 업데이트는 한 그룹으로 모아 중복 설치·빌드·브라우저 실행을 줄입니다. npm major는 개별 호환성을 검토합니다.
- 보안 업데이트는 일반 버전 업데이트와 구분한 그룹으로 처리합니다. dependency graph, Dependabot alerts, security updates의 원격 활성 상태도 확인합니다. 저장소 YAML만으로 이 설정이나 알림 상태를 증명하지 않습니다.
- 일반 버전 PR 상한은 npm 3개, Actions 2개로 유지합니다. 상한은 오래된 PR을 방치할 이유가 아니며 보안 알림 조회를 대신하지 않습니다.
- ignore는 아래에 기록한 런타임/API 제약의 major 업데이트에만 한정합니다. fixed version이나 전체 패키지를 영구 제외하지 않습니다. major 제외가 필요한 보안 수정까지 가릴 가능성을 검토하고, 다음 유지보수 때 제외 필요성을 다시 판단합니다.

봇 PR의 무검토 자동 머지는 사용하지 않습니다. CI/타입/가드레일을 끄거나 보안 알림을 무시하는 설정으로 업데이트 큐를 없애지 않습니다. 공개 저장소의 표준 runner에서도 중복 실행과 artifact 보관을 줄이는 [테스트 비용 정책](testing.md#github-free-사용량)을 유지합니다.

## 검증과 완료 조건

1. 변경 범위의 diff와 릴리스 정보를 검토하고 로컬에서 `pnpm check` 정적 검사를 수행합니다. 전체 단위·가드레일·E2E·build를 로컬에서 반복하지 않습니다. 필요한 결함 재현만 좁힌 범위로 실행합니다.
2. 호환되는 업데이트를 한 변경으로 모아 푸시하고 최신 PR head에 해당하는 Actions 결과를 확인합니다. Actions의 quality job이 만든 production bundle 하나를 `core`/`samples`가 공유하며 기존 2-job/2-worker 정책을 유지합니다.
3. CI가 실패하면 해당 실행의 로그와 artifact로 원인을 수정하고 다시 푸시합니다. 코드/설정 문제를 해결하지 않은 반복 재실행이나 검사 약화로 통과시키지 않습니다. 일시적인 runner/서비스 장애가 확인된 경우에만 같은 SHA를 재실행합니다.
4. 머지 범위가 승인된 작업은 PR CI 확인 후 머지하고, **머지 후 최신 원격 `main` SHA에 대한 CI 성공까지 확인**합니다. 직접 `main`에 푸시한 경우도 최종 push SHA가 기준입니다. PR의 성공이나 이전 `main`의 성공은 최종 커밋의 성공을 대신하지 않습니다. 경로 필터 때문에 실행이 없더라도 의존성 유지보수의 최종 `main` 검증이 필요하면 그 ref에서 CI를 수동 실행합니다.
5. 완료 직전에 최신 SHA를 다시 조회하고 실행의 `headSha`, branch, event, conclusion을 대조합니다. 필수 quality/두 브라우저 job이 모두 성공한 실행 링크와 SHA, 처리한 PR, 보류 항목을 보고합니다. 다른 push가 생겼으면 새 최신 SHA를 확인합니다. 실패·진행 중·취소·실행 없음은 성공으로 보고하지 않습니다.

원격 권한, 서비스 장애 등으로 완료할 수 없으면 마지막 확인 SHA/실행과 차단 사유, 다음 확인 조건을 남깁니다. 보류 기록이 있어도 미완료 CI를 완료로 표현하지 않습니다. 사용자가 이번 작업의 커밋/푸시/머지를 금지했다면 그 범위를 지키고 원격 검증 미실행을 명확히 구분합니다.

## 임시 보류 기록

2027-01-02 기준 TypeScript는 6.0.3을 사용합니다. 적용 중인 `typescript-eslint@8.79.0`은 TypeScript `>=4.8.4 <6.1.0`을 요구하므로 TypeScript 7.x는 계속 보류합니다. 7.x를 지원하는 안정 버전이 나오면 타입 기반 ESLint 규칙, 타입 검사, 빌드를 함께 검증합니다. [패키지의 peer 계약](https://github.com/typescript-eslint/typescript-eslint/blob/v8.79.0/packages/typescript-eslint/package.json).

2027-01-02(16:27 KST 기준) 24시간 배포 대기 기간이 해제된 보안·일반 업데이트로 `seroval@1.9.13`(`GHSA-92vp-wvf4-2vcc`, `GHSA-3hrr-qh9p-7pq9`, `solid-js`용 `1.6.12` 유지), `minimatch@11.0.33`(`GHSA-58cg-cf7x-xrp8`), `@isaacs/nonrecursive-glob-match@1.1.15`, `lucide-react@1.98.0`, `eslint-config-prettier@10.3.0` 및 24시간 경과 전이 의존성 7개(`@tanstack/solid-virtual@3.14.7`, `@tanstack/virtual-core@3.22.5`, `electron-to-chromium@1.5.518`, `ignore@7.0.19`, `lru-cache@11.6.9`, `node-releases@2.0.72`, `systeminformation@5.33.47`)를 반영했습니다. 같은 시점 기준 배포 후 24시간이 지나지 않은 `seroval@1.9.14`, `react-i18next@18.0.6`, `shadcn@4.24.2`는 제외했으며 대기 기간이 지난 뒤 다음 유지보수에서 갱신합니다. `hono@4.13.28`(4.x 유지)과 `@playwright/test@1.66.1`(CI 브라우저 이미지 digest 정합성)도 유지합니다.

2027-01-01(11:00 KST 기준) 통합 보안·의존성 갱신에서 24시간 배포 대기 기간을 통과한 `minimatch@11.0.31`, `@isaacs/nonrecursive-glob-match@1.1.14`(Dependabot 알림 `#4` 해소), `hono@4.13.28`(4.x 유지), `seroval@1.9.12`, `seroval-plugins@1.9.4`(`solid-js`용 `1.6.12` 유지), `pnpm@12.31.0`, `@tanstack/react-query`/`@tanstack/eslint-plugin-query`/`@tanstack/react-query-devtools@5.109.0`, `radix-ui@1.10.1`, `typescript-eslint@8.79.0`, `lucide-react@1.97.0`, `amannn/action-semantic-pull-request@v6.1.5`, `lighthouse@13.9.1` 및 호환되는 전이 의존성을 반영했습니다. 같은 시점 기준 배포 후 24시간이 지나지 않은 `lucide-react@1.98.0`, `eslint-config-prettier@10.3.0`, `seroval@1.9.13`, `@isaacs/nonrecursive-glob-match@1.1.15`, `minimatch@11.0.33`은 제외했으며 대기 기간이 지난 뒤 다음 유지보수에서 갱신합니다.

2026-12-22에 pnpm의 24시간 배포 대기 기간이 지난 `@tanstack/react-table@9.3.3`, `msw@3.0.13`(`public/mockServiceWorker.js` 재생성 포함), `vite@8.4.5` 및 호환되는 전이 의존성을 갱신했습니다. 같은 시점 기준 배포 후 24시간이 지나지 않은 `@tanstack/react-table@9.3.4`/`9.3.5`, `@vitejs/plugin-react@6.4.0`, `globals@17.15.1`, `lucide-react@1.95.0`, `typescript-eslint@8.77.0`, `zustand@5.1.1`은 대기 기간이 지난 뒤 다음 유지보수에서 갱신합니다.

2026-12-02에 pnpm의 24시간 배포 대기 기간이 지나 lucide-react 1.85.0과 대기 중이던 전이 의존성 7개를 갱신했습니다. seroval은 TanStack Router 경로에서 1.8.3을 사용하며, solid-js 1.9.20은 `~1.6.11`을 요구해 1.6.12를 유지합니다.

Node 런타임과 타입을 26 LTS로 올리고 프로젝트 테이블을 v9로 이전하여 기존 두 major 보류를 해제했습니다. [테이블 ADR](adr/001-tanstack-table-react-compiler.md).

## 보안 대응 기록: 2026-12-01

- Windows 배치 파일 실행에 영향을 주는 cross-spawn의 7.x 수정 버전은 7.1.0입니다. 상위 의존성을 갱신한 lockfile은 7.1.2를 사용합니다. [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).
- 모든 minimatch 소비자가 수정된 11.x를 선택하여 10.2.6 전용 override를 제거했습니다.

## 보안 대응 기록: 2026-11-04

저장소 관리자가 추적하며 다음 유지보수 또는 관련 advisory 변경 때 다시 확인합니다. 아래는 당시 조사 기록이며 현재 알림 목록은 원격에서 다시 조회해야 합니다.

- **minimatch / GHSA-g3hv-75wg-m249:** 공격자가 제어한 glob 패턴의 과도한 확장 문제입니다. ESLint/config-array, typescript-eslint 및 shadcn CLI의 ts-morph를 통해 개발·CI 도구에 도달합니다. 상위 패키지가 아직 10.2.6을 요구하고 10.x 패치가 없어 `pnpm-workspace.yaml`에서 정확히 `minimatch@10.2.6`만 **11.0.4**로 교체합니다. Node 24/CJS/ESM을 지원하며 실제 소비자가 v11에서 제거된 makeRe/AST API를 사용하지 않음을 확인했습니다. 패턴 처리 변경은 정적 검사·shadcn MCP 확인·CI로 검증합니다. 상위 패키지가 수정 버전을 직접 선택하면 override를 제거하고 lockfile을 다시 검증합니다. [공식 변경 사항](https://github.com/isaacs/minimatch/blob/v11.0.4/changelog.md), [수정 커밋](https://github.com/isaacs/minimatch/commit/77a0f5c4b80bdc641c3c930a1d9edf5ad2db57f8).
- **deepmerge / GHSA-gcqx-w48m-w2h4 / CVE-2026-93753:** shadcn CLI/registry의 전이 의존성 4.3.1을 유지합니다. 발급기관 VulnCheck는 **2026-11-02에 CVE를 REJECTED**로 변경했고, 보안 취약점을 기술하지 않는다고 명시했습니다. GitHub advisory 반영 지연으로 남은 해당 알림만 `inaccurate`로 정리하며 라이브러리를 다운그레이드하거나 임의 패치하지 않습니다. 새 advisory나 거절 상태 변경 시 재조사합니다. [공식 CVE 기록](https://github.com/CVEProject/cvelistV5/blob/main/cves/2026/93xxx/CVE-2026-93753.json), [CVE API](https://cveawg.mitre.org/api/cve/CVE-2026-93753).

설정 옵션과 그룹의 의미는 [GitHub 공식 Dependabot 옵션](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)을 참고합니다. 이 정책이 상시 실행되는 별도 에이전트나 무인 머지 서비스를 뜻하지는 않습니다.

## 2026-11-06 패치 검토

- [Dependabot #40](https://github.com/cha2hyun/boilerplate/pull/40): `pnpm/action-setup` 6.1.1의 [공식 릴리스](https://github.com/pnpm/action-setup/releases/tag/v6.1.1)는 native bootstrap과 cache 디렉터리 처리를 수정합니다. annotated `v6.1.1` 태그가 가리키는 commit `73e46992e05b19abd31f2f3c20e0e7370d762115`, `node24` runtime, 기존 입력/읽기 권한 유지 여부를 확인했습니다. 프로젝트 pnpm은 계속 `packageManager`가 고정한 11.25.0입니다.
- [Dependabot #41](https://github.com/cha2hyun/boilerplate/pull/41): Query·ESLint plugin·Query Devtools 5.105.3은 [취소된 retry의 뒤늦은 pause](https://github.com/TanStack/query/commit/3f4de1b40cce4314f7572b515ad8fd26dd85fe04)와 [데이터 없는 static query 판정](https://github.com/TanStack/query/commit/969e58019bf650fb17c273fddd0e8d2adf56d4d9) 등을 수정합니다. [Tailwind와 Vite plugin 4.3.4](https://github.com/tailwindlabs/tailwindcss/releases/tag/v4.3.4)는 생성 CSS와 소스 탐색 수정입니다. PR의 두 package/lock 파일을 함께 반영했으며 frozen install을 확인했습니다. API·캐시·시각 결과는 최종 SHA의 quality/core/samples CI로 확인합니다.
- [Dependabot npm updater 로그](https://github.com/cha2hyun/boilerplate/actions/runs/42134946420)는 위 5개 패치 PR을 만들었으나 `vitest`/`@vitest/coverage-v8` 개별 갱신에서 strict peer 설치를 해결하지 못했습니다. 이 자동 업데이트 작업의 실패는 앱 CI 실패와 별개입니다. 이번 PR에 포함되지 않은 둘은 5.0.5로 같은 버전을 유지하며 다음 유지보수에서 호환되는 쌍을 함께 검토합니다. strict peer 정책을 끄거나 이 패키지의 미래 업데이트를 제외하지 않습니다.
