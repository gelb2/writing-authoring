# 기여하기

문체 규칙을 제안할 때는 문제가 된 문장과 수정안을 함께 보내 주세요. 어떤 표현을 없애려는지, 무엇은 남겨야 하는지 확인할 수 있어야 합니다. 원문·직접 인용·사용자가 의도한 말투는 보존합니다.

동작을 바꾸는 수정에는 재현 입력과 예상 결과를 적어 주세요. 문체 검사에는 문제 문장뿐 아니라 그대로 통과해야 할 문장도 넣습니다. 설치기를 수정할 때는 관리 대상 밖의 파일이 바뀌지 않는지 확인합니다.

패키지 작업을 이어받을 때는 [인수인계](docs/maintainers/HANDOVER.md)에서 현재 상태를 확인해 주세요. 실제 모델 검사와 비공개 게시 명령은 [검사·배포 절차](docs/maintainers/OPERATIONS.md)에 있습니다.

문서를 바꿀 때는 [정본과 갱신 순서](docs/maintainers/DOCUMENTS.md)를 따릅니다. 사용자 문서는 패키지 안의 정본을 수정하고 같은 이름의 `docs/user/` 사본을 맞춥니다. 배포 검사는 두 폴더의 Markdown 목록과 내용을 대조합니다.

## 로컬 검사

Node.js 20 이상에서 실행합니다.

```sh
npm ci --ignore-scripts
npm test
npm run release:build
npm run release:verify
```

## 버전 변경

`npm run release:version -- <version>`을 실행한 뒤 [변경 내역](packages/writing-authoring/CHANGELOG.md)과 [버전 안내](packages/writing-authoring/LIFECYCLE.md)를 갱신해 주세요. 기존 호출 코드를 바꿔야 한다면, 바꿀 부분과 새 예제를 함께 적습니다.

## 라이선스

기여 코드는 MIT로 배포합니다. 외부 코드를 포함할 때는 해당 코드의 라이선스와 저작권 표시를 유지해 주세요.
