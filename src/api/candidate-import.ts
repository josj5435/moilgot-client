export const MAX_IMPORT_SIZE = 1_000_000;

export type ImportPlace = {
  address: string;
  addressDetail: string;
  placeName: string;
  recommendationReason: string;
  isAnonymous?: boolean;
};

const fields = new Set(['address', 'addressDetail', 'placeName', 'recommendationReason', 'isAnonymous']);

export const placeJsonExample = JSON.stringify([{
  address: '서울 중구 세종대로 110',
  placeName: '서울시청',
  addressDetail: '',
  recommendationReason: '지하철로 모이기 쉬워요.',
}], null, 2);

export function placeJsonPrompt(remainingSuggestions: number) {
  return `다음 조건에 맞는 모임 장소를 최대 ${remainingSuggestions}곳 추천해 줘.

지역: [지역 입력]
모임 조건: [인원, 예산, 원하는 분위기 입력]

모일곳에서 가져올 수 있도록 아래 형식의 JSON 배열만 출력해 줘.
address는 필수이고 시·구와 건물번호 또는 지번이 포함된 실제 주소를 써 줘. 주소를 확인하지 못한 장소는 제외해 줘.
placeName(100자), addressDetail(200자), recommendationReason(1,000자)은 선택이며 모르면 생략해 줘.
초대 코드, 아이디, 이메일, 좌표는 넣지 마.

${placeJsonExample}`;
}

export function parsePlaceJson(value: string): ImportPlace[] {
  if (value.length > MAX_IMPORT_SIZE) throw new Error('JSON 크기는 1MB 이하여야 해요.');
  const text = value.trim();
  const fenced = text.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  let parsed: unknown;
  try { parsed = JSON.parse(fenced?.[1] ?? text); }
  catch { throw new Error('JSON 형식을 확인해 주세요. 예시를 복사해 비교할 수 있어요.'); }
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  if (!rows.length || rows.length > 100) throw new Error('JSON에 장소를 1~100개 입력해 주세요.');

  return rows.map((row: unknown, index) => {
    const prefix = `${index + 1}번째 장소`;
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`${prefix}는 JSON 객체여야 해요.`);
    const item = row as Record<string, unknown>;
    const unknownField = Object.keys(item).find((key) => !fields.has(key));
    if (unknownField) throw new Error(`${prefix}에 지원하지 않는 항목이 있어요. JSON 예시를 확인해 주세요.`);
    function read(key: string, label: string, max: number, required = false) {
      const value = item[key];
      if (value === undefined && !required) return '';
      if (typeof value !== 'string') throw new Error(`${prefix}의 ${label}은 문자열이어야 해요.`);
      const normalized = value.normalize('NFKC').trim();
      if (required && !normalized) throw new Error(`${prefix}의 ${label}을 입력해 주세요.`);
      if (normalized.length > max) throw new Error(`${prefix}의 ${label}은 ${max}자 이하여야 해요.`);
      return normalized;
    }
    if (item.isAnonymous !== undefined && typeof item.isAnonymous !== 'boolean') {
      throw new Error(`${prefix}의 익명 여부는 true 또는 false여야 해요.`);
    }
    return {
      address: read('address', '주소', 100, true),
      addressDetail: read('addressDetail', '상세 주소', 200),
      placeName: read('placeName', '장소 이름', 100),
      recommendationReason: read('recommendationReason', '추천 이유', 1000),
      isAnonymous: item.isAnonymous,
    };
  });
}
