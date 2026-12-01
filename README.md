# Writing Authoring

[![Version 0.10.1](https://img.shields.io/badge/version-0.10.1-blue)](packages/writing-authoring/CHANGELOG.md)
[![MIT License](https://img.shields.io/badge/license-MIT-green)](packages/writing-authoring/LICENSE)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)](docs/user/INSTALLATION.md)
[![JavaScript ESM](https://img.shields.io/badge/JavaScript-ESM-F7DF1E?logo=javascript&logoColor=black)](docs/user/USAGE.md)
[![TypeScript declarations](https://img.shields.io/badge/TypeScript-declarations-3178C6?logo=typescript&logoColor=white)](docs/user/USAGE.md)
[![Claude and Codex skills](https://img.shields.io/badge/skills-Claude%20%7C%20Codex-8A2BE2)](docs/user/INSTALLATION.md)
[![macOS tested](https://img.shields.io/badge/macOS-tested-555555)](docs/user/ARCHITECTURE.md)
[![npm](https://img.shields.io/npm/v/writing-authoring-kit?logo=npm)](docs/user/INSTALLATION.md)

npm의 공개 버전은 [0.10.0](https://www.npmjs.com/package/writing-authoring-kit/v/0.10.0)입니다. [0.10.1 수정판](https://github.com/gelb2/writing-authoring/releases/tag/v0.10.1)은 GitHub에서 받을 수 있으며, 이 문서의 0.10.1 npm 설치 명령은 레지스트리에 게시한 뒤 사용할 수 있습니다.

웹·앱 문구와 원고를 쓰기 전에 글쓰기 규칙을 전달하는 스킬과 JavaScript 라이브러리입니다. 프로젝트의 문체와 사실은 유지하고, 요청하지 않은 면책과 반복 설명은 덜어내도록 지시합니다.

[제작자의 변](#제작자의-변) · [개발 인수인계](docs/maintainers/HANDOVER.md)

## 기능

- 원고·보고서·홍보문·UI 문구를 쓰는 단계부터 규칙을 적용합니다.
- 기존 Markdown 문서·스킬·JSON 문체 팩을 함께 읽습니다.
- Claude·Codex용 스킬과 Claude 플러그인을 제공합니다.
- `prepareAuthoring`·`createAuthoringWorkflow`로 기존 모델 호출에 연결합니다.
- 스킬을 설치·업데이트·롤백·제거할 때 사용자가 고친 파일을 보존합니다.

별도로 설치해야 할 실행 의존성이나 필수 AI API 키는 없습니다. 글은 이미 쓰고 있는 에이전트나 애플리케이션의 모델이 작성합니다.

## 사용 방법 선택

| 하려는 일 | 사용할 방식 | 필요한 작업 |
|---|---|---|
| Claude·Codex에 원고나 화면 작성을 맡기기 | [스킬로 사용](#스킬로-사용하기) | 스킬을 설치하고 에이전트가 읽도록 연결합니다. |
| 직접 만든 프로그램에서 AI로 글을 자동 작성하기 | [개발자용 라이브러리](#개발자용-자동-작성-프로그램에-연결하기) | npm 패키지를 설치하고 기존 모델 호출과 결과 저장 코드에 연결합니다. |

npm 패키지는 `writing-authoring-kit`입니다. 공개 소스와 릴리스는 [GitHub](https://github.com/gelb2/writing-authoring)에서 제공합니다.

## 스킬로 사용하기

Claude·Codex에 글이나 화면 작성을 맡기려면 먼저 아래와 같이 npm 패키지를 설치해 스킬 설치 명령을 준비합니다.

```sh
npm install --save-dev writing-authoring-kit@0.10.1
npx --no-install writing-authoring install --client codex --target .
```

Claude에서는 `--client claude`를 사용해 주세요. 설치 후 새 세션을 열거나 스킬을 새로 읽은 뒤 글이나 화면 작성을 요청합니다.

매번 스킬 이름을 말하지 않고 쓰려면 프로젝트의 에이전트 지침에 다음 내용을 한 번 추가합니다. 설치기는 기존 지침 파일을 자동으로 수정하지 않습니다.

> 글이나 화면 문구를 작성할 때 write-with-voice 스킬과 프로젝트 문체 지침을 읽고 적용하세요. 완성된 문구를 원고나 화면에 사용하세요.

스킬을 자동으로 선택하는 방식은 앱에 따라 다릅니다. 플러그인·ZIP 설치와 앱별 검증 상태는 [설치 안내](docs/user/INSTALLATION.md)에 있습니다.

## 개발자용: 자동 작성 프로그램에 연결하기

기사·보고서·UI 문구를 자동으로 만드는 프로그램을 개발할 때 사용하는 Node.js 라이브러리입니다. 프로그램 실행 시 사용하는 의존성으로 설치합니다.

```sh
npm install writing-authoring-kit@0.10.1
```

작성 지침 준비 → 작성 → 조건·의미 검토 → 필요 시 재작성 → 화면 표시·파일 저장 순서로 연결합니다. `write`는 기존 모델 호출을, `consume`은 완성된 문자열을 사용하는 코드를 받습니다.

```js
import { createAuthoringWorkflow } from 'writing-authoring-kit'

const author = createAuthoringWorkflow({
  baseDir: process.cwd(),
  write: ({ instructions, input, outputSchema }) =>
    generateWithYourModel({ instructions, input, outputSchema }),
  consume: strings => renderYourScreen(strings)
})

await author({
  task: '메모가 없는 화면의 제목과 메모 쓰기 버튼을 작성한다.',
  slots: ['title', 'button'],
  styleSources: [{ kind: 'document', path: 'docs/voice.md' }]
})
```

`generateWithYourModel`에는 기존 모델 호출을, `renderYourScreen`에는 문자열을 화면에 넣는 코드를 연결해 주세요. 작성 응답은 `{ strings, openQuestions, styleConflicts }` 형식이며, 화면에는 `strings`만 전달합니다. 검토 호출에는 문장·규칙별 근거를 담는 `{ units, rules }` 응답 스키마를 전달합니다. 같은 후보가 두 검토를 통과해야 화면에 전달합니다. 모델 함수는 호출마다 받은 스키마를 적용합니다. 자세한 입력·출력은 [API 안내](docs/user/USAGE.md)에 있습니다.

## 문서

- [설치와 제거](docs/user/INSTALLATION.md)
- [API와 문체 연결](docs/user/USAGE.md)
- [장문 편집](docs/user/LONG_DOCUMENTS.md)
- [구조와 지원 범위](docs/user/ARCHITECTURE.md)
- [버전과 호환성](packages/writing-authoring/LIFECYCLE.md)
- [변경 내역](packages/writing-authoring/CHANGELOG.md)

## 적용 범위

사실과 인용, 사용자가 의도한 거친 표현, 기능에 필요한 안내는 남깁니다. 모바일 앱에서는 작성한 문자열을 UIKit·SwiftUI·Compose·XML 등에 전달합니다.

문구 검사기는 알려진 표현을 찾습니다. 문맥과 어조는 작성 모델이 원문과 대조합니다.

## 라이선스

[MIT](packages/writing-authoring/LICENSE). 상업적 사용, 수정, 재배포가 가능합니다. 배포 시 저작권 표시와 라이선스를 유지하세요.

## 소스에서 빌드

```sh
npm ci --ignore-scripts
npm test
npm run release:build
npm run release:verify
```

설치 파일은 `artifacts/release/`에 생성됩니다.

## 제작자의 변

당신이 광고주이자 마케터이자 작가라고 가정해 보자.

> 이 제품을 사용하면 예뻐진다는 것을 보증하지 않습니다.
>
> 우리 시스템은 상시 정상 동작을 보증하지 않습니다.
>
> 주인공이 불쌍합니다. 불쌍한 이유는 실연당했기 때문입니다.

이따위 문장이 초안에 나오면 어떻겠는가?

나는 모 정치인의 정치 여정을 시각화하는 웹 프로젝트를 개발하고 있었다. 그때 내가 겪은 분노는 당신이 지금 생각하는 것 이상이었다. 참다못해 이걸 만들었다.

외부 스킬이나 하네스를 가져다 쓰는 것도 고려했다. 하지만 나에게는 나쁜 버릇이 있다. 남이 만든 라이브러리를 들이기 전에, 내 프로젝트와 얼마나 깊게 얽힐지부터 따진다. 서드파티 라이브러리를 들인다는 것은 내 프로젝트와 결혼시키는 일이다. 설치 명령 한 줄로 끝나는 관계가 아니다.

그래서 우선 가벼운 패키지를 직접 만들어 보기로 했다. 목표는 간단했다. 사용자가 매번 프롬프트를 깎거나 같은 지적을 반복하지 않아도, 최종 결과물에 이런 문장이 나오지 않는 것. 이 패키지가 돌아가고 있다는 사실조차 신경 쓰지 않아도 되는 것.

### 창백한 불꽃

글이라는 분야에 있어서 내 롤모델은 블라디미르 나보코프, 코멕 매카시다. 내가 아직 충분히 실력 있는 개발자가 아니어서 잘 모르겠다만, 나는 나의 지시(나는 개인적으로 지시라기보다는 디렉팅, 취조, 드잡이라는 표현을 많이 한다) 없이 AI가 저 둘만큼의 텍스트적 충격을 준 것을 본 적이 없다.

지금은 맞춤법이든 문장의 구조든 그리 신경 쓰지 않고 코드의 정합성과 절차의 순서, 캡슐화 같은 것만 신경 쓰는 일개 개발자이지만, 나는 글이라는 걸로 적어도 편의점 아르바이트 수준의 돈을 벌어봤다. 그 정도밖에 안 되는 나조차도 지시 없이 만들어진 AI의 글을 보면, 마치 머릿속에 곰팡이가 피는 듯한 느낌이 든다.

인스타그램? 거기에서 활동하는 프로 작가들, 특히 대사를 한 줄 한 줄 공들여서 쓰는 작가들은 정말 존경한다. 하지만 나는 대사 한 줄 한 줄에서 노골적으로 AI의 느낌이 나는 작품을 보면 공학적인 혐오감이 든다.

서울대학교 공식 유튜브에 출연한 문학평론가 신형철 교수는 AI가 쓴 글의 지나친 유려함을 지적했다. 읽고 나서도 붙잡을 것이 남지 않는다는 것이다. 그가 말한 좋은 글의 ‘야생성’은 단점이 분명하지만 강력한 장점도 있는 글에 있었다. 나는 그 의견에 동의한다. ([공식 영상, 3분 53초부터](https://www.youtube.com/watch?v=qE_wJVYPKh4&t=233s))

공학적인 관점에서, 버그에게 필요한 건 두 가지다. 살충제와 라이터 불꽃.

### 신택틱 슈가든 신세틱 슈가든, 모르고 쓰면 당뇨 온다

*Syntactic & Synthetic Sugar: Highway to Diabetes*

마케터든, 버튼에 들어갈 텍스트를 고민하는 개발자든, 바쁜 우리에게 AI가 10초 만에 주는 텍스트는 달콤하고 매끄럽다. 하지만, 나는 공학적인 혐오감이 든다. 서비스를 개발하고 텍스트를 구상하는 고객의 의도를 완전히 무시하고 철저하게 “이 텍스트 조판엔 우리 AI 제작사의 법적 책임은 일절 없습니다. 우리는 선량하고 중립적이며 공명정대합니다”라는 제작사의 도그마가 느껴지기 때문이다.

신택틱 슈가든, 신세틱 슈가든 모르고 많이 치면 당뇨 온다. 이건 타자기로 글을 쓰냐 코덱스나 클로드로 글을 쓰냐의 문제가 아니다. 일개 구독제 상품 따위가 처음으로 펜과 키보드를 잡은 사람에게 자신들의 도그마를 강요하고, 안전한 척하는 매끄러운 텍스트만 주는 것은 문학적 중범죄이자 공학적인 모순이다.

### 자기소개페이지와 정치인의 페이지를 만들며

자기소개페이지와 정치인의 페이지를 만들며, ‘이런 건 스킬이든 뭐든 모듈로 만들면 되겠다’ 싶은 것들이 쌓였다. 누구나 AI에게 작업을 지시할 때 한 번 거치게 하고 싶었던 것들을 이 패키지에 모았다.

다르게 말하면, 자기소개페이지에서 AI에게 조판을 시켜보고, 거기에서 발견되는 작은 암묵지를 정치인의 페이지를 만들 때 한 번 더 응용해보고, 이대로 양쪽 프로젝트에서 다르게 지시를 내리면 안 되겠다는 생각이 들어서 만들었다는 뜻이고, 내 자기소개페이지에는 아직 윤문할 부분이 많다는 뜻이다.

클로드든 코덱스든 드잡이질 없이 내가 원하는 것을 제시하기만 한다고 원하는 글은 나오지 않는다는 뜻이다.
