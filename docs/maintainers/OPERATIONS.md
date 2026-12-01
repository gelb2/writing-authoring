# 검사와 공개 배포

## 새 체크아웃

저장소 루트에서 실행한다. Node.js 20 이상, npm, Git이 필요하다. GitHub 비공개 자산을 받을 때는 해당 저장소에 접근 가능한 gh 인증을 사용한다.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run release:build
npm run release:verify
```

마지막 검사는 설치·타입·실행·호스트 파일 보존을 확인한다. 이전 tarball을 지정하지 않으면 업데이트·롤백은 NOT RUN으로 표시한다. 검증 시 현재 패키징 파일 목록·내용·모드가 빌드 manifest와 다르면 중단한다. 소스를 수정했다면 다시 빌드한다. 이전 버전에서 업데이트·롤백까지 검사하려면 아래처럼 이전 배포를 받는다. `<repository>`는 이전 배포 파일이 있는 저장소의 OWNER/REPO로 바꾼다. 0.9.0은 기존 비공개 배포이므로 해당 자산에 접근할 수 있어야 한다.

```sh
mkdir -p .local/previous
gh release download v0.9.0 --repo <repository> --dir .local/previous
(cd .local/previous && shasum -a 256 -c SHA256SUMS)
WRITING_PREVIOUS_TARBALL=.local/previous/writing-authoring-kit-0.9.0.tgz npm run release:verify
```

## 실제 모델 검사

`codex` CLI 인증과 사용할 모델 권한이 필요하다. 이 도구는 개발 검사용이며 배포 패키지의 런타임 의존성이 아니다. 시험할 tarball을 별도 소비 폴더에 설치한다.

```sh
mkdir -p .local/consumer
npm install --prefix .local/consumer --ignore-scripts --no-audit --no-fund ./artifacts/release/writing-authoring-kit-0.10.0.tgz
export WRITING_INSTALLED_ROOT="$PWD/.local/consumer/node_modules/writing-authoring-kit"
node scripts/verify-ui-model.mjs
node scripts/verify-ui-repair.mjs
node scripts/verify-document-model.mjs
```

두 UI 스크립트는 WRITING_INSTALLED_ROOT의 설치본을 검사한다. verify-document-model.mjs는 저장소 소스를 직접 검사하며 `.local/document-regression/`에 결과를 쓴다. 스크립트의 모델 기본값과 출력 경로를 확인하고 실행한다. 두 UI 시험은 WRITING_EVAL_MODELS에 쉼표로 구분한 모델 ID를 지정한다. 기본값은 gpt-6-astra,gpt-6-sol이다. UI 생성은 모델별 2회, 재작성 시험은 모델별 1회 실행한다. 새 환경에서는 실제 호출로 시작한다. WRITING_REPLAY=1은 기존 원시 로그와 요청이 정확히 일치할 때만 쓴다. 모델 요청·응답은 `.local/`에 저장한다. 공유할 결과는 개인 정보·로컬 경로를 제거한 검증 JSON으로 남긴다.

### 작성·검토 근거 재현

검사할 배포 설치본을 `WRITING_INSTALLED_ROOT`로 지정하고 실행 기록에 대상 버전을 남긴다. 새 실행 폴더를 사용하며 모델 호출 기록은 `.local/`에만 저장한다.

```sh
node scripts/measure-authoring.mjs verification/fixtures/lolita-review-0.9.0.json .local/lolita-new
node scripts/measure-authoring.mjs verification/fixtures/lolita-false-accept.json .local/lolita-regression
node scripts/check-model-evidence.mjs verification/fixtures/lolita-false-accept.json .local/lolita-regression
node scripts/measure-authoring.mjs verification/fixtures/required-content.json .local/required-content
node scripts/check-model-evidence.mjs verification/fixtures/required-content.json .local/required-content
node scripts/verify-document-evidence.mjs .local/document-evidence
```

첫 시험은 사용자 명령으로 새 원고를 생성한다. 두 번째 시험은 이전에 잘못 통과한 원고를 첫 작성 응답으로 주입하며, 이후 수정·검토는 기본 실행기를 사용한다. 독립 검사 스크립트는 알려진 다섯 위반의 검출·제거와 인용·출처 보존을 확인한다. 필요한 삭제 안내·담당 역할·미확인 비용·실행 결과를 보존하는 대조 시험도 수행한다. 장문 시험은 편집 결과와 검토 근거를 저장하고 추가 모델 호출 없이 재개되는지 확인한다.

최종 빌드에서 실제 모델 요청과 저장 응답을 재생하려면 `replay-authoring-evidence.mjs`에 fixture, 실제 실행 폴더, 결과 JSON 경로를 전달한다. 요청이 하나라도 다르면 재생을 중단한다. 재생 통과를 새 모델 호출로 기록하지 않는다. 개발용 모델 호출의 기본 제한 시간은 600초다.

## 문서 윤문

GitHub에서 받은 배포 파일의 SHA256SUMS를 검증한 뒤 위 소비 폴더에 설치한다. WRITING_INSTALLED_ROOT는 그 설치본을 가리킨다. 작업마다 새 WRITING_EDIT_RUN 경로를 사용한다.

```sh
export WRITING_EDIT_RUN=.local/docs-review-next
node scripts/edit-documents.mjs CONTRIBUTING.md TODO.md
node scripts/apply-document-edits.mjs CONTRIBUTING.md TODO.md
git diff -- CONTRIBUTING.md TODO.md
```

파일 인자를 생략하면 사본을 제외한 전체 Markdown을 처리한다. 정본 경로만 지정하며 사용자 문서 정본에 적용하면 `docs/user/` 사본도 함께 갱신한다. 파일별 역할은 [문서 관리](DOCUMENTS.md)를 따른다. README의 제작자의 변과 코드 블록은 보호한다. 후보는 먼저 `.local/`에 만들어지고 적용 스크립트가 원본·사본·검토 후보의 해시를 대조한 뒤 반영한다. 모델이 조건·문체·기술 의미를 바꿨는지 직접 비교한다. 지침 문서에는 WRITING_EDITOR_FOCUS로 명령형과 실행 조건 보존을 지정한다. 적용 뒤 다시 검토하려면 새 실행 경로를 쓴다.

## 화면 소비 검사

WRITING_INSTALLED_ROOT를 설정하고 해당 설치 버전의 UI 실제 모델 검사를 먼저 실행한다. Xcode·iOS Simulator, JDK 17, Android SDK·Gradle 8.11.1, Chrome은 각 플랫폼 검사를 실행하는 환경에 준비한다. Android를 빌드할 때는 ANDROID_HOME을 실제 SDK 경로로 지정하고 다음 명령으로 격리 fixture를 만든다.

```sh
node scripts/prepare-platform-fixtures.mjs
```

`.local/platform-fixtures/`에 웹·iOS·Android 샘플과 expected.json이 생성된다. ANDROID_HOME을 지정한 경우 Android의 local.properties도 만든다. iOS는 Main.swift와 앱 번들을 시뮬레이터 SDK로 컴파일·서명해 설치한다. Android는 생성된 Gradle 프로젝트를 assembleDebug로 빌드해 전용 에뮬레이터에 설치한다. 웹은 해당 폴더를 로컬 HTTP로 제공해 Chrome에서 연다. 이 단계의 빌드·설치·화면 확인은 아직 통합 실행기로 자동화하지 않았다.

화면의 문자열과 expected.json을 대조하고 앱이 기록한 verification.json, 기기·도구 버전, 캡처를 보관한다. 기존 사용자 앱의 데이터나 기능을 바꾸지 않는다. 이전 실행 환경과 성공 범위는 [플랫폼 기록](../../verification/platform-ui-0.8.0.json)에 있다.

## 새 버전 게시

1. 변경을 끝내고 npm run release:version -- <version>으로 버전을 맞춘다. CHANGELOG와 LIFECYCLE, 인수인계의 현재 상태를 갱신한다. 이 문서의 현재·이전 tarball 예제도 맞춘다.
2. npm test, release:build, 이전 tarball을 지정한 release:verify를 실행한다. 동작 변경에 해당하는 실제 모델·플랫폼 검사를 추가한다. 검사 결과가 준비되면 독립 최종검수를 수행한다.
3. Git 차이와 제작자의 변 보존을 확인하고 커밋·push한다. 릴리스는 해당 소스 커밋을 가리킨다.
4. gh release create로 새 태그에 tgz, 두 ZIP, SHA256SUMS를 올린다. 공개 배포용 저장소에서 릴리스를 게시한다. 비공개 개발 이력과 원본 자료를 복사하지 않는다.
5. 새 폴더로 배포 자산을 다시 내려받아 모든 해시를 검증한다. 받은 tgz를 별도 소비 폴더에 설치한다. 그 폴더에 내용이 `해요체로 쓴다.`인 voice.md를 만들고 scripts/release-consumer.mjs를 check.mjs로 복사한다. 소비 폴더를 현재 작업 경로로 삼아 node check.mjs를 실행한다. 이 시험은 해당 폴더의 voice.md를 읽는다.
6. 원격 main·릴리스 대상·공개 상태와 인계 문서를 다시 읽는다. 검사 기록에 버전·자산 해시·명령·결과와 미실행 항목을 남긴다.

게시한 자산은 덮어쓰지 않는다. 수정이 필요하면 버전을 올린다. npm 게시 준비는 [TODO](../../TODO.md)에 있다.

## npm 게시

`npm whoami --registry=https://registry.npmjs.org`로 게시 계정을 확인한다. 로그인과 2FA 승인은 배포 환경에서 수행한다. 토큰을 저장소나 검증 기록에 넣지 않는다.

```sh
npm publish artifacts/release/writing-authoring-kit-0.10.0.tgz --access public --registry=https://registry.npmjs.org/
npm view writing-authoring-kit@0.10.0 version dist.integrity --registry=https://registry.npmjs.org/
```

게시한 압축물의 SHA-512와 레지스트리의 `dist.integrity`를 비교한다. 새 소비 폴더에 레지스트리의 정확한 버전을 설치한 뒤 타입·실행과 스킬 설치를 검사한다. npm 게시와 GitHub 공개 상태는 각각 확인한다.
