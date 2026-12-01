# 사용자 문체 연결

공통 규칙은 기본값이다. 사용자가 지정한 문체를 유지하며 불필요한 메타카피와 상투 표현을 줄인다. 존댓말·유머·직설성·의도적 반복을 모두 같은 문체로 통일하지 않는다. 사실·인용·수치·기능 의미는 문체 옵션으로 바꾸지 않는다.

프로젝트 루트의 `.writing-authoring.json` 예시:

```json
{
  "styleSources": [
    {"kind":"document","path":"docs/voice.md","priority":20},
    {"kind":"skill","path":".agents/skills/brand/SKILL.md","section":"문체","priority":30}
  ]
}
```

경로는 설정 파일 기준이다. document는 문체 전용 Markdown 전체 또는 `section`으로 지정한 제목의 내용을 읽는다. skill은 반드시 문체 섹션을 지정한다. 게시·도구 실행·권한 변경 지시는 가져오지 않는다. 참조된 다른 문서를 무제한 따라가지 않는다. 명시적인 현재 요청이 우선하며 숫자가 높은 priority의 문체를 우선한다. 동급 지침이 의미상 충돌하면 작업 범위로 판단한다. 해결되지 않으면 기본적으로 패키지 지침으로 계속 작성하고 충돌 기록을 본문과 분리한다. 중단 옵션이 설정된 경우에만 소비 단계를 멈춘다.

문체 팩은 실행 코드 없는 JSON이다. 다음 필드만 허용한다. 외부 참조·상속은 지원하지 않는다.

```json
{
  "schemaVersion":1,
  "id":"my-brand",
  "scope":["ui"],
  "instructions":["문장을 짧게 쓴다. 실제 행동을 버튼 이름으로 쓴다."],
  "voice":{"register":"해요체","humor":false},
  "examples":["변경 내용을 저장할까요?"]
}
```

`kind: "pack"`과 파일 경로로 연결한다. `scope`는 선택 사항이며 생략하면 모든 매체에 적용한다. 예시는 말투 자료이며 새 원고의 사실 근거가 아니다. 문서의 자유 서술은 모델이 해석한다. 코드의 충돌 검사는 구조화된 `voice`의 같은 키만 비교하며 모든 의미 충돌을 탐지하지 않는다.

스크립트를 이용할 때는 `prepare context.json`을 사용한다. context에 `task`, `surface`(기본 ui), `intent`(draft/edit/review/translate), `styleSources`, 선택 사항인 `sources`, 현재 요청의 `voice`를 넣는다. 경로는 context 파일 기준이다. 프로젝트 설정을 직접 읽는 흐름은 `prepare-project context.json config.json`을 쓴다. 문체 원본은 수정하지 않는다. 파일 경로·SHA-256은 반환된 정책에 기록하며 실제 제품 문구에는 넣지 않는다. `sha256`을 참조에 지정하면 다른 버전은 거부한다.

작성 전 반환된 instructions를 기존 작성 세션에 적용한다. 사용자에게 JSON 결과를 강요하지 않고 요청한 화면·코드·원고를 만든다. 외부 모델 호출은 없다. 이 스킬이 선택되는지와 작성 규칙을 실제로 따르는지는 호스트 동작과 행동 평가로 확인해야 한다.
