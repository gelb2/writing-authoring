// Test double for orchestration only. Never use this as a semantic reviewer.
export function pass(request) {
 const {units,rules}=request.input
 return {units:units.map(u=>({id:u.id,status:'pass',necessity:'information',contribution:'요청된 슬롯의 테스트 값을 전달한다.',reason:'테스트에서 지정한 문구를 소비 단계까지 보존한다.',relatedIds:[rules[0].id]})),rules:rules.map(r=>({id:r.id,status:'pass',reason:'이 검사는 모델 품질이 아닌 호출·전달 계약을 시험한다.',relatedIds:[units[0].id]}))}
}
export function fail(request,reason='의미 변경') {
 const result=pass(request)
 result.units[0].status='violation';result.units[0].reason=reason
 return result
}
