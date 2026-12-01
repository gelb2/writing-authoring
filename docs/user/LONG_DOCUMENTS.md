# 장문 편집

`createDocumentWorkflow`는 원고를 나눠 편집하고, 각 부분을 검토한 뒤 하나의 문서로 합칩니다. `write`와 `review`에는 사용하는 모델 호출을 연결하고, `consume`에는 완성된 문서를 저장하는 함수를 연결합니다.

```js
import { createDocumentWorkflow } from 'writing-authoring-kit'

const editDocument = createDocumentWorkflow({
  write: writeWithYourModel,
  review: reviewWithYourModel,
  consume: text => saveYourDocument(text),
  maxRevisions: 1
})

const result = await editDocument({
  task: '보고서를 존댓말로 다듬는다. 수치와 조건은 보존한다.',
  intent: 'edit',
  text: manuscript,
  format: 'markdown',
  maxChunkCharacters: 8000,
  contextCharacters: 400,
  documentGuide: '용어는 고객·주문·결제로 통일한다.',
  protectedRanges: [{ start: quoteStart, end: quoteEnd }]
})
```

예제의 모델 호출·저장 함수와 `manuscript`, `quoteStart`, `quoteEnd`는 호출하는 프로그램에서 제공합니다. 범위는 JavaScript 문자열의 인덱스로 지정하며 `end`는 포함하지 않습니다. 보호할 범위가 없으면 `protectedRanges`를 생략합니다.

장문 실행기는 원문을 기준으로 작성·검토 요청 크기를 미리 계산해 필요하면 조각을 줄입니다. 편집·번역에서 원문의 숫자와 직접 인용을 보존합니다. 숫자를 고치라는 사용자 지시가 있을 때만 `preserveNumbers: false`를 전달합니다. Markdown 인용 줄은 원문 그대로 둡니다.

## 분할과 재결합

페이지 수는 글꼴과 여백에 따라 달라집니다. 분할 기준은 `maxChunkCharacters`이며 JavaScript 문자열 길이로 계산합니다. 기본값은 8,000입니다. 문단과 줄 경계를 우선하고, 긴 문단은 공백이나 문자열 경계에서 나눕니다. 이모지의 서로게이트 쌍은 나누지 않습니다.

각 부분에 ID를 부여하고 원문 순서를 기록합니다. 모델은 지정된 ID별 문자열을 반환합니다. ID가 빠지거나 추가되면 결과를 받지 않습니다. 인접 문맥은 참고 자료로만 전달하고 최종 문서에는 합치지 않습니다.

각 호출에는 같은 작성 규칙·문체 지침·`documentGuide`를 전달합니다. 앞뒤 원문과 직전에 편집한 부분의 끝도 함께 전달합니다. `contextCharacters`는 각각의 길이이며 기본값은 400입니다.

`format: 'markdown'`에서는 제목·코드 블록·YAML 프런트매터를 원문 그대로 보존합니다. 직접 지정한 보호 구간도 수정하지 않습니다. 인라인 코드와 링크 대상은 결과에 남아 있는지 검사합니다.

## 검토와 중단

`review`는 원문·작성 지침·후보 문자열과 문장·규칙 목록을 받습니다. 전달된 `outputSchema`에 따라 `units`와 `rules` 배열을 반환합니다. 각 행에는 `id`, `status`, `reason`, `relatedIds`를 적습니다. 상세 형식은 [사용법](USAGE.md)의 검토 계약을 따릅니다. 같은 후보를 두 번 검토하며 두 번째 호출에는 이전 판정을 전달하지 않습니다.

검토에서 실패하면 직전 후보와 지적 내용을 넣어 다시 작성하고 두 검토를 다시 실행합니다. `maxRevisions`는 재작성 횟수이며 기본값은 1입니다. 재작성 후에도 실패하면 `status: 'blocked'`, `reason: 'review'`로 끝나고 문서를 저장하지 않습니다. 전부 통과하면 원래 순서로 합쳐 `consume`을 한 번 호출합니다. 저장 실패는 호출자에게 전달합니다.

코드는 ID·범위·보호 구간·필수 문자열을 검사합니다. 문맥·논리·문체는 `review`에 연결한 모델이 검토합니다. 조각별 검토에는 인접 문맥이 포함되며, 문서 전체를 한 번에 다시 읽는 검토는 수행하지 않습니다.

## 중간 저장과 이어하기

`checkpoint`에 `load(key)`와 `save(key, record)`를 제공하면 검토를 통과한 부분을 저장합니다. 저장 위치는 호출하는 프로그램에서 정합니다. 재실행하면 저장된 부분을 재사용하고 나머지를 처리합니다.

중간 저장을 쓸 때는 `cacheKey`도 지정합니다. 모델·검토 방식이 바뀌면 이 값을 바꿔 주세요. 원문·작성 규칙·문체·작업 지시·분할 설정이 바뀌면 이전 결과는 재사용하지 않습니다. 저장 기록의 ID나 해시가 맞지 않으면 중단합니다.

## 호출 크기

`maxRequestCharacters`는 규칙·문맥·원문·스키마 또는 검토 후보를 포함한 요청 JSON의 최대 길이입니다. 기본값은 120,000입니다. 이를 넘으면 모델 호출 전에 오류를 반환합니다. 원문이나 규칙을 자동으로 잘라내지 않습니다.

글자 수는 토큰 수와 다릅니다. 모델의 입력·출력 한도에 맞춰 조각과 문맥 크기를 설정해 주세요. A4 한 장과 100장 모두 같은 절차를 사용하며, 긴 문서는 조각 수와 모델 호출 수가 늘어납니다.

현재 API는 기존 원고의 `edit`와 `translate`를 처리합니다. 새 장문을 작성하려면 먼저 절별 초안을 만들고 그 원고를 전달합니다.

체크포인트에는 두 검토의 근거를 저장합니다. 재개할 때 후보의 문장 ID와 현재 규칙 ID, 판정과 근거를 다시 검사합니다. 0.8.x의 단순 승인 체크포인트는 재사용하지 않습니다.

## 호스트 준비 함수와 추가 검사

장문에도 `prepare`와 `checks`를 연결할 수 있습니다. 루트 API에서 `prepare`를 주입하면 프로젝트 파일과 저장된 옵션을 읽지 않습니다. `/document` 진입점은 `prepare`와 `hash(value)`를 필수로 받습니다. 루트 API는 해시를 생략하면 SHA-256을 사용하며 주입한 해시를 우선합니다.

각 추가 검사는 편집할 조각의 `candidate`와 원문을 포함한 `context`를 받습니다. 문맥에는 현재 `group`과 `totalGroups`가 들어갑니다. 등록 순서와 반환 형식은 [일반 작성](USAGE.md)의 추가 검사와 같습니다. 두 차례 의미 검토 전에 실행하며 지적이 있으면 재작성합니다.

재개할 때도 저장 후보에 추가 검사를 다시 실행합니다. 실패하면 `blocked`로 끝나며 소비·새 작성은 실행하지 않습니다. 재개 검사의 `attempt`는 0입니다. 결과의 `checkResults`에 부분·시도·검사별 지적을 기록합니다.

추가 검사 ID 목록은 체크포인트 키에 포함됩니다. 검사 함수·정책·모델이 바뀌면 호스트가 `cacheKey`를 바꿉니다. 0.10.0은 체크포인트 키 버전을 바꾸므로 이전 실행의 중간 저장을 재사용하지 않습니다.
