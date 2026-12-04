# 개발자용 API와 문체 연결

직접 만든 자동 작성 프로그램에 라이브러리를 연결하는 방법입니다. Claude·Codex에 작업을 맡기는 사용법은 [스킬 설치 안내](INSTALLATION.md)를 참조해 주세요.

전면 재작성 요청에는 `rewriteFromSources: true`를 전달합니다. 최신 요청과 원본에서 논지·순서를 다시 정하며 재시도에 직전 후보 본문을 넣지 않습니다. 좁은 수정은 기본 동작으로 기존 범위를 지킵니다.

## 기존 모델 호출에 지침 전달하기

```js
import { prepareAuthoring } from 'writing-authoring-kit'

const prepared = prepareAuthoring({
  task: '새 제품을 소개하는 홍보문을 작성한다.',
  surface: 'marketing',
  intent: 'draft',
  conflictPolicy: 'package-default',
  sources: [{ id: 'spec', text: '배터리 용량은 5,000mAh다.' }],
  styleSources: [{ kind: 'document', path: 'docs/voice.md' }]
}, { baseDir: process.cwd() })
```

`prepared.policy.ready`가 `true`이면 반환된 `instructions`와 `input`을 기존 모델 호출에 전달해 주세요. `false`이면 구조화된 문체 설정의 충돌로 지침 생성이 멈춘 상태입니다. `prepareAuthoring`은 지침을 준비하며, 모델 호출이나 파일 게시는 하지 않습니다.

## 작성한 문자열을 화면·문서에 전달하기

`createAuthoringWorkflow({ write, review, consume, baseDir, options, maxRevisions, prepare, checks })`는 작성·조건 검사·의미 검토를 거친 문자열을 `consume`에 전달합니다. 검토 지적이 있으면 다시 작성하며 기본 재작성 횟수는 1회입니다. `maxRevisions`로 조정합니다.

`review`를 생략하면 `write`를 검토에도 사용합니다. 어댑터는 호출에 전달된 `instructions`, `input`, `outputSchema`를 모델에 전달합니다. `phase`는 작성 시 `write`, 검토 시 `review`입니다. 별도의 검토 모델을 쓰려면 `review`를 제공합니다. 검토 응답은 `units`와 `rules` 배열입니다. 각 행에 `id`, `status`, `reason`, `relatedIds`를 반환합니다. `status`는 `pass`, `violation`, `uncertain`, `not_applicable` 중 하나이며, 문장 행에는 `not_applicable`을 쓸 수 없습니다. 문장 행은 규칙 ID를, 규칙 행은 문장 ID를 참조합니다. 통과 판정에는 비어 있지 않은 근거와 관련 ID가 필요합니다. 모든 ID를 한 번씩 판정해야 하며, 실행기가 누락·중복과 잘못된 참조를 검사합니다.

첫 검토를 통과한 후보는 이전 판정 없이 한 번 더 검토합니다. 두 번 모두 통과한 동일 문자열만 `consume`에 전달합니다. 위반·판정 보류는 재작성 대상으로 돌리고, 응답 형식·근거 누락은 오류로 중단합니다. 재작성 입력의 `revision`에는 직전 `candidate`와 `issues`가 들어갑니다. 반환값의 `reviews`에는 각 시도의 후보와 검토 결과가 남습니다. 의미 판정은 연결한 모델이 수행하며, 검토 통과가 모든 오류의 부재를 증명하지는 않습니다.


작성 단계에서 `write`는 다음 객체를 반환합니다.

```json
{
  "strings": { "title": "메모가 없어요", "button": "메모 쓰기" },
  "openQuestions": [],
  "styleConflicts": []
}
```

`slots`는 필요한 문자열의 이름입니다. 지정하지 않으면 `body` 하나를 사용합니다. `requiredTokens: { body: ['{name}'] }`으로 원문에 남겨야 할 템플릿 변수를 지정할 수 있습니다. 슬롯이나 변수가 빠지거나 응답 형식이 다르면 `consume`을 호출하지 않습니다. `consume`에서 발생한 오류는 호출자에게 전달하며 자동으로 재시도하지 않습니다.

반환값의 `status`는 `delivered` 또는 `blocked`입니다. `delivered`는 문자열 조건 검사와 연결된 검토기를 통과해 `consume`까지 실행됐다는 뜻입니다. 검토 모델의 판단과 실제 표시 상태는 테스트로 확인해 주세요.

## 기존 문체 지침 연결하기

- `document`: Markdown 전체 또는 `section`으로 지정한 부분을 읽습니다.
- `skill`: `SKILL.md`에서 `section`으로 지정한 부분만 읽습니다.
- `pack`: 실행 코드가 없는 JSON 문체 팩을 읽습니다.

```json
{
  "schemaVersion": 1,
  "id": "my-voice",
  "instructions": ["설명은 해요체로 쓴다."],
  "voice": { "register": "해요체" },
  "scope": ["ui"]
}
```

문체 참조의 `priority`는 기본값이 20이며 큰 값이 우선합니다. `sha256`을 지정하면 문서가 해당 해시와 다를 때 오류를 반환합니다. 참조한 원본 파일은 수정하지 않습니다.

필수 작성 규칙은 `constraints`, 선택한 문체는 `layers`에 담깁니다. 문체의 우선순위를 높여도 필수 규칙은 함께 전달됩니다. 규칙은 현재 요청의 목적과 승인된 인용, 의도한 표현을 보존하도록 지시합니다. 자연어로 쓴 지침끼리 의미가 충돌하는지는 작성 모델이 판단합니다.

## 문구 검사

```sh
writing-authoring audit article.md --profile public --json
writing-authoring prepare context.json
writing-authoring prepare-project context.json .writing-authoring.json
```

프로필은 `public`, `report`, `proposal`, `voice`입니다. 종료 코드는 지적 없음 `0`, 검토할 표현 있음 `1`, 입력 오류 `2`입니다. 검사기는 알려진 표현을 찾아 위치와 이유를 반환합니다. 원문은 수정하지 않습니다.

## 프로젝트 규칙을 강제하기

프로젝트 루트의 `.writing-authoring.json`에 사용할 규칙팩과 파일을 지정합니다.

```json
{
  "check": {
    "packs": ["./writing-rules.json"],
    "surfaces": {"proposal": ["resume", "proposal"]},
    "targets": [
      {"files": ["src/app/**/*.tsx"], "exclude": ["src/app/admin/**"], "packs": ["publication"]},
      {"files": ["src/app/admin/**/*.tsx"], "packs": ["plain-admin"]}
    ],
    "allow": [
      {"rule": "publication/admin-approval", "contains": "관리자 승인을 요청하세요", "reason": "실제 가입 절차"}
    ]
  }
}
```

`packs`는 모든 대상에 적용합니다. `surfaces`는 작성 실행기가 해당 매체의 글을 쓸 때 추가합니다. 기본 규칙팩은 다음과 같습니다.

| 이름 | 찾는 문구 |
|---|---|
| publication | 공개 글에 드러난 내부 운영 설명 |
| plain-admin | 관리자 화면에 남은 개발 용어 |
| resume | 지원서에 지어낸 동기와 포부 |
| proposal | 제안서의 상투적인 약속과 일반 절차 |
| defensive-claims | 측정·검사 결과에 덧붙인 변명 |
| plain-korean | 어색하거나 뜻이 드러나지 않는 표현 |

회사 이름이나 제품 용어처럼 공개하지 않을 규칙은 프로젝트의 JSON 파일에 둡니다.

```json
{
  "schemaVersion": 1,
  "id": "my-project",
  "rules": [
    {"id": "old-name", "pattern": "옛 서비스명", "message": "새 서비스명을 쓰세요.", "severity": "block"}
  ]
}
```

`block`은 검사를 실패시키고 `review`는 지적만 출력합니다. 소스 파일에서는 한글이 포함된 문자열과 화면 텍스트를 검사합니다. 주석과 영문 문자열은 검사하지 않습니다.

```sh
npm exec -- writing-authoring check
npm exec -- writing-authoring install-hook --target .
```

기존 pre-commit 훅이나 `core.hooksPath`가 있으면 설치기는 파일을 바꾸지 않고 추가할 명령을 알려 줍니다. CI에서는 `check`를 실행하세요.

## 화면 문자열 조건과 리소스

```js
import { createAuthoringWorkflow, renderStringResources } from 'writing-authoring-kit'

const author = createAuthoringWorkflow({
  write: callYourModel,
  consume: strings => renderStringResources(strings, { format: 'android-xml' })
})
await author({
  task: '선택한 항목을 삭제하는 버튼을 작성한다.',
  surface: 'ui',
  sources: [{ id: 'behavior', text: '선택된 항목을 삭제한다.' }],
  slots: ['delete_button'],
  textContracts: {
    delete_button: { maxLength: 24, singleLine: true, placeholders: ['%1$d'] }
  }
})
```

`maxLength`는 화면 너비 대신 유니코드 grapheme 수를 셉니다. 가족 이모지나 결합 문자는 한 글자로 계산합니다. 변수 이름도 입력 문자열 그대로 계산하므로 실제 숫자·이름을 넣었을 때의 너비는 화면에서 확인해 주세요. `allowEmpty: true`로 빈값을 허용할 수 있습니다. 기본값은 빈값 금지, `format: 'plain'`입니다. `format`에는 `markdown`, `html`도 지정할 수 있습니다.

`placeholders`는 `{count}`, `%@`, `%1$s`, `%2$d`와 같은 변수의 종류·개수를 검사합니다. 같은 변수를 두 번 써야 하면 배열에 두 번 넣습니다. 사용자 정의 변수도 지정할 수 있습니다. ICU 복수형 문법을 한 문자열에 넣는 대신 분기를 별도 슬롯으로 작성하고 원래 리소스 구조에 연결합니다. `requiredTokens`는 기존 API의 문자열 포함 검사로 유지합니다.

`renderStringResources`는 새 리소스 내용을 반환합니다. `android-xml`은 Android string·plurals, `ios-strings`는 iOS의 단순 문자열, `json`은 슬롯과 복수형 대응표를 출력합니다. 기존 파일을 자동 덮어쓰지 않습니다. Android 복수형은 `pluralGroups: { items: { one: 'item_one', other: 'item_other' } }`처럼 슬롯을 연결하며 `other`가 필요합니다. iOS 복수형은 소비 프로젝트의 String Catalog·stringsdict에 분기를 연결합니다. `ios-strings`에 복수형을 전달하면 오류를 반환합니다.

`encodeText(text, format)`은 `html-text`, `xml-text`, `ios-string`, `json-string`, `swift-string`, `android-string`을 지원합니다. 웹 DOM에는 `textContent`나 프레임워크의 일반 텍스트 바인딩을 사용합니다. HTML 출력 모드는 HTML 정화기가 아닙니다. SwiftUI·UIKit·Compose는 리소스에서 읽은 최종 문자열을 표시합니다. SwiftUI에서 이미 완성된 문자열은 `Text(verbatim:)`으로 표시할 수 있습니다.

검토를 끝내지 못하면 `status: 'blocked', reason: 'review'`와 지적을 반환하고 `consume`을 호출하지 않습니다. 응답 형식 오류·모델 호출 실패·입출력 한도 초과는 오류로 전달합니다. `maxRequestCharacters`의 기본값은 120,000이며 요청 전체의 JSON 길이입니다. 소비 프로젝트는 기존 문구 유지나 재시도를 결정합니다. 부분 초안과 검토 기록을 화면에 표시하지 않습니다.

문장 행에는 `necessity`와 `contribution`도 반환합니다. `necessity`는 `information`, `structure`, `redundant`, `uncertain` 중 하나입니다. `contribution`에는 삭제할 때 사라지는 정보를 적습니다. 중복·판정 보류를 통과 상태로 반환해도 실행기가 전달을 막습니다. `structure`는 입력의 `allowsStructure`가 참인 제목·출처·빈 슬롯에만 사용할 수 있습니다. `runtimeContext`에는 소비 호출 전 상태와 완료한 검토 횟수가 들어갑니다. 원고 내용과 실행 절차를 구분해 판정합니다.

## 호스트 정책과 추가 검사 연결하기

`prepare(context)`를 주입하면 루트 API는 파일이나 저장된 워크플로 설정을 찾지 않습니다. 준비 함수는 공통 작성 규칙과 프로젝트 자료·문체를 합친 `Prepared`를 반환합니다. 순수 `/workflow` 진입점에서는 `prepare`가 필수입니다. 파일 기반 기본값을 사용하려면 루트 API에서 `prepare`를 생략합니다.

`checks`는 `{ id, inspect }` 배열입니다. ID는 영문·숫자로 시작하며 영문·숫자·마침표·밑줄·하이픈으로 128자까지 지정합니다. 중복 ID는 거부합니다. `inspect`는 `{ context, candidate, attempt }` 복사본을 받고 `{ issues: string[] }`를 반환합니다. 지적이 없으면 빈 배열을 반환합니다. 원문·인용·수치의 승인 기준은 호스트가 정합니다.

```js
const author = createAuthoringWorkflow({
  prepare: prepareWithYourPolicy,
  write: callYourModel,
  checks: [{
    id: 'approved-count',
    inspect: ({ candidate }) => ({
      issues: candidate.body.includes('12개') ? [] : ['승인한 수량 12개를 보존한다.']
    })
  }],
  consume: strings => saveYourText(strings.body)
})
```

예제의 준비·모델·저장 함수는 호스트에서 제공합니다. 수량 검사는 이 예제의 요청에만 해당합니다. 임의의 글에서 수치·의미 보존을 판정하는 일반 검사로 쓰지 않습니다.

검사는 등록 순서로 실행하며 첫 지적에서 멈춥니다. 재작성에는 검사 ID와 이유를 전달하고, 수정 후보는 첫 검사부터 다시 실행합니다. 각 검사는 독립된 입력 복사본을 받습니다. 잘못된 반환 형식이나 콜백 오류는 호출자에게 전달하며 `consume`을 실행하지 않습니다. 결과의 `checkResults`에는 실행한 검사 ID와 지적이 남습니다. 호스트가 콜백 안에서 수행하는 외부 작업은 호스트가 관리합니다.
