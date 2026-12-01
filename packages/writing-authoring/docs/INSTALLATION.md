# 설치와 제거

스킬로 쓰려면 **Codex·Claude 스킬**, 자동 작성 프로그램에 연결하려면 **개발자용 라이브러리** 절을 따라갑니다. Claude 플러그인과 스킬 ZIP은 스킬을 설치하는 다른 방법입니다.

## 터미널 설치 준비

Node.js 20 이상에서 실행합니다. npm에서 버전을 지정해 설치합니다.

```sh
npm install --save-dev writing-authoring-kit@0.10.1
npx --no-install writing-authoring --version
```

소스에서 빌드할 때는 저장소 루트에서 실행합니다.

```sh
npm ci --ignore-scripts
npm run release:build
```

빌드 결과는 `artifacts/release/`에 생성됩니다. npm 설치에는 `.tgz`, 스킬 업로드에는 스킬 ZIP, 플러그인 설치에는 플러그인 ZIP을 사용합니다. `SHA256SUMS`에는 각 파일의 해시가 담깁니다.

## 개발자용 라이브러리

자동 작성 프로그램에서 import하려면 위의 `--save-dev` 설치 대신 실행 의존성으로 설치합니다.

```sh
npm install writing-authoring-kit@0.10.1
```

이후 [API 안내](USAGE.md)에 따라 `prepareAuthoring` 또는 `createAuthoringWorkflow`를 기존 모델 호출에 연결합니다.

## Codex·Claude 스킬

앞의 터미널 설치 준비를 마친 뒤, 스킬로 사용할 프로젝트에서 다음 명령을 실행합니다.

```sh
npx --no-install writing-authoring install --client codex --target .
npx --no-install writing-authoring doctor --client codex --target .
```

Claude에서는 `--client claude`를 사용해 주세요. Codex 스킬은 `.agents/skills/write-with-voice`, Claude 스킬은 `.claude/skills/write-with-voice`에 설치됩니다. 기존 `AGENTS.md`·`CLAUDE.md`와 프로젝트 소스는 수정하지 않습니다.

터미널에서 처음 설치할 때는 문체 지침이 충돌하거나 답하지 못한 질문이 있을 때의 처리 방식을 묻습니다. 기본값은 충돌을 패키지 지침에 따라 해결하고, 확인된 사실로 계속 작성하는 것입니다. 비대화형 설치에도 같은 기본값을 씁니다. 두 경우 모두 작성을 멈추게 하려면 다음과 같이 설정해 주세요.

```sh
npx --no-install writing-authoring configure --target . --on-conflict block --on-question block
```

설정은 `.writing-authoring-workflow.json`에 저장됩니다. 설치한 스킬은 새 세션에서 읽거나 앱의 스킬 새로고침 기능으로 불러옵니다.

매번 스킬 이름을 지정하지 않으려면 프로젝트의 에이전트 지침에 다음 내용을 한 번 추가해 주세요.

> 글이나 화면 문구를 작성할 때 write-with-voice 스킬과 프로젝트 문체 지침을 읽고 적용하세요. 완성된 문구를 원고나 화면에 사용하세요.

## Claude 플러그인

`writing-authoring-0.10.1.zip`을 풀고 실행합니다.

```sh
claude plugin validate /path/to/writing-authoring --strict
claude --plugin-dir /path/to/writing-authoring
```

마켓플레이스로 설치하려면 공개 저장소를 지정해 주세요.

```text
/plugin marketplace add gelb2/writing-authoring
/plugin install writing-authoring@writing-authoring-kit
```

## 스킬 ZIP과 범용 설치기

스킬 업로드용 파일은 `write-with-voice-0.10.1.zip`입니다. Claude·Codex 앱 화면에서의 업로드와 자동 선택은 아직 검증하지 않았습니다.

Vercel Skills 1.7.0을 쓴다면 압축을 푼 패키지의 `skills` 폴더를 지정해 주세요. 이 설치기는 Node.js 22.20 이상에서 실행합니다.

```sh
npx skills@1.7.0 add /path/to/writing-authoring/skills --skill write-with-voice --agent codex claude-code --copy
npx skills@1.7.0 remove write-with-voice
```

제거할 때 `agent`를 지정하면 공용 스킬 사본이 남을 수 있습니다. 위 명령처럼 스킬 이름으로 제거하면 공용 사본도 지워집니다. Vercel Skills로 설치한 스킬은 같은 설치기로 관리해 주세요.

## 스킬 업데이트와 롤백

새 버전의 npm 패키지를 설치한 뒤 스킬을 업데이트합니다.

```sh
npx --no-install writing-authoring update --client codex --target . --dry-run
npx --no-install writing-authoring update --client codex --target .
npx --no-install writing-authoring rollback --client codex --target .
npx --no-install writing-authoring uninstall --client codex --target .
npm uninstall writing-authoring-kit
```

`rollback`은 직전 스킬 사본을 복원합니다. npm 의존성 버전은 따로 되돌려야 합니다. `uninstall` 뒤에도 사용자 설정은 남습니다. 설치된 파일을 직접 수정했다면 업데이트·제거를 중단하고 해당 파일을 보존합니다.
