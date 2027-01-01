// 반려동물 그림 (픽셀, 오른쪽을 봄) - 강아지: 시바 / 고양이: 삼색냥이 · 고등어 · 치즈냥이
//   12/30: 햄스터 · 토끼 · 앵무새(날갯짓 2장면) · 물고기(어항) 추가 — 종류 글자는 엔진 PET 토큰과 같음 (d c h r b f)
// 그림 한 줄 = 문자열 한 줄, 글자 하나 = 칸 하나
//   O 테두리 · F 털 · D 진한 털(얼룩) · S 줄무늬 · W 흰 털 · K 눈 · N 코 · P 분홍 코 · . 빈칸
const SHIBA = [
  '..........O..O....',
  '.........OFOOFO...',
  '..OO.....OFFFFO...',
  '.OFFO...OFFFFFFO..',
  '.OFO....OFFKFFWWO.',
  '..OFO...OFFFFWWWNO',
  '...OFOOOOFFFFOOOO.',
  '...OFFFFFFFFFO....',
  '...OFFFFFFFFFO....',
  '...OFWWWWWWFFO....',
  '...OFOOOOOOOFO....',
  '...OFO.....OFO....',
  '...OOO.....OOO....',
];
// 삼색냥이: 흰 바탕에 주황 · 검정 얼룩
const CALICO = [
  '.........O...O..',
  '........ODO.OFO.',
  '........ODDOFFO.',
  '.OO.....ODWWWFFO',
  'ODO.....OWKWWKWO',
  'ODO.....OWWWPWWO',
  '.ODO.....OWWWWO.',
  '..OFOOOOOWWWWO..',
  '..OFFWWDDDWWWO..',
  '..OWWWDDDWWWWO..',
  '..OWOOOOOOOOWO..',
  '..OWO......OWO..',
  '..OOO......OOO..',
];
// 줄무늬 고양이 (고등어 · 치즈냥이 같은 그림, 색만 다름): 이마 M 무늬 · 등 줄무늬 · 줄무늬 꼬리 · 흰 주둥이
const STRIPED = [
  '.........O...O..',
  '........OFO.OFO.',
  '........OFSOSFO.',
  '.OO.....OFSFSFFO',
  'OSO.....OFKFFKFO',
  'OFO.....OFWWPWFO',
  '.OSO.....OFWWFO.',
  '..OFOOOOOFWWFO..',
  '..OFSFSFSFSFFO..',
  '..OFSFSFSFWWFO..',
  '..OFOOOOOOOOFO..',
  '..OFO......OFO..',
  '..OOO......OOO..',
];

// 햄스터 (땅 위 그림은 모두 13줄로 맞춤: 발이 땅에 닿게 위를 빈 줄로 채움)
const HAMSTER = [
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '.......OO...',
  '..OOOOOFFO..',
  '.OFFFFFFFFO.',
  'OFFFFFFFKFFO',
  'OFWFFFFFFFPO',
  'OWWWWWWWWWO.',
  '.OOOOOOOOO..',
];
// 토끼: 긴 귀(안쪽 분홍) · 하얀 꼬리
const RABBIT = [
  '........OO.OO.',
  '........OPOOPO',
  '........OPOOPO',
  '........OFOOFO',
  '.......OFFFFFO',
  '......OFFFFKFO',
  '......OFFFFFPO',
  '..OOOOOFFFFFO.',
  '.OFFFFFFFFFO..',
  'OWFFFFFFFFFO..',
  'OWFFFFFFFFFO..',
  '.OFFOOOOOFFO..',
  '..OO.....OO...',
];
// 앵무새 (하늘을 나는 모습, 날개 위 · 아래 2장면): G 몸 · R 꼬리 · Y 부리
const PARROT_UP = [
  '.....OO.......',
  '....OGGO......',
  '....OGGGO.....',
  '.....OGGGOOOO.',
  '.OOOOGGGGGGKYO',
  'ORRGGGGGGGGGYO',
  '.OOGGGGGGGGOO.',
  '...OOOOOOOO...',
  '..............',
  '..............',
];
const PARROT_DOWN = [
  '..............',
  '..............',
  '..............',
  '.........OOOO.',
  '.OOOOOGGGGGKYO',
  'ORRGGGGGGGGGYO',
  '.OOGGOGGGGGOO.',
  '....OGGGO.....',
  '.....OGGO.....',
  '......OO......',
];
// 어항: L 유리 윗면 · B 물 · E 물풀 · T 나무 받침 (물고기는 따로 그려서 헤엄침)
const BOWL = [
  '................',
  '................',
  '................',
  '....OOOOOOOO....',
  '...OLLLLLLLLO...',
  '..OBBBBBBBBBBO..',
  '.OBBBBBBBBBBBBO.',
  '.OBBBBBBBBBBBBO.',
  '.OBBBBBBBBBBEBO.',
  '.OBEBBBBBBBBEBO.',
  '..OEBBBBBBBBEO..',
  '...OOOOOOOOOO...',
  '..OTTTTTTTTTTO..',
];

// 털색: 이름으로 하나를 골라서 같은 아이는 늘 같은 색
const SHIBA_FUR = [{ F: '#d98b4a' }, { F: '#e8b864' }, { F: '#f2ece0' }, { F: '#7a6458' }]; // 적색 · 황색 · 백색 · 흑갈색
// 고양이 털 무늬: calico 삼색 / mackerel 고등어 (회색 + 진회색 줄) / cheese 치즈 (주황 + 진주황 줄)
const CAT_COATS = {
  calico: { art: CALICO, fur: { F: '#e8a85a', D: '#3d3840' } },
  mackerel: { art: STRIPED, fur: { F: '#a3a3a0', S: '#4e4b52' } },
  cheese: { art: STRIPED, fur: { F: '#f2aa52', S: '#c9702e' } },
};
const CAT_KINDS = Object.keys(CAT_COATS); // ['calico', 'mackerel', 'cheese']
const HAMSTER_FUR = [{ F: '#e8b070', W: '#fbf7ef' }, { F: '#b9b2ad', W: '#fbf7ef' }, { F: '#fbf7ef', W: '#f2e6d6' }]; // 골든 · 회색 · 흰색
const RABBIT_FUR = [{ F: '#f4f0ea', W: '#ffffff' }, { F: '#a9a4a6', W: '#ffffff' }, { F: '#b98a62', W: '#fbf7ef' }];  // 흰색 · 회색 · 갈색
const PARROT_FUR = [{ G: '#5fb85a', R: '#e8584c' }, { G: '#5a9be0', R: '#f2c230' }, { G: '#f2c230', R: '#5fb85a' }]; // 초록 · 파랑 · 노랑
const BOWL_COLORS = { L: '#e6f4fb', B: '#9fd0e8', E: '#5fa86a', T: '#a8745a' };
const FISH_COLORS = ['#f2862e', '#e8584c', '#f2c230'];

const BASE = { O: '#2e2a33', K: '#2e2a33', N: '#2e2a33', W: '#fbf7ef', P: '#f29a9a', Y: '#f2c230' };
const CELL = 1.4; // 칸 하나 = 1.4px (사람 그림과 같은 크기감)

// 이름 → 0 ~ n-1 (글자마다 31을 곱해 섞어서, 비슷한 이름도 색이 고르게 나뉨)
function pick(name, n) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return h % n;
}

// 그림 한 장(문자열 줄) → 사각형들: 한 줄에서 같은 글자가 이어지는 칸은 사각형 하나로 묶어서 그림
function cells(art, colors, tag = '') {
  const rects = [];
  art.forEach((row, y) => { // forEach: 줄마다 (row = 그 줄 문자열, y = 몇 번째 줄)
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      if (colors[ch]) {
        rects.push(<rect key={tag + y + '-' + x} x={x} y={y} width={end - x} height={1} fill={colors[ch]} />);
      }
      x = end;
    }
  });
  return rects;
}

function PxSvg({ w, h, children }) {
  return (
    <svg className="v-pet-fig" viewBox={`0 0 ${w} ${h}`} width={Math.round(w * CELL)} height={Math.round(h * CELL)}
      shapeRendering="crispEdges" aria-hidden="true">
      {children}
    </svg>
  );
}

// coat: 고양이 무늬를 정해서 보여줄 때 (마을 테스트용), 없으면 이름으로 골라서 같은 아이는 늘 같은 무늬
// kind: d 강아지 · c 고양이 · h 햄스터 · r 토끼 · b 앵무새 · f 물고기(어항)
function Pet({ kind, name = '', coat }) {
  // 앵무새: 날개 위(.wa) · 아래(.wb) 두 장면을 겹쳐 두고 CSS 로 번갈아 보여줌 (날갯짓)
  if (kind === 'b') {
    const colors = { ...BASE, ...PARROT_FUR[pick(name, PARROT_FUR.length)] };
    return (
      <PxSvg w={PARROT_UP[0].length} h={PARROT_UP.length}>
        <g className="wa">{cells(PARROT_UP, colors, 'a')}</g>
        <g className="wb">{cells(PARROT_DOWN, colors, 'b')}</g>
      </PxSvg>
    );
  }
  // 물고기: 어항 + 안에서 헤엄치는 물고기 한 마리 (.v-fish)
  if (kind === 'f') {
    const fish = FISH_COLORS[pick(name, FISH_COLORS.length)];
    return (
      <PxSvg w={BOWL[0].length} h={BOWL.length}>
        {cells(BOWL, { ...BASE, ...BOWL_COLORS })}
        <g className="v-fish">
          <rect x={4} y={7} width={1} height={2} fill={fish} opacity={0.8} />
          <rect x={5} y={7} width={3} height={2} fill={fish} />
          <rect x={7} y={7} width={1} height={1} fill={BASE.O} />
        </g>
      </PxSvg>
    );
  }
  let art = SHIBA;
  let fur = SHIBA_FUR[pick(name, SHIBA_FUR.length)];
  if (kind === 'c') {
    const cat = CAT_COATS[coat] || CAT_COATS[CAT_KINDS[pick(name, CAT_KINDS.length)]];
    art = cat.art;
    fur = cat.fur;
  } else if (kind === 'h') {
    art = HAMSTER;
    fur = HAMSTER_FUR[pick(name, HAMSTER_FUR.length)];
  } else if (kind === 'r') {
    art = RABBIT;
    fur = RABBIT_FUR[pick(name, RABBIT_FUR.length)];
  }
  return <PxSvg w={art[0].length} h={art.length}>{cells(art, { ...BASE, ...fur })}</PxSvg>;
}

export default Pet;
