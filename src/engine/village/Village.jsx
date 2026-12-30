// C08 마을 이동 (인생 진행 화면 가운데 게임 화면)
// - 마을 장소가 한 화면씩 이어져 있어요: 우리 집 → 학교 → 대학교 → 일터 → 보건소 → 공원
// - 오른쪽 끝까지 걸어가면 화면이 넘어가며 다음 장소, 왼쪽 끝이면 이전 장소로 가요
// - 땅을 누르면 그 자리까지 걷고, ←·→ 방향키를 누르고 있으면 계속 걸어요. 양 끝 화살표(◀ 학교 / 일터 ▶)를 누르면 옆 장소로 가요
// - place 가 바뀌면 (학교 입학, 취업, 은퇴 …) 장소 화면을 하나씩 지나 그 장소 앞까지 알아서 걸어가요 (villageData.placeOf)
// - 권역(동·동남·남·중앙·서아시아)은 풍경·지붕 모양만 바꾸고, 라이트 테마는 노을 마을, 다크 테마는 밤 마을
// 사용법:
// <Village countryCode="IND" age={34} gender="M" place="work" urban
//    caption="인도 · 청년기 (34세, 공장 조장)"
//    myMessage="안녕하세요"                       ← 내가 보낸 채팅 (C15, 없으면 생략)
//    others={[{ id: 1, name: '라훌', age: 30, place: 'park', x: 40, message: '반가워요' }]}  ← 같은 나라 접속자 (C15)
//    costume={{ hair: 'HAIR_02', top: 'TOP_01', hat: null }}  ← 입은 착장 (C21, costumeData.js 코드, 없으면 기본 모습)
//    family={[{ id: 'mom', label: '엄마', gender: 'F', age: 58 }]}  ← 우리 집에 같이 사는 가족 (부모·형제자매·배우자·자녀)
//    house={{ tier: 4, kind: 'own' }}  ← 우리 집 단계·종류 (villageData.houseOf, 없으면 3단계 부모님 집), 그림 계열은 urban (도시 CityScene · 시골 HomeScene)
//    vehicle="CAR"                     ← 집 앞 탈것 CAR / MOTO / BIKE (villageData.vehicleOf, 없으면 null)
//    industry="SERVICE"                ← 직업 산업 AGRI / INDUSTRY / SERVICE (일터 그림, 없으면 도시·시골로만)
//    jobName="어부"                    ← 직업 이름 (일터 그림을 직업에 맞게: 항구·시장·공사장 …, 모르면 industry)
// 가족: '우리 집' 화면에만 있고, 집 앞을 천천히 왔다 갔다 해요 (조작은 나만). 자녀가 생기면 늘어나요
import { useEffect, useRef, useState } from 'react';
import { COUNTRIES, THEMES, PLACES, MIN_X, MAX_X, EDGE, DOOR_X, GROUND_Y, SPEED, SKY_STARS, HOUSE_KINDS, moodOf, workSceneOf } from './villageData';
import { useTheme } from '../../common/theme';
import Figure, { ParkedRide } from './Figure';
import Pet from './Pet';
import { lookOf, ageGroup, COSTUMES } from './costumeData';
import { familyLook } from './familyLook';
import { ro } from '../play/lifeText';
import './village.css';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const idxOf = (id) => Math.max(0, PLACES.findIndex((p) => p.id === id));

// 교도소·군 부대에서는 입은 코스튬(C21) 대신 수형복·군복으로 덮어씀 (머리 모양은 그대로)
//   수형복: Figure 의 stripe 줄무늬 옷 / 군복: Figure 의 army 얼룩무늬 옷·전투모 + 바지·군화 색
const UNIFORM = {
  prison: { top: { style: 'stripe', color: '#7d8794' }, hat: null, pants: '#6b7380', shoe: '#3a3a3a' },
  barracks: { top: { style: 'army', color: '#5a6b3a' }, hat: { style: 'army', color: '#5a6b3a' }, pants: '#4e5f36', shoe: '#2b2a28' },
  // 12/30 해군 수병복 · 공군 정복
  navy: { top: { style: 'sailor', color: '#f4f4f0' }, hat: { style: 'sailor', color: '#ffffff' }, pants: '#2f3b5c', shoe: '#1e1e24' },
  airbase: { top: { style: 'airforce', color: '#5b7398' }, hat: { style: 'garrison', color: '#3f5272' }, pants: '#3f5272', shoe: '#1e1e24' },
};
// 12/30 일터 근무복: 의사·간호사가 일하러 보건소(큰 병원)에 있을 때 (아파서 간 때는 평소 옷)
const JOB_WEAR = {
  doctor: { top: { style: 'doctor', color: '#f8f8f6' }, hat: null, pants: '#5a6a8a', shoe: '#3a3a3a' },
  nurse: { top: { style: 'nurse', color: '#9ec5f0' }, hat: { style: 'nursecap', color: '#ffffff' }, pants: '#9ec5f0', shoe: '#f4f4f0' },
};
function medWear(jobName) {
  if (!jobName) return null;
  if (/간호/.test(jobName)) return 'nurse';
  return /의사|치과|약사|치료|보건|의료/.test(jobName) ? 'doctor' : null;
}
// parked: 집에 서 있을 때는 탈것에서 내림 (탈것은 집 앞에 세워 둠) / 교도소·군 부대에서는 탈것 없음
// work: 일터 근무복 종류 (JOB_WEAR, 없으면 null) - 제복(교도소·군)이 먼저
function myLook({ gender, age, costume, kind, parked, work }) {
  const look = lookOf({ gender, age, costume });
  const u = UNIFORM[kind] || JOB_WEAR[work];
  if (parked || u) look.ride = null;
  return u ? { ...look, ...u } : look;
}

// ───────── 그림 부품 (SVG 320 × 130, 땅은 y 92 부터) ─────────

// ───────── 하늘 날씨 (행복에 따라) ─────────
//   low: 구름이 몰려오고 비 (CSS v-rain) / mid: 구름 두어 점 / high: 흰 구름 · 해가 더 밝음
//   구름 한 조각 = 픽셀 3줄 (윗줄 · 몸통 · 그림자), [x, y, 크기 배율]
const CLOUD_AT = {
  low: [[14, 10, 1.6], [78, 6, 1.8], [150, 12, 1.7], [222, 5, 1.9], [286, 11, 1.5]],
  mid: [[52, 14, 1], [232, 22, 0.8]],
  high: [[36, 12, 1.1], [130, 6, 0.8], [196, 20, 0.9]],
};
const CLOUD_C = {
  light: { low: ['#a9b1b8', '#8a949c'], mid: ['#fff4ec', '#ffd6c4'], high: ['#ffffff', '#e3eef4'] },
  dark: { low: ['#3a4651', '#2c353e'], mid: ['#2a3462', '#222a52'], high: ['#3a4878', '#2c3866'] },
};
// 픽셀 달 (밤 마을): 지름 12칸 원, cut 이면 오른쪽 위를 깎아 초승달 → [x, y] 칸 목록
function moonCells(cut) {
  const out = [];
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const inMoon = (x - 5.5) ** 2 + (y - 5.5) ** 2 <= 36;
      const inCut = cut && (x - 9.5) ** 2 + (y - 4.5) ** 2 <= 30;
      if (inMoon && !inCut) out.push([x, y]);
    }
  }
  return out;
}
const MOON_FULL = moonCells(false); // 행복이 높을 때: 밝은 보름달
const MOON_THIN = moonCells(true);  // 보통일 때: 초승달 (낮을 때는 먹구름에 가려 안 보임)

function MoodSky({ mood, dark }) {
  const [fill, shade] = CLOUD_C[dark ? 'dark' : 'light'][mood];
  return (
    <svg className="v-clouds" viewBox="0 0 320 130" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" aria-hidden="true">
      {dark && mood !== 'low' && (
        <g transform="translate(244 10)">
          {mood === 'high' && <><circle cx="6" cy="6" r="22" fill="#fff6d8" opacity="0.07" /><circle cx="6" cy="6" r="13" fill="#fff6d8" opacity="0.14" /></>}
          {(mood === 'high' ? MOON_FULL : MOON_THIN).map(([x, y]) => (
            <rect key={x + '-' + y} x={x} y={y} width={1} height={1} fill={mood === 'high' ? '#fff6d8' : '#d9c88f'} />
          ))}
          {mood === 'high' && <><rect x="3" y="4" width="2" height="2" fill="#ecdcae" /><rect x="7" y="7" width="2" height="1" fill="#ecdcae" /></>}
        </g>
      )}
      {CLOUD_AT[mood].map(([x, y, k], i) => {
        const u = (n) => Math.round(n * k); // u: 크기 배율을 곱해 정수 칸으로
        return (
          <g key={i}>
            <rect x={x + u(3)} y={y} width={u(8)} height={u(2)} fill={fill} />
            <rect x={x} y={y + u(2)} width={u(16)} height={u(3)} fill={fill} />
            <rect x={x + u(1)} y={y + u(5)} width={u(14)} height={u(1)} fill={shade} />
          </g>
        );
      })}
    </svg>
  );
}

// ───────── 공원 · 분수 광장 (픽셀, 마을회관을 합침: 아이·어르신이 함께 쉬는 곳) ─────────
//   칸 하나 = 1 (viewBox 단위), 땅 y92 · 진한 테두리 1칸을 둘러서 캐릭터와 같은 픽셀 느낌
//   dark(밤 마을)면 가로등에 불이 켜지고 바닥에 불빛이 번짐
const PX_OUT = { light: '#3d3040', dark: '#0d1114' };

// 테두리 1칸을 두른 사각형 (x, y, 너비, 높이 = 안쪽 크기)
function PxBox({ x, y, w, h, fill, out }) {
  return (
    <>
      <rect x={x - 1} y={y - 1} width={w + 2} height={h + 2} fill={out} />
      <rect x={x} y={y} width={w} height={h} fill={fill} />
    </>
  );
}

// 벤치: 등받이 · 앉는 판 · 다리
function PxBench({ x, c, out }) {
  return (
    <g>
      <rect x={x + 2} y={80} width={2} height={12} fill={out} />
      <rect x={x + 20} y={80} width={2} height={12} fill={out} />
      <PxBox x={x} y={78} w={24} h={2} fill={c.trunk} out={out} />
      <PxBox x={x} y={84} w={24} h={2} fill={c.trunk} out={out} />
    </g>
  );
}

// 둥근 나무: 줄마다 잎 폭 (위에서 아래로)
const PX_TREE = [6, 10, 12, 14, 14, 14, 12, 10, 6];
function PxTree({ x, c, out }) {
  return (
    <g>
      <PxBox x={x - 1} y={76} w={3} h={16} fill={c.trunk} out={out} />
      {PX_TREE.map((w, i) => <rect key={'o' + i} x={x - w / 2 - 1} y={55 + i * 2} width={w + 2} height={4} fill={out} />)}
      {PX_TREE.map((w, i) => <rect key={i} x={x - w / 2} y={56 + i * 2} width={w} height={2} fill={c.leaf} />)}
      <rect x={x - 4} y={58} width={3} height={2} fill="#ffffff" opacity="0.3" />
    </g>
  );
}

// 가로등 (밤에는 불이 켜짐)
function PxLamp({ x, c, out, on }) {
  return (
    <g>
      {on && <path d={`M${x - 2} 62 L${x + 4} 62 L${x + 13} 92 L${x - 11} 92 Z`} fill="#ffe7a8" opacity="0.12" />}
      {on && <ellipse cx={x + 1} cy={94} rx={15} ry={3} fill="#ffe7a8" opacity="0.25" />}
      <rect x={x} y={60} width={2} height={32} fill={out} />
      <PxBox x={x - 2} y={57} w={6} h={2} fill={c.wall} out={out} />
      <rect x={x - 1} y={60} width={4} height={2} fill={on ? '#ffe7a8' : c.wall} />
    </g>
  );
}

// 분수 물줄기: 가운데에서 양옆으로 떨어지는 물방울 자리 [옆으로 거리, 높이]
//   Array.from: 0~8 번째 물방울마다 (옆으로 2칸씩, 아래로 점점 빠르게) 자리를 만듦
const SPRAY = Array.from({ length: 9 }, (_, i) => [3 + i * 3, 59 + Math.round(i * i * 0.3)]);

function PxFountain({ x, c, out, dark }) {
  const drop = dark ? '#8fc3e0' : '#ffffff';
  return (
    <g>
      <PxBox x={x - 32} y={84} w={64} h={8} fill={c.wall} out={out} />
      <rect x={x - 30} y={86} width={60} height={4} fill={c.water} />
      <rect x={x - 30} y={86} width={60} height={1} fill="#ffffff" opacity="0.5" />
      <PxBox x={x - 3} y={68} w={6} h={16} fill={c.wall} out={out} />
      <PxBox x={x - 10} y={65} w={20} h={3} fill={c.wall} out={out} />
      <rect x={x - 9} y={65} width={18} height={1} fill={c.water} />
      {/* 물줄기: 위로 솟는 줄기 + 양옆으로 떨어지는 물방울 (a·b 두 무리가 번갈아 반짝임, CSS v-spray) */}
      <g className="v-spray">
        <rect x={x - 1} y={53} width={2} height={12} fill={drop} opacity="0.9" />
        {SPRAY.map(([dx, y], i) => (
          <g key={i} className={i % 2 ? 'b' : 'a'}>
            <rect x={x - dx - 1} y={y} width={2} height={2} fill={drop} opacity="0.9" />
            <rect x={x + dx - 1} y={y} width={2} height={2} fill={drop} opacity="0.9" />
          </g>
        ))}
      </g>
    </g>
  );
}

function PlazaScene({ c, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      {/* 광장 바닥: 돌 타일 */}
      <rect x={16} y={92} width={288} height={12} fill={c.road} />
      {Array.from({ length: 36 }, (_, i) => <rect key={i} x={16 + i * 8} y={92} width={1} height={12} fill={out} opacity="0.15" />)}
      <rect x={16} y={98} width={288} height={1} fill={out} opacity="0.15" />
      <PxTree x={26} c={c} out={out} />
      <PxTree x={296} c={c} out={out} />
      <PxLamp x={96} c={c} out={out} on={dark} />
      <PxLamp x={222} c={c} out={out} on={dark} />
      <PxBench x={44} c={c} out={out} />
      <PxBench x={252} c={c} out={out} />
      <PxFountain x={160} c={c} out={out} dark={dark} />
    </g>
  );
}

// ───────── 집 대신 보이는 곳 (villageData.houseOf 의 kind) ─────────
//   prison 교도소 (수감 중) / barracks 군 부대 (현역 복무 중)  ※ 도시 집은 CityScene (도시 우리 집 1~5단계)
//   분수 광장과 같은 픽셀 방식: 칸 하나 = 1, 진한 테두리 1칸 (PxBox), dark(밤)면 창문 몇 개에 불이 켜짐

// 쇠창살 창문: 창 + 2칸마다 세로 창살
function PxBarWin({ x, y, w, h, fill, out }) {
  return (
    <g>
      <PxBox x={x} y={y} w={w} h={h} fill={fill} out={out} />
      {Array.from({ length: Math.floor(w / 2) }, (_, i) => <rect key={i} x={x + 1 + i * 2} y={y} width={1} height={h} fill={out} />)}
    </g>
  );
}

// 교도소 (시안 7: 회색 콘크리트 + 줄무늬): 뒤에 화면 끝까지 이어진 담장, 앞에 수감동과 철문
const PRISON_C = {
  light: { wall: '#a9adb2', seam: '#9a9ea4', stripe: '#8a8e96', block: '#cfd2d6', tower: '#9aa0a8', cap: '#8a7e78', glass: '#2c3d47', win: '#3d4a56', lit: '#3d4a56', gate: '#8a8e96', gateTop: '#6a6e76' },
  dark: { wall: '#666b7c', seam: '#5b6171', stripe: '#555b6a', block: '#797e8d', tower: '#6c7180', cap: '#5c5665', glass: '#ffe7a8', win: '#1c2230', lit: '#ffd98a', gate: '#606777', gateTop: '#505664' },
};
const PRISON_ROWS = [36, 48, 60, 72];                                  // 수감동 창문 줄 (위 y)
const PRISON_COLS = Array.from({ length: 10 }, (_, k) => 96 + k * 14); // 수감동 창문 칸 (왼쪽 x)
const WIRE_X = Array.from({ length: 107 }, (_, i) => i * 3);           // 철조망 가시 (3칸마다)

function PrisonScene({ dark }) {
  const p = PRISON_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      {/* 감시탑 (담장 뒤 왼쪽) */}
      <PxBox x={8} y={26} w={14} h={66} fill={p.tower} out={out} />
      <PxBox x={4} y={20} w={22} h={6} fill={p.cap} out={out} />
      <PxBox x={11} y={30} w={8} h={5} fill={p.glass} out={out} />
      {/* 뒤 담장: 화면 끝까지 + 이음매 + 줄무늬 + 철조망 */}
      <PxBox x={0} y={50} w={320} h={42} fill={p.wall} out={out} />
      {Array.from({ length: 16 }, (_, i) => <rect key={'s' + i} x={i * 20} y={52} width={1} height={40} fill={p.seam} />)}
      <rect x={0} y={60} width={320} height={3} fill={p.stripe} />
      <rect x={0} y={49} width={320} height={1} fill={out} />
      {WIRE_X.map((x) => <rect key={'w' + x} x={x} y={46} width={1} height={3} fill={out} />)}
      {/* 수감동 (앞): 철문 둘레 아랫줄 창문은 비움 */}
      <PxBox x={90} y={30} w={150} h={62} fill={p.block} out={out} />
      {PRISON_ROWS.map((wy, r) => PRISON_COLS.map((wx, k) => (
        wy === 72 && wx + 7 > 149 && wx < 181 ? null : (
          <PxBarWin key={r + '-' + k} x={wx} y={wy} w={7} h={5} fill={dark && (r * 3 + k) % 5 === 0 ? p.lit : p.win} out={out} />
        )
      )))}
      {/* 철문 */}
      <PxBox x={153} y={70} w={24} h={22} fill={p.gate} out={out} />
      {Array.from({ length: 6 }, (_, i) => <rect key={'g' + i} x={155 + i * 4} y={70} width={1} height={22} fill={out} />)}
      <PxBox x={150} y={66} w={30} h={4} fill={p.gateTop} out={out} />
    </g>
  );
}

// 도시 집 3단계 아파트 (CityScene tier 3, 시안 6: 나무 · 벤치 쉼터): 아파트 2동 + 둥근 나무 + 작은 벤치
const APT_FLOORS = [26, 36, 46, 56, 66, 76]; // 층마다 창문 줄 (위 y)

function PxApt({ x, c, out, dark }) {
  const glass = dark ? '#2a3858' : '#7fb0d8';
  return (
    <g>
      <PxBox x={x} y={20} w={90} h={72} fill={c.wall} out={out} />
      <PxBox x={x - 2} y={16} w={94} h={4} fill={c.roofC} out={out} />
      {APT_FLOORS.map((fy, f) => [0, 1, 2, 3, 4, 5].map((k) => {
        const wx = x + 6 + k * 14;
        if (fy === 76 && wx + 8 > x + 37 && wx < x + 53) return null; // 1층 현관 자리는 비움
        return <PxBox key={f + '-' + k} x={wx} y={fy} w={8} h={6} fill={dark && (f * 2 + k + x) % 3 === 0 ? '#ffe7a8' : glass} out={out} />;
      }))}
      <PxBox x={x + 38} y={80} w={14} h={12} fill="#a8745a" out={out} />
    </g>
  );
}

function PxSeat({ x, c, out }) {
  return (
    <g>
      <rect x={x + 2} y={88} width={1} height={4} fill={out} />
      <rect x={x + 11} y={88} width={1} height={4} fill={out} />
      <PxBox x={x} y={86} w={14} h={2} fill={c.trunk} out={out} />
    </g>
  );
}

function AptScene({ c, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      <PxApt x={40} c={c} out={out} dark={dark} />
      <PxApt x={190} c={c} out={out} dark={dark} />
      <PxTree x={150} c={c} out={out} />
      <PxTree x={300} c={c} out={out} />
      <PxSeat x={130} c={c} out={out} />
      <PxSeat x={160} c={c} out={out} />
    </g>
  );
}

// 군 부대 (시안 8: 울타리 너머 전차): 전차 → 철조망 울타리 → 별 마크 위병소 · 차단기 · 보초병
const MIL_C = {
  light: { olive: '#5a6a3a', oliveD: '#4a5530', helm: '#4a5a30', fence: '#7a7e86', post: '#d8d2b0', roof: '#6a7a4a', door: '#e8e4cc', glass: '#7fb0d8', star: '#3d4a28', gold: '#f2c230', bar: '#e8584c', skin: '#f2c9a0' },
  dark: { olive: '#5a6d3e', oliveD: '#4e5f36', helm: '#546934', fence: '#6a707d', post: '#8d886a', roof: '#5e7043', door: '#99957e', glass: '#ffe7a8', star: '#465530', gold: '#e0b028', bar: '#a8443c', skin: '#c9a07e' },
};
// 별 마크 칸 [x, y] (12 × 9 판 안)
const STAR = [[5, 0], [5, 1], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [9, 3],
[3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [3, 5], [4, 5], [6, 5], [7, 5], [2, 6], [8, 6]];
const FENCE_X = Array.from({ length: 54 }, (_, i) => i * 6);

// 철모 쓴 보초병 (서 있기만 함)
function PxSoldier({ x, m, out }) {
  return (
    <g>
      <PxBox x={x + 2} y={88} w={2} h={4} fill={m.oliveD} out={out} />
      <PxBox x={x + 6} y={88} w={2} h={4} fill={m.oliveD} out={out} />
      <PxBox x={x + 1} y={82} w={8} h={6} fill={m.olive} out={out} />
      <rect x={x + 1} y={86} width={8} height={1} fill={m.oliveD} />
      <PxBox x={x + 2} y={78} w={6} h={4} fill={m.skin} out={out} />
      <rect x={x + 3} y={80} width={1} height={1} fill={out} />
      <rect x={x + 6} y={80} width={1} height={1} fill={out} />
      <PxBox x={x + 1} y={76} w={8} h={2} fill={m.helm} out={out} />
    </g>
  );
}

function BarracksScene({ dark }) {
  const m = MIL_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      {/* 울타리 너머 전차 */}
      <PxBox x={30} y={78} w={44} h={10} fill={m.olive} out={out} />
      <PxBox x={42} y={70} w={20} h={8} fill={m.olive} out={out} />
      <rect x={62} y={73} width={22} height={2} fill={out} />
      {[0, 1, 2, 3, 4].map((k) => <rect key={'t' + k} x={33 + k * 8} y={88} width={6} height={3} fill={out} />)}
      {/* 철조망 울타리 */}
      {FENCE_X.map((x) => <rect key={'f' + x} x={x} y={64} width={1} height={28} fill={m.fence} />)}
      <rect x={0} y={64} width={320} height={1} fill={out} />
      {WIRE_X.map((x) => <rect key={'w' + x} x={x} y={61} width={1} height={3} fill={out} />)}
      {/* 위병소 + 별 마크 */}
      <PxBox x={130} y={48} w={60} h={44} fill={m.post} out={out} />
      <PxBox x={126} y={44} w={68} h={4} fill={m.roof} out={out} />
      <PxBox x={150} y={60} w={20} h={32} fill={m.door} out={out} />
      <PxBox x={138} y={56} w={10} h={8} fill={m.glass} out={out} />
      <PxBox x={172} y={56} w={10} h={8} fill={m.glass} out={out} />
      <PxBox x={154} y={49} w={12} h={9} fill={m.star} out={out} />
      {STAR.map(([i, j]) => <rect key={'s' + i + '-' + j} x={155 + i} y={50 + j} width={1} height={1} fill={m.gold} />)}
      {/* 차단기 */}
      <PxBox x={193} y={80} w={4} h={12} fill={m.roof} out={out} />
      <PxBox x={196} y={84} w={40} h={3} fill={m.bar} out={out} />
      {[0, 8, 16, 24, 32].map((k) => <rect key={'b' + k} x={196 + k} y={84} width={4} height={3} fill="#ffffff" />)}
      <PxSoldier x={112} m={m} out={out} />
    </g>
  );
}

// ───────── 시골 우리 집 (5단계, villageData.houseOf · 도시는 CityScene) ─────────
// tier 1 흙수저 판잣집 ~ 5 다이아수저 저택, 문은 모두 x 160 (DOOR_X 50%)
// 큰 집(4·5단계)은 높은 지붕(돔·유르트·다락)이 화면 위로 잘려서 평지붕으로 바꿈 (돔은 가운데 작은 돔 장식)
function bigRoof(roof) {
  return roof === 'dome' || roof === 'yurt' || roof === 'stilt' ? 'flat' : roof;
}

// ───── 픽셀 부품 (우리 집): 칸 하나 = 1, 진한 테두리 1칸 ─────
const WOOD = '#a8745a';
const GLASS = { light: '#7fb0d8', dark: '#2a3858', lit: '#ffe7a8' };

// 창문: 밤(dark)이면 lit 일 때 불 켜진 노란 창
function PxWin({ x, y, w, h, out, dark, lit }) {
  return <PxBox x={x} y={y} w={w} h={h} fill={dark ? (lit ? GLASS.lit : GLASS.dark) : GLASS.light} out={out} />;
}

// 나무 문 + 노란 손잡이 (바닥 y 까지)
function PxDoor({ x, y, w = 14, bottom = 92, fill = WOOD, out }) {
  return (
    <g>
      <PxBox x={x} y={y} w={w} h={bottom - y} fill={fill} out={out} />
      <rect x={x + w - 4} y={y + Math.floor((bottom - y) / 2)} width={2} height={2} fill="#f2c230" />
    </g>
  );
}

// 계단 지붕 (박공): 한 줄 올라갈 때마다 양옆이 step 칸씩 좁아짐, y = 처마 높이
function PxGable({ x, y, w, step = 2, fill, out }) {
  const rows = Array.from({ length: Math.floor(w / (2 * step)) }, (_, k) => k); // k: 아래에서 몇 번째 줄
  return (
    <g>
      {rows.map((k) => <rect key={'o' + k} x={x + step * k - 1} y={y - k - 1} width={w - 2 * step * k + 2} height={2} fill={out} />)}
      {rows.map((k) => <rect key={k} x={x + step * k} y={y - k} width={w - 2 * step * k} height={1} fill={fill} />)}
    </g>
  );
}

// 반원 (돔·유르트): 가운데 cx, 바닥 y, 반지름 rx(가로) · ry(세로)
function PxArc({ cx, y, rx, ry, fill, out }) {
  const rows = Array.from({ length: ry }, (_, k) => [k, Math.round(rx * Math.sqrt(1 - (k / ry) ** 2))]); // [줄, 반폭]
  return (
    <g>
      {rows.map(([k, h]) => <rect key={'o' + k} x={cx - h - 1} y={y - k - 2} width={h * 2 + 2} height={3} fill={out} />)}
      {rows.map(([k, h]) => <rect key={k} x={cx - h} y={y - k - 1} width={h * 2} height={1} fill={fill} />)}
    </g>
  );
}

// 권역 지붕 (x, 벽 위 y, 벽 너비 w): tile 박공 / stilt 가파른 박공 / flat 평지붕 / yurt 둥근 천막 / dome 평지붕 + 작은 돔
function PxRoof({ kind, x, y, w, fill, out }) {
  if (kind === 'flat' || kind === 'dome') {
    return (
      <g>
        <PxBox x={x - 3} y={y - 5} w={w + 6} h={5} fill={fill} out={out} />
        {kind === 'dome' && <PxArc cx={x + w / 2} y={y - 6} rx={Math.min(12, Math.floor(w / 5))} ry={Math.min(9, Math.floor(w / 7))} fill={fill} out={out} />}
      </g>
    );
  }
  if (kind === 'yurt') return <PxArc cx={x + w / 2} y={y} rx={Math.floor(w / 2) + 4} ry={Math.floor(w / 4)} fill={fill} out={out} />;
  return <PxGable x={x - 4} y={y - 1} w={w + 8} step={kind === 'stilt' && w < 60 ? 1 : 2} fill={fill} out={out} />; // 다락집은 작은 집만 가파르게 (큰 집은 화면 위로 잘림)
}

// 낮은 나무 울타리 (6칸마다 기둥)
function PxFence({ x, w, fill, out }) {
  const posts = Array.from({ length: Math.floor(w / 6) + 1 }, (_, i) => x + i * 6);
  return (
    <g>
      <rect x={x - 1} y={85} width={w + 2} height={3} fill={out} />
      <rect x={x} y={86} width={w} height={1} fill={fill} />
      {posts.map((px) => <PxBox key={px} x={px} y={83} w={2} h={9} fill={fill} out={out} />)}
    </g>
  );
}

// 빨랫줄: 두 기둥 사이로 줄이 살짝 처지고 빨래 두 장
const SAG = Array.from({ length: 52 }, (_, i) => Math.round(3 * Math.sin((Math.PI * i) / 52))); // 줄이 처지는 깊이
function PxLaundry({ x, c, out }) {
  return (
    <g>
      <rect x={x} y={70} width={1} height={22} fill={out} />
      <rect x={x + 52} y={70} width={1} height={22} fill={out} />
      {SAG.map((d, i) => <rect key={i} x={x + i} y={72 + d} width={1} height={1} fill={out} />)}
      <PxBox x={x + 12} y={75} w={7} h={9} fill="#ffffff" out={out} />
      <PxBox x={x + 27} y={76} w={9} h={7} fill={c.leaf} out={out} />
    </g>
  );
}

// 권역 나무 (픽셀): blossom·tree 둥근 나무 / palm 야자수 / grass 풀
const PALM_LEAF = [[-16, -2, 6], [-12, -4, 7], [-6, -5, 6], [-2, -6, 5], [3, -5, 6], [8, -4, 7], [12, -2, 6], [-18, 0, 3], [17, 0, 3]];
const GRASS = [[-7, -6, 1, 6], [-8, -10, 1, 4], [-9, -12, 1, 2], [0, -9, 1, 9], [1, -13, 1, 4], [2, -15, 1, 2], [6, -6, 1, 6], [7, -9, 1, 3], [8, -11, 1, 2]];
function PxDeco({ kind, x, c, out }) {
  if (kind === 'palm') {
    const top = 60;
    return (
      <g>
        {Array.from({ length: 32 }, (_, k) => <rect key={k} x={x - 1 + (k > 20 ? 1 : 0)} y={91 - k} width={3} height={1} fill={c.trunk} />)}
        {PALM_LEAF.map(([dx, dy, w], i) => <rect key={'o' + i} x={x + dx - 1} y={top + dy - 1} width={w + 2} height={4} fill={out} />)}
        {PALM_LEAF.map(([dx, dy, w], i) => <rect key={'l' + i} x={x + dx} y={top + dy} width={w} height={2} fill={c.leaf} />)}
      </g>
    );
  }
  if (kind === 'grass') return <g>{GRASS.map(([dx, dy, w, h], i) => <rect key={i} x={x + dx} y={92 + dy} width={w} height={h} fill={c.leaf} />)}</g>;
  return (
    <g>
      <PxTree x={x} c={c} out={out} />
      {kind === 'blossom' && <><rect x={x + 2} y={62} width={2} height={2} fill="#ffffff" opacity="0.8" /><rect x={x - 3} y={68} width={2} height={2} fill="#ffffff" opacity="0.8" /></>}
    </g>
  );
}

// 1단계 판잣집 색 (양철 지붕 · 덧댄 판자)
const SHACK_C = {
  light: { wall: '#c9b08a', plank: '#a88e6a', patchA: '#b89a72', patchB: '#d8c098', tin: '#9aa0a8', ridge: '#7a8088', door: '#7a5a44', soil: '#7a5a44', sprout: '#5a8a4a' },
  dark: { wall: '#7c6b63', plank: '#6c5e55', patchA: '#74635b', patchB: '#88786b', tin: '#6a6f7f', ridge: '#595f6e', door: '#5e4741', soil: '#5e4741', sprout: '#509250' },
};
const TIN = Array.from({ length: 56 }, (_, i) => [132 + i, 72 - Math.floor((i * 8) / 56)]); // 기운 양철 지붕 [x, 아래 y]

// 시골 우리 집 (5단계, 픽셀): 1 판잣집 + 텃밭 / 2 작은 단층집 / 3 보통 주택 + 우체통·화분 / 4 2층 양옥 + 차고 / 5 양 날개 저택
//   문은 모두 가운데(x 160 근처, DOOR_X 50%), roof 는 권역 지붕, dark(밤)면 창문 몇 개에 불이 켜짐
function HomeScene({ tier, c, roof, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const lift = roof === 'stilt' ? 6 : 0; // 동남아 고상 가옥: 집을 6칸 띄우고 기둥

  if (tier <= 1) {
    const s = SHACK_C[dark ? 'dark' : 'light'];
    return (
      <g shapeRendering="crispEdges">
        <PxDeco kind={deco} x={52} c={c} out={out} />
        <PxBox x={136} y={70} w={48} h={22} fill={s.wall} out={out} />
        {[142, 148, 154, 160, 166, 172, 178].map((px) => <rect key={px} x={px} y={70} width={1} height={22} fill={s.plank} />)}
        <PxBox x={140} y={74} w={8} h={6} fill={s.patchA} out={out} />
        <PxBox x={172} y={78} w={8} h={7} fill={s.patchB} out={out} />
        {TIN.map(([x, y], i) => (
          <g key={x}>
            <rect x={x} y={y - 4} width={1} height={1} fill={out} />
            <rect x={x} y={y - 3} width={1} height={3} fill={i % 4 ? s.tin : s.ridge} />
            <rect x={x} y={y} width={1} height={1} fill={out} />
          </g>
        ))}
        <PxBox x={154} y={78} w={12} h={14} fill={s.door} out={out} />
        {/* 작은 텃밭 */}
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={'g' + k}>
            <rect x={200 + k * 10} y={90} width={8} height={2} fill={s.soil} />
            <rect x={202 + k * 10} y={86} width={1} height={4} fill={s.sprout} />
            <rect x={205 + k * 10} y={85} width={1} height={5} fill={s.sprout} />
          </g>
        ))}
      </g>
    );
  }

  if (tier === 2) {
    const y = 64 - lift;
    return (
      <g shapeRendering="crispEdges">
        <PxDeco kind={deco} x={50} c={c} out={out} />
        <PxDeco kind={deco} x={292} c={c} out={out} />
        {lift > 0 && [138, 180].map((px) => <rect key={px} x={px} y={86} width={2} height={6} fill={out} />)}
        <PxBox x={134} y={y} w={52} h={28} fill={c.wall} out={out} />
        <PxRoof kind={roof} x={134} y={y} w={52} fill={c.roofC} out={out} />
        <PxWin x={139} y={y + 6} w={10} h={7} out={out} dark={dark} lit />
        <PxWin x={171} y={y + 6} w={10} h={7} out={out} dark={dark} />
        <PxDoor x={153} y={y + 12} bottom={92 - lift} out={out} />
        <PxFence x={96} w={24} fill={c.trunk} out={out} />
        <PxLaundry x={210} c={c} out={out} />
      </g>
    );
  }

  if (tier === 3) {
    const y = 58 - lift;
    return (
      <g shapeRendering="crispEdges">
        <PxDeco kind={deco} x={46} c={c} out={out} />
        <PxDeco kind={deco} x={290} c={c} out={out} />
        {lift > 0 && [124, 194].map((px) => <rect key={px} x={px} y={86} width={2} height={6} fill={out} />)}
        <PxBox x={120} y={y} w={80} h={34} fill={c.wall} out={out} />
        <PxRoof kind={roof} x={120} y={y} w={80} fill={c.roofC} out={out} />
        {[127, 141, 169, 183].map((wx, i) => <PxWin key={wx} x={wx} y={y + 8} w={10} h={9} out={out} dark={dark} lit={i % 2 === 0} />)}
        <PxDoor x={153} y={y + 12} bottom={92 - lift} out={out} />
        {lift === 0 && <PxBox x={148} y={90} w={24} h={2} fill="#b8aca4" out={out} />}
        <PxFence x={82} w={32} fill={c.trunk} out={out} />
        {/* 우체통 · 화분 */}
        <rect x={214} y={74} width={2} height={18} fill={out} />
        <PxBox x={210} y={68} w={10} h={6} fill="#e8584c" out={out} />
        {[0, 1, 2, 3].map((k) => (
          <g key={'p' + k}>
            <PxBox x={226 + k * 7} y={87} w={5} h={5} fill="#c97a5a" out={out} />
            <rect x={227 + k * 7} y={84} width={3} height={3} fill="#5a8a4a" />
          </g>
        ))}
      </g>
    );
  }

  const r = bigRoof(roof); // 큰 집은 높은 지붕이 화면 위로 잘려서 평지붕 (돔은 작은 돔 장식)

  if (tier === 4) {
    return (
      <g shapeRendering="crispEdges">
        <PxDeco kind={deco} x={58} c={c} out={out} />
        <PxDeco kind={deco} x={290} c={c} out={out} />
        <PxBox x={112} y={38} w={96} h={54} fill={c.wall} out={out} />
        {r === 'flat' ? <PxRoof kind={roof === 'dome' ? 'dome' : 'flat'} x={112} y={38} w={96} fill={c.roofC} out={out} />
          : <PxGable x={106} y={37} w={108} step={3} fill={c.roofC} out={out} />}
        <rect x={112} y={63} width={96} height={1} fill={out} />
        {[120, 142, 168, 190].map((wx, i) => <PxWin key={wx} x={wx} y={44} w={10} h={10} out={out} dark={dark} lit={i === 1 || i === 3} />)}
        <PxWin x={120} y={70} w={10} h={10} out={out} dark={dark} lit />
        <PxWin x={190} y={70} w={10} h={10} out={out} dark={dark} />
        <PxDoor x={152} y={72} w={16} out={out} />
        {/* 차고 */}
        <PxBox x={214} y={66} w={40} h={26} fill={c.wall} out={out} />
        <PxBox x={218} y={72} w={32} h={20} fill={dark ? '#6a6f7f' : '#9aa0a8'} out={out} />
        {[0, 1, 2, 3].map((k) => <rect key={'gl' + k} x={218} y={75 + k * 4} width={32} height={1} fill={dark ? '#595f6e' : '#7a8088'} />)}
        <PxBox x={212} y={62} w={44} h={4} fill={c.roofC} out={out} />
        <PxBox x={90} y={82} w={18} h={10} fill={c.leaf} out={out} />
      </g>
    );
  }

  // 5 다이아수저: 양 날개 저택 + 기둥 현관 + 담장 · 대문
  const stone = dark ? '#6a6489' : '#e8e0d8';
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={26} c={c} out={out} />
      <PxDeco kind={deco} x={296} c={c} out={out} />
      {/* 양 날개 */}
      {[60, 220].map((wx) => (
        <g key={wx}>
          <PxBox x={wx} y={52} w={40} h={40} fill={c.wall} out={out} />
          {r === 'flat' ? <PxRoof kind="flat" x={wx} y={52} w={40} fill={c.roofC} out={out} />
            : <PxGable x={wx - 4} y={51} w={48} fill={c.roofC} out={out} />}
        </g>
      ))}
      {[[70, 60], [84, 60], [228, 60], [242, 60], [70, 76], [242, 76]].map(([wx, wy], i) => (
        <PxWin key={wx + '-' + wy} x={wx} y={wy} w={8} h={10} out={out} dark={dark} lit={i % 3 === 0} />
      ))}
      {/* 본채 2층 */}
      <PxBox x={94} y={34} w={132} h={58} fill={c.wall} out={out} />
      <PxBox x={90} y={29} w={140} h={5} fill={c.roofC} out={out} />
      {roof === 'dome' && <PxArc cx={160} y={28} rx={12} ry={9} fill={c.roofC} out={out} />}
      {[102, 118, 134, 176, 192, 208].map((wx, i) => <PxWin key={'u' + wx} x={wx} y={40} w={10} h={10} out={out} dark={dark} lit={i % 2 === 1} />)}
      <rect x={94} y={62} width={132} height={1} fill={out} />
      {[104, 120, 190, 206].map((wx, i) => <PxWin key={'d' + wx} x={wx} y={68} w={10} h={12} out={out} dark={dark} lit={i % 2 === 0} />)}
      {/* 기둥 현관 */}
      <PxGable x={142} y={56} w={36} fill={c.roofC} out={out} />
      <PxBox x={142} y={56} w={36} h={3} fill={c.wall} out={out} />
      {[146, 158, 171].map((px) => <PxBox key={px} x={px} y={59} w={3} h={33} fill={c.wall} out={out} />)}
      <PxDoor x={154} y={74} w={12} fill="#7a4a3a" out={out} />
      {/* 담장 · 대문 기둥 · 문등 */}
      <PxBox x={20} y={85} w={118} h={7} fill={stone} out={out} />
      <PxBox x={182} y={85} w={118} h={7} fill={stone} out={out} />
      <PxBox x={136} y={76} w={6} h={16} fill={c.roofC} out={out} />
      <PxBox x={178} y={76} w={6} h={16} fill={c.roofC} out={out} />
      <PxBox x={137} y={72} w={4} h={3} fill="#ffe7a8" out={out} />
      <PxBox x={179} y={72} w={4} h={3} fill="#ffe7a8" out={out} />
    </g>
  );
}

// ───────── 도시 우리 집 1~5단계 (도시면 부모님 집·셋집·내 집 모두 이 그림, 종류는 이름표로 구분) ─────────
//   1 옥탑방 · 2 빌라 · 3 아파트(AptScene) · 4 신축 단지 · 5 고층 타워
//   밤(dark)이면 창문 1/3 정도만 불이 켜짐 (PxGrid), 문은 가운데 x 153~167 (DOOR_X 50%)
const CITY_C = {
  light: { old: '#d9cbbd', tin: '#7f8fa6', tank: '#6fae8a', pole: '#7a6a62', wire: '#5a4a4a', brick: '#d98a6a', glass: '#a9cfe6', glass2: '#8fbde0', line: '#6a9cc8', band: '#d6ecf8', lobby: '#f2c230', swing: '#8a5a4a' },
  dark: { old: '#5f5a7c', tin: '#4a5878', tank: '#3f6a5a', pole: '#3a3450', wire: '#8a86a8', brick: '#7a4c58', glass: '#3a5584', glass2: '#2f4470', line: '#24365c', band: '#ffe7a8', lobby: '#ffe7a8', swing: '#614e68' },
};

// 창문 격자: 밤에는 (칸 번호로 정한) 1/3 정도만 불 켜짐 → 매번 같은 창이 켜짐
function PxGrid({ x, y, cols, rows, dx, dy, w, h, out, dark }) {
  return (
    <g>
      {Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => (
        <PxWin key={j + '-' + i} x={x + i * dx} y={y + j * dy} w={w} h={h} out={out} dark={dark} lit={(i * 7 + j * 5 + x) % 3 === 0} />
      )))}
    </g>
  );
}

function CityScene({ tier, c, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = dark ? CITY_C.dark : CITY_C.light;

  if (tier <= 1) {
    // 옥탑방: 낡은 2층 다세대 + 옥상 위 작은 방 · 물탱크, 전봇대 · 전깃줄, 반지하 창
    return (
      <g shapeRendering="crispEdges">
        <rect x={86} y={40} width={2} height={52} fill={k.pole} />
        <rect x={80} y={44} width={14} height={2} fill={k.pole} />
        <path d="M0 50 Q44 60 87 45 Q200 62 320 48" fill="none" stroke={k.wire} strokeWidth="0.6" />
        <path d="M0 56 Q44 66 87 49 Q200 68 320 54" fill="none" stroke={k.wire} strokeWidth="0.6" />
        <PxBox x={104} y={62} w={112} h={30} fill={k.old} out={out} />
        <PxBox x={102} y={59} w={116} h={3} fill={k.tin} out={out} />
        <PxGrid x={110} y={66} cols={7} rows={1} dx={15} dy={0} w={8} h={6} out={out} dark={dark} />
        <PxGrid x={110} y={77} cols={3} rows={1} dx={15} dy={0} w={8} h={6} out={out} dark={dark} />
        <PxGrid x={172} y={77} cols={3} rows={1} dx={15} dy={0} w={8} h={6} out={out} dark={dark} />
        <PxGrid x={112} y={88} cols={2} rows={1} dx={16} dy={0} w={8} h={2} out={out} dark={dark} />
        <PxGrid x={180} y={88} cols={2} rows={1} dx={16} dy={0} w={8} h={2} out={out} dark={dark} />
        <PxDoor x={153} y={78} out={out} />
        <PxBox x={128} y={46} w={36} h={13} fill={k.old} out={out} />
        <PxBox x={126} y={43} w={40} h={3} fill={k.tin} out={out} />
        <PxWin x={134} y={49} w={8} h={6} out={out} dark={dark} lit />
        <PxBox x={150} y={49} w={8} h={10} fill={WOOD} out={out} />
        <PxBox x={180} y={50} w={12} h={9} fill={k.tank} out={out} />
      </g>
    );
  }

  if (tier === 2) {
    // 빌라: 4층 벽돌 건물 + 양옆 나무
    return (
      <g shapeRendering="crispEdges">
        <PxTree x={84} c={c} out={out} />
        <PxTree x={300} c={c} out={out} />
        <PxBox x={112} y={40} w={96} h={52} fill={k.brick} out={out} />
        <PxBox x={108} y={36} w={104} h={4} fill={c.roofC} out={out} />
        <PxGrid x={118} y={45} cols={6} rows={3} dx={15} dy={11} w={9} h={7} out={out} dark={dark} />
        <PxGrid x={118} y={78} cols={2} rows={1} dx={15} dy={0} w={9} h={7} out={out} dark={dark} />
        <PxGrid x={178} y={78} cols={2} rows={1} dx={15} dy={0} w={9} h={7} out={out} dark={dark} />
        <PxDoor x={153} y={78} out={out} />
      </g>
    );
  }

  if (tier === 3) return <AptScene c={c} dark={dark} />; // 아파트 2동 (예전 도시 셋집 그림 그대로)

  if (tier === 4) {
    // 신축 단지: 높은 아파트 2동 + 가운데 그네 놀이터 + 바깥 나무
    return (
      <g shapeRendering="crispEdges">
        <PxTree x={26} c={c} out={out} />
        <PxTree x={296} c={c} out={out} />
        <PxBox x={56} y={14} w={72} h={78} fill={c.wall} out={out} />
        <PxBox x={54} y={10} w={76} h={4} fill={c.roofC} out={out} />
        <PxGrid x={62} y={18} cols={5} rows={8} dx={13} dy={8} w={8} h={6} out={out} dark={dark} />
        <PxDoor x={85} y={80} out={out} />
        <PxBox x={192} y={20} w={72} h={72} fill={c.wall} out={out} />
        <PxBox x={190} y={16} w={76} h={4} fill={c.roofC} out={out} />
        <PxGrid x={198} y={24} cols={5} rows={7} dx={13} dy={8} w={8} h={6} out={out} dark={dark} />
        <PxDoor x={221} y={80} out={out} />
        <rect x={144} y={74} width={2} height={18} fill={k.swing} />
        <rect x={174} y={74} width={2} height={18} fill={k.swing} />
        <rect x={144} y={74} width={32} height={2} fill={k.swing} />
        <rect x={154} y={76} width={1} height={10} fill={out} />
        <rect x={165} y={76} width={1} height={10} fill={out} />
        <PxBox x={152} y={86} w={5} h={2} fill="#e8584c" out={out} />
        <PxBox x={163} y={86} w={5} h={2} fill="#f2c230" out={out} />
      </g>
    );
  }

  // 5 고층 타워: 가운데 유리 타워(층 띠 · 밤엔 밝은 띠 3줄, 꼭대기 항공등, 로비 조명) + 양옆 유리 빌딩
  return (
    <g shapeRendering="crispEdges">
      <PxTree x={30} c={c} out={out} />
      <PxTree x={290} c={c} out={out} />
      <PxBox x={64} y={22} w={44} h={70} fill={k.glass} out={out} />
      <PxGrid x={70} y={28} cols={3} rows={8} dx={13} dy={8} w={7} h={5} out={out} dark={dark} />
      <PxBox x={212} y={14} w={44} h={78} fill={k.glass} out={out} />
      <PxGrid x={218} y={20} cols={3} rows={9} dx={13} dy={8} w={7} h={5} out={out} dark={dark} />
      <PxBox x={132} y={4} w={56} h={88} fill={k.glass2} out={out} />
      {Array.from({ length: 13 }, (_, i) => <rect key={'ln' + i} x={132} y={8 + i * 6} width={56} height={1} fill={k.line} />)}
      {[20, 38, 56].map((by) => <rect key={'bd' + by} x={136} y={by} width={48} height={2} fill={k.band} />)}
      <rect x={158} y={1} width={4} height={2} fill="#e8584c" />
      <PxBox x={148} y={80} w={24} h={12} fill={k.lobby} out={out} />
      <rect x={160} y={80} width={1} height={12} fill={out} />
    </g>
  );
}

// ───────── 학교 · 대학교 · 보건소 (픽셀, 우리 집 부품 PxWin · PxDoor · PxRoof · PxArc · PxDeco 를 같이 씀) ─────────
//   문은 모두 가운데 (x 160 근처, DOOR_X 50%), dark(밤)면 창문 몇 개에 불이 켜짐

// 하얀 시계 (가운데 x, y, 반지름 r)
function PxClock({ x, y, r = 5, out }) {
  return (
    <g>
      <PxBox x={x - r} y={y - r} w={r * 2} h={r * 2} fill="#ffffff" out={out} />
      <rect x={x} y={y - r + 1} width={1} height={r - 1} fill={out} />
      <rect x={x} y={y} width={r - 2} height={1} fill={out} />
    </g>
  );
}

// 깃대 + 깃발
function PxFlag({ x, fill, out }) {
  return (
    <g>
      <rect x={x} y={44} width={2} height={48} fill={out} />
      <PxBox x={x + 2} y={45} w={16} h={9} fill={fill} out={out} />
    </g>
  );
}

// 십자 간판 (가운데 x, y, 크기 n)
function PxCross({ x, y, n = 9, fill = '#e8584c', bg = '#ffffff', out }) {
  const h = Math.floor(n / 2);
  return (
    <g>
      <PxBox x={x - h} y={y - h} w={n} h={n} fill={bg} out={out} />
      <rect x={x - 1} y={y - h} width={3} height={n} fill={fill} />
      <rect x={x - h} y={y - 1} width={n} height={3} fill={fill} />
    </g>
  );
}

// 학교 (시안 5: 가운데 시계탑): 2층 교사 + 시계탑(권역 지붕) + 그네 + 국기 게양대
function SchoolScene({ c, roof, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      {/* 그네 */}
      <rect x={30} y={64} width={2} height={28} fill={c.trunk} />
      <rect x={60} y={64} width={2} height={28} fill={c.trunk} />
      <rect x={30} y={64} width={32} height={2} fill={out} />
      <rect x={42} y={64} width={1} height={16} fill={out} />
      <rect x={52} y={64} width={1} height={14} fill={out} />
      <PxBox x={40} y={80} w={6} h={2} fill={c.roofC} out={out} />
      <PxBox x={50} y={78} w={6} h={2} fill={c.roofC} out={out} />
      {/* 시계탑 (교사 뒤) */}
      <PxBox x={150} y={24} w={20} h={16} fill={c.wall} out={out} />
      <PxRoof kind={roof === 'stilt' ? 'tile' : roof} x={150} y={24} w={20} fill={c.roofC} out={out} />
      <PxClock x={160} y={32} out={out} />
      {/* 2층 교사 */}
      <PxBox x={96} y={44} w={136} h={48} fill={c.wall} out={out} />
      <PxBox x={92} y={39} w={144} h={5} fill={c.roofC} out={out} />
      {[0, 1, 2, 3, 4, 5].map((i) => <PxWin key={'u' + i} x={104 + i * 21} y={52} w={11} h={9} out={out} dark={dark} lit={i % 3 === 1} />)}
      {[0, 1, 4, 5].map((i) => <PxWin key={'d' + i} x={104 + i * 21} y={68} w={11} h={9} out={out} dark={dark} lit={i === 4} />)}
      <PxDoor x={153} y={74} out={out} />
      <PxFlag x={256} fill="#f26b38" out={out} />
      <PxDeco kind={deco} x={292} c={c} out={out} />
    </g>
  );
}

// 대학교 (시안 6: 도서관 돔): 기둥 본관 + 돔 + 양 날개(권역 지붕) + 깃발
function UnivScene({ c, roof, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const r = bigRoof(roof);
  const pillar = dark ? '#8a8aa8' : '#ffffff';
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={36} c={c} out={out} />
      {/* 양 날개 */}
      {[78, 196].map((wx) => (
        <g key={wx}>
          <PxBox x={wx} y={56} w={46} h={36} fill={c.wall} out={out} />
          <PxRoof kind={r === 'flat' ? 'flat' : r} x={wx} y={56} w={46} fill={c.roofC} out={out} />
          {[[8, 62], [28, 62], [8, 76], [28, 76]].map(([dx, dy], i) => (
            <PxWin key={dx + '-' + dy} x={wx + dx} y={dy} w={10} h={9} out={out} dark={dark} lit={(i + wx) % 3 === 0} />
          ))}
        </g>
      ))}
      {/* 본관 + 도서관 돔 */}
      <PxArc cx={160} y={40} rx={18} ry={10} fill={c.roofC} out={out} />
      <PxBox x={158} y={26} w={4} h={4} fill="#f2c230" out={out} />
      <PxBox x={122} y={40} w={76} h={52} fill={c.wall} out={out} />
      {[128, 140, 176, 188].map((px) => <PxBox key={px} x={px} y={46} w={4} h={46} fill={pillar} out={out} />)}
      <PxBox x={116} y={40} w={88} h={4} fill={c.roofC} out={out} />
      <PxDoor x={152} y={70} w={16} fill="#7a4a3a" out={out} />
      <PxFlag x={256} fill="#4a7bd0" out={out} />
      <PxDeco kind={deco} x={304} c={c} out={out} />
    </g>
  );
}

// 보건소 (시안 10: 2층 · 응급실 차양 · 구급차 · 화단)
const CLINIC_C = { light: { wall: '#ffffff', amb: '#ffffff' }, dark: { wall: '#848897', amb: '#c8ccd8' } };
const FLOWERS = ['#e8584c', '#f2c230', '#ffffff', '#e8584c'];

function ClinicScene({ c, roof, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = CLINIC_C[dark ? 'dark' : 'light'];
  const r = bigRoof(roof);
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={60} c={c} out={out} />
      {/* 화단 */}
      {FLOWERS.map((f, i) => (
        <g key={'f' + i}>
          <rect x={94 + i * 4} y={88} width={1} height={4} fill="#5a8a4a" />
          <rect x={93 + i * 4} y={86} width={3} height={2} fill={f} />
        </g>
      ))}
      {/* 2층 건물 */}
      <PxBox x={116} y={34} w={88} h={58} fill={k.wall} out={out} />
      <PxRoof kind={r === 'flat' && roof === 'dome' ? 'dome' : r} x={116} y={34} w={88} fill={c.roofC} out={out} />
      <PxWin x={124} y={42} w={12} h={9} out={out} dark={dark} lit />
      <PxWin x={184} y={42} w={12} h={9} out={out} dark={dark} />
      <PxCross x={160} y={48} out={out} />
      <rect x={116} y={62} width={88} height={1} fill={out} />
      <PxWin x={124} y={72} w={12} h={9} out={out} dark={dark} />
      <PxWin x={184} y={72} w={12} h={9} out={out} dark={dark} lit />
      {/* 유리문 + 응급실 차양 */}
      <PxBox x={153} y={72} w={14} h={20} fill={dark ? GLASS.lit : GLASS.light} out={out} />
      <rect x={160} y={72} width={1} height={20} fill={out} />
      <PxBox x={144} y={66} w={32} h={4} fill="#e8584c" out={out} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={'a' + i} x={146 + i * 6} y={66} width={3} height={4} fill="#ffffff" />)}
      {/* 구급차 */}
      <PxBox x={226} y={78} w={40} h={13} fill={k.amb} out={out} />
      <PxBox x={230} y={73} w={20} h={6} fill={k.amb} out={out} />
      <rect x={256} y={82} width={8} height={1} fill="#e8584c" />
      <PxCross x={242} y={84} n={7} bg={k.amb} out={out} />
      <PxWin x={256} y={74} w={6} h={4} out={out} dark={dark} lit />
      <PxBox x={230} y={90} w={6} h={3} fill={out} out={out} />
      <PxBox x={256} y={90} w={6} h={3} fill={out} out={out} />
    </g>
  );
}

// 집 앞 탈것 (C06-3 가진 물건 owns: CAR 자동차 / MOTO 오토바이 / BIKE 자전거, villageData.vehicleOf)
// x = 왼쪽 끝, 바퀴 아래가 땅과 길 사이 (y 103) / 바퀴는 밤에도 보이게 회색
function Vehicle({ kind, x }) {
  if (kind === 'CAR') {
    return (
      <g>
        <path d={`M${x + 7} 94 L${x + 11} 88 H${x + 22} L${x + 27} 94 Z`} fill="#5b86c9" />
        <path d={`M${x + 12.5} 89.5 H${x + 17} V93.5 H${x + 10} Z M${x + 18.5} 89.5 H${x + 21.5} L${x + 24.5} 93.5 H${x + 18.5} Z`} fill="#ffffff" opacity="0.75" />
        <rect x={x} y="93.5" width="34" height="7" rx="2.5" fill="#5b86c9" />
        <rect x={x + 30} y="95" width="3" height="2" rx="0.6" fill="#ffe7a8" />
        <circle cx={x + 8} cy="100.5" r="3" fill="#2f2f38" /><circle cx={x + 8} cy="100.5" r="1.2" fill="#cfd3da" />
        <circle cx={x + 26} cy="100.5" r="3" fill="#2f2f38" /><circle cx={x + 26} cy="100.5" r="1.2" fill="#cfd3da" />
      </g>
    );
  }
  if (kind === 'MOTO') {
    return (
      <g>
        <circle cx={x + 3.5} cy="100" r="3.2" fill="none" stroke="#7a7f8c" strokeWidth="1.6" />
        <circle cx={x + 19.5} cy="100" r="3.2" fill="none" stroke="#7a7f8c" strokeWidth="1.6" />
        <path d={`M${x + 3.5} 100 L${x + 8} 95 H${x + 15} L${x + 19.5} 100`} stroke="#d0563b" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
        <rect x={x + 6} y="92.6" width="7" height="2.4" rx="1.2" fill="#7a7f8c" />
        <path d={`M${x + 16} 95 L${x + 17.5} 90.5 H${x + 20}`} stroke="#7a7f8c" strokeWidth="1.2" fill="none" />
      </g>
    );
  }
  // BIKE
  return (
    <g>
      <circle cx={x + 3.5} cy="100" r="3.4" fill="none" stroke="#7a7f8c" strokeWidth="1" />
      <circle cx={x + 17.5} cy="100" r="3.4" fill="none" stroke="#7a7f8c" strokeWidth="1" />
      <path d={`M${x + 3.5} 100 L${x + 8} 94.5 H${x + 14.5} L${x + 17.5} 100 M${x + 8} 94.5 L${x + 10.5} 100 L${x + 14.5} 94.5 M${x + 7} 93 H${x + 9.5} M${x + 14.5} 94.5 L${x + 15.5} 91.5 H${x + 17.5}`}
        stroke="#3f8f6a" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </g>
  );
}

// ───────── 일터 (직업 산업별, 픽셀) ─────────
// industry: AGRI 농업 → 농장 / INDUSTRY 공업 → 공장 / SERVICE 서비스 → 도시는 사무실, 시골은 가게
// industry 가 없으면 (일하지 않을 때) 도시는 사무 빌딩 + 공장, 시골은 농장
const WORK_C = {
  light: { barn: '#c9544a', barnD: '#8a3a32', crop: '#7bb35a', cow: '#ffffff', smoke: '#e8e0dc', steel: '#9aa0a8', steelD: '#7a8088', red: '#c9544a', blue: '#4a7bd0', orange: '#f2a23a', basket: '#c99a6a', stop: '#4a9a7a' },
  dark: { barn: '#925055', barnD: '#714046', crop: '#509250', cow: '#c8ccd8', smoke: '#767b8f', steel: '#6a6f7f', steelD: '#595f6e', red: '#a44e49', blue: '#3f65a6', orange: '#b78040', basket: '#906d57', stop: '#43836b' },
};

// 논밭 줄: 5줄, 4칸마다 싹 하나 (가운데 헛간 자리 120~200 은 비움) → [x, y]
const CROPS = Array.from({ length: 5 }, (_, r) => Array.from({ length: 75 }, (_, i) => [10 + i * 4, 82 + r * 2]))
  .flat().filter(([x]) => x <= 120 || x >= 200);

// 굴뚝 연기 두 덩이 (x, 굴뚝 위 y)
function PxSmoke({ x, y, fill, out }) {
  return (
    <g>
      <PxBox x={x} y={y} w={5} h={3} fill={fill} out={out} />
      <PxBox x={x + 3} y={y - 6} w={6} h={3} fill={fill} out={out} />
    </g>
  );
}

// 톱니 지붕: 왼쪽 x 부터 n 칸, 한 칸 너비 w (경사 w-1 칸 + 세로 벽)
function PxSaw({ x, n, w, fill, out }) {
  const teeth = Array.from({ length: n }, (_, k) => x + k * w);   // 톱니 시작 x
  const steps = Array.from({ length: w - 1 }, (_, i) => i);       // 경사 한 칸씩
  return (
    <g>
      {teeth.map((tx) => (
        <g key={tx}>
          {steps.map((i) => <rect key={'o' + i} x={tx + i} y={59 - i} width={1} height={1} fill={out} />)}
          {steps.map((i) => <rect key={i} x={tx + i} y={60 - i} width={1} height={i + 1} fill={fill} />)}
          <rect x={tx + w - 1} y={61 - w} width={1} height={w - 1} fill={out} />
        </g>
      ))}
    </g>
  );
}

// 셔터 문 (가로줄 n 개)
function PxShutter({ x, y, w, h, n, k, out }) {
  return (
    <g>
      <PxBox x={x} y={y} w={w} h={h} fill={k.steel} out={out} />
      {Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + 3 + i * 4} width={w} height={1} fill={k.steelD} />)}
    </g>
  );
}

// 농장 (시안 5: 소 한 마리): 논밭 줄 + 빨간 헛간(권역 지붕) + 소
function FarmScene({ roof, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      {CROPS.map(([x, y]) => <rect key={x + '-' + y} x={x} y={y} width={2} height={1} fill={k.crop} />)}
      {/* 헛간 */}
      <PxBox x={136} y={62} w={48} h={30} fill={k.barn} out={out} />
      <PxRoof kind={roof === 'stilt' ? 'tile' : roof} x={136} y={62} w={48} fill={k.barnD} out={out} />
      <PxWin x={141} y={66} w={8} h={6} out={out} dark={dark} lit />
      <PxWin x={171} y={66} w={8} h={6} out={out} dark={dark} />
      <PxBox x={150} y={70} w={20} h={22} fill={k.barnD} out={out} />
      <rect x={159} y={70} width={1} height={22} fill="#ffffff" />
      {Array.from({ length: 20 }, (_, i) => <rect key={'x' + i} x={150 + i} y={70 + i} width={1} height={1} fill="#ffffff" />)}
      {/* 소 */}
      <PxBox x={226} y={78} w={22} h={9} fill={k.cow} out={out} />
      <rect x={229} y={80} width={6} height={4} fill={out} />
      <rect x={240} y={79} width={4} height={3} fill={out} />
      <PxBox x={246} y={74} w={7} h={7} fill={k.cow} out={out} />
      <rect x={250} y={76} width={1} height={1} fill={out} />
      {[228, 232, 242, 246].map((lx) => <rect key={lx} x={lx} y={87} width={2} height={5} fill={out} />)}
    </g>
  );
}

// 사무 빌딩 + 공장 (산업 모름 · 도시, 시안 1)
function MixedWorkScene({ c, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={30} c={c} out={out} />
      {/* 사무 빌딩 */}
      <PxBox x={70} y={40} w={70} h={52} fill={c.wall} out={out} />
      <PxBox x={68} y={36} w={74} h={4} fill={c.roofC} out={out} />
      {[0, 1, 2].map((r) => [0, 1, 2, 3].map((i) => (
        <PxWin key={r + '-' + i} x={78 + i * 15} y={47 + r * 12} w={9} h={7} out={out} dark={dark} lit={(r + i) % 3 === 0} />
      )))}
      <PxBox x={98} y={78} w={14} h={14} fill={dark ? GLASS.lit : GLASS.light} out={out} />
      <rect x={105} y={78} width={1} height={14} fill={out} />
      {/* 공장 */}
      <PxBox x={246} y={30} w={8} h={30} fill={c.trunk} out={out} />
      <PxSmoke x={246} y={24} fill={k.smoke} out={out} />
      <PxBox x={166} y={60} w={96} h={32} fill={c.wall} out={out} />
      <PxSaw x={166} n={6} w={16} fill={c.roofC} out={out} />
      <PxWin x={174} y={66} w={10} h={5} out={out} dark={dark} lit />
      <PxWin x={224} y={66} w={10} h={5} out={out} dark={dark} />
      <PxShutter x={196} y={76} w={18} h={16} n={3} k={k} out={out} />
    </g>
  );
}

// 공장 (시안 1): 컨테이너 + 굴뚝 2 + 톱니 지붕 + 하역 셔터 문 (가운데 x 160)
function FactoryScene({ c, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      {/* 컨테이너 */}
      <PxBox x={30} y={80} w={26} h={12} fill={k.red} out={out} />
      <PxBox x={58} y={80} w={26} h={12} fill={k.blue} out={out} />
      <PxBox x={40} y={68} w={26} h={12} fill={k.orange} out={out} />
      {[[37, 80], [46, 80], [65, 80], [74, 80], [47, 68], [56, 68]].map(([x, y]) => <rect key={x + '-' + y} x={x} y={y} width={1} height={12} fill={out} />)}
      {/* 굴뚝 · 연기 */}
      <PxBox x={226} y={24} w={8} h={40} fill={c.trunk} out={out} />
      <PxBox x={240} y={32} w={7} h={32} fill={c.trunk} out={out} />
      <PxSmoke x={226} y={18} fill={k.smoke} out={out} />
      <PxSmoke x={240} y={26} fill={k.smoke} out={out} />
      {/* 공장 건물 */}
      <PxBox x={100} y={60} w={140} h={32} fill={c.wall} out={out} />
      <PxSaw x={100} n={7} w={20} fill={c.roofC} out={out} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <PxWin key={i} x={106 + i * 19} y={65} w={10} h={5} out={out} dark={dark} lit={i % 3 === 1} />)}
      <PxShutter x={150} y={74} w={20} h={18} n={4} k={k} out={out} />
      <PxDeco kind={deco} x={292} c={c} out={out} />
    </g>
  );
}

// 사무실 (도시 서비스업, 시안 1): 버스 정류장 + 유리 빌딩 + 낮은 빌딩
function OfficeScene({ c, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={40} c={c} out={out} />
      <rect x={78} y={64} width={1} height={28} fill={out} />
      <PxBox x={72} y={58} w={12} h={7} fill={k.stop} out={out} />
      {/* 유리 빌딩 */}
      <PxBox x={128} y={24} w={64} h={68} fill={c.wall} out={out} />
      <PxBox x={126} y={20} w={68} h={4} fill={c.roofC} out={out} />
      {[32, 41, 50, 59, 68].map((wy, r) => [0, 1, 2, 3].map((i) => (
        <PxWin key={wy + '-' + i} x={134 + i * 14} y={wy} w={10} h={6} out={out} dark={dark} lit={(r * 2 + i) % 3 === 0} />
      )))}
      <PxBox x={152} y={76} w={16} h={16} fill={dark ? GLASS.lit : GLASS.light} out={out} />
      <rect x={160} y={76} width={1} height={16} fill={out} />
      {/* 낮은 빌딩 */}
      <PxBox x={206} y={48} w={44} h={44} fill={c.wall} out={out} />
      <PxBox x={206} y={45} w={44} h={3} fill={c.roofC} out={out} />
      {[0, 1, 2].map((r) => [0, 1, 2].map((i) => (
        <PxWin key={'b' + r + '-' + i} x={212 + i * 13} y={56 + r * 10} w={8} h={6} out={out} dark={dark} lit={(r + i) % 2 === 1} />
      )))}
      <PxDeco kind={deco} x={286} c={c} out={out} />
    </g>
  );
}

// 가게 (시골 서비스업, 시안 9: 채소 바구니): 간판 + 줄무늬 차양 + 진열창 + 바구니 3개
const SHOP_GOODS = ['#f2a23a', '#7bb35a', '#e8584c'];
const BASKETS = ['#7bb35a', '#e8584c', '#f2a23a'];

function ShopScene({ c, roof, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const stripe = dark ? '#c8ccd8' : '#ffffff';
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={50} c={c} out={out} />
      <PxBox x={116} y={56} w={88} h={36} fill={c.wall} out={out} />
      <PxRoof kind={bigRoof(roof)} x={116} y={56} w={88} fill={c.roofC} out={out} />
      {/* 간판 (글자 대신 흰 줄) */}
      <PxBox x={132} y={58} w={56} h={10} fill={c.roofC} out={out} />
      {[0, 1, 2, 3].map((i) => <rect key={'s' + i} x={136 + i * 12} y={62} width={8} height={2} fill={stripe} />)}
      {/* 줄무늬 차양 */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <PxBox key={'a' + i} x={114 + i * 12} y={70} w={11} h={5} fill={i % 2 ? stripe : '#e8584c'} out={out} />)}
      <PxWin x={122} y={78} w={24} h={11} out={out} dark={dark} lit />
      <PxWin x={174} y={78} w={24} h={11} out={out} dark={dark} lit />
      {SHOP_GOODS.map((g, i) => <PxBox key={'g' + i} x={125 + i * 7} y={85} w={4} h={4} fill={g} out={out} />)}
      <PxDoor x={153} y={77} out={out} />
      {/* 채소 바구니 */}
      {BASKETS.map((v, i) => (
        <g key={'b' + i}>
          <PxBox x={214 + i * 14} y={84} w={11} h={8} fill={k.basket} out={out} />
          <rect x={216 + i * 14} y={82} width={7} height={2} fill={v} />
        </g>
      ))}
      <PxDeco kind={deco} x={290} c={c} out={out} />
    </g>
  );
}

// ───── 직업별 일터 (12/30): 직업 이름으로 일터 그림을 고름 (villageData.workSceneOf) ─────
//   항구 · 시장 골목 · 식당·미용실 · 차고·물류 · 공사장 · 작업실 (농장·공장·사무실·가게는 위 그림을 다시 씀)
const JOB_C = {
  light: { pier: '#a8745a', pierD: '#8a5a3e', post: '#6e4a34', boat: '#4a7bd0', sail: '#ffffff', green: '#7bb35a', yellow: '#f2c230', cream: '#f5f0e6', steam: '#ffe7a8', skin: '#f2c9a0', hair: '#38324a', garage: '#e6ddd6', roofG: '#7a8088', bag: '#e8e0dc', frame: '#d8cfc6', hole: '#6e6670', canvas: '#ffffff', studio: '#7a6aa8', palette: '#e8c9a0', net: '#c9b48a', netD: '#a8926a', white: '#ffffff' },
  dark: { pier: '#7a5a4a', pierD: '#5e4438', post: '#4a3a32', boat: '#3f65a6', sail: '#c8ccd8', green: '#509250', yellow: '#b79a40', cream: '#9a96a6', steam: '#ffe7a8', skin: '#c8a48a', hair: '#2a2636', garage: '#5a5f72', roofG: '#4a4f5f', bag: '#8a8c9a', frame: '#5c5f70', hole: '#2a2c38', canvas: '#c8ccd8', studio: '#5a4f80', palette: '#a8927a', net: '#8a7f6a', netD: '#6e6656', white: '#c8ccd8' },
};

// 바퀴 (픽셀 6×6, 가운데 x)
function PxWheel({ cx, out }) {
  return <><rect x={cx - 2} y={86} width={4} height={6} fill={out} /><rect x={cx - 3} y={87} width={6} height={4} fill={out} /></>;
}

// 고깔 (아래 x, 높이 10칸)
function PxCone({ x, fill, out }) {
  return (
    <g>
      {[0, 1, 2, 3, 4].map((i) => <rect key={'o' + i} x={x + 2 - i * 0.5 - 1} y={82 + i * 2} width={3 + i + 2} height={2} fill={out} />)}
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={x + 2 - i * 0.5} y={82 + i * 2} width={3 + i} height={2} fill={i === 2 ? '#ffffff' : fill} />)}
    </g>
  );
}

// ① 항구 (어부): 바다 + 나무 부두 + 고깃배 + 창고 + 생선 상자·부표·그물
const PIER_POSTS = Array.from({ length: 8 }, (_, i) => 14 + i * 40);
const PIER_LINES = Array.from({ length: 26 }, (_, i) => 10 + i * 12);
const WAVES = Array.from({ length: 9 }, (_, i) => [20 + i * 37, 70 + (i % 4) * 4]);

function HarborScene({ c, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const j = JOB_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      {/* 바다 (뒷산 아래를 덮음) */}
      <rect x={0} y={66} width={320} height={20} fill={c.water} />
      {WAVES.map(([x, y]) => <rect key={x} x={x} y={y} width={14} height={1} fill="#ffffff" opacity={dark ? 0.3 : 0.7} />)}
      {/* 창고 */}
      <PxBox x={40} y={52} w={62} h={34} fill={c.wall} out={out} />
      <PxGable x={36} y={51} w={70} fill={c.roofC} out={out} />
      <PxShutter x={56} y={62} w={30} h={24} n={5} k={k} out={out} />
      {/* 고깃배 */}
      <PxBox x={196} y={74} w={64} h={10} fill={j.boat} out={out} />
      <rect x={196} y={78} width={64} height={2} fill={j.white} />
      <PxBox x={204} y={64} w={22} h={10} fill={c.wall} out={out} />
      <PxWin x={208} y={67} w={5} h={4} out={out} dark={dark} lit />
      <PxWin x={216} y={67} w={5} h={4} out={out} dark={dark} />
      <rect x={238} y={40} width={2} height={34} fill={out} />
      <PxBox x={240} y={44} w={16} h={20} fill={j.sail} out={out} />
      <rect x={238} y={40} width={8} height={1} fill={k.red} />
      {/* 나무 부두 */}
      <PxBox x={0} y={86} w={320} h={6} fill={j.pier} out={out} />
      {PIER_LINES.map((x) => <rect key={'l' + x} x={x} y={86} width={1} height={6} fill={j.pierD} />)}
      {PIER_POSTS.map((x) => <rect key={'p' + x} x={x} y={92} width={3} height={10} fill={j.post} />)}
      {/* 생선 상자 · 부표 · 그물 */}
      <PxBox x={112} y={78} w={10} h={8} fill={k.basket} out={out} />
      <PxBox x={124} y={78} w={10} h={8} fill={k.basket} out={out} />
      <PxBox x={117} y={70} w={10} h={8} fill={k.basket} out={out} />
      <PxBox x={142} y={80} w={6} h={6} fill={k.red} out={out} />
      <rect x={142} y={82} width={6} height={2} fill={j.white} />
      <PxBox x={280} y={79} w={18} h={7} fill={j.net} out={out} />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={'n' + i} x={281 + i * 3} y={79} width={1} height={7} fill={j.netD} />)}
      {/* 갈매기 */}
      {[[150, 20], [162, 26], [110, 30]].map(([x, y]) => (
        <g key={x}><rect x={x} y={y} width={2} height={1} fill={out} /><rect x={x + 2} y={y - 1} width={2} height={1} fill={out} /><rect x={x + 4} y={y} width={2} height={1} fill={out} /></g>
      ))}
    </g>
  );
}

// ② 시장 골목 (상인·행상·노점): 줄무늬 차양 좌판 4개 + 등불 줄 + 리어카 (가운데 x 160 은 비움)
const STALLS = [[44, 'red'], [102, 'green'], [170, 'orange'], [228, 'blue']];
const LANTERNS = Array.from({ length: 9 }, (_, i) => 40 + i * 31);
function lanternY(x) {
  return Math.round(30 + 16 * Math.sin((Math.PI * (x - 30)) / 270));
}

function MarketScene({ c, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const j = JOB_C[dark ? 'dark' : 'light'];
  const goods = [k.orange, j.green, k.red, j.yellow];
  const awn = { red: k.red, green: j.green, orange: k.orange, blue: k.blue };
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={20} c={c} out={out} />
      {/* 등불 줄 */}
      {Array.from({ length: 270 }, (_, i) => 30 + i).map((x) => <rect key={'w' + x} x={x} y={lanternY(x)} width={1} height={1} fill={out} />)}
      {LANTERNS.map((x, i) => <PxBox key={'L' + x} x={x} y={lanternY(x) + 1} w={5} h={6} fill={i % 2 ? k.red : j.yellow} out={out} />)}
      {/* 좌판 */}
      {STALLS.map(([x, col], i) => (
        <g key={x}>
          <rect x={x + 2} y={62} width={2} height={30} fill={out} />
          <rect x={x + 42} y={62} width={2} height={30} fill={out} />
          {[0, 1, 2, 3, 4].map((s) => <PxBox key={s} x={x + s * 9} y={58} w={8} h={6} fill={s % 2 ? j.white : awn[col]} out={out} />)}
          <PxBox x={x + 2} y={80} w={42} h={8} fill={k.basket} out={out} />
          {[0, 1, 2, 3, 4, 5].map((g) => <rect key={'g' + g} x={x + 5 + g * 6} y={77} width={4} height={3} fill={goods[(i + g) % 4]} />)}
        </g>
      ))}
      {/* 리어카 */}
      <PxBox x={278} y={80} w={26} h={6} fill={WOOD} out={out} />
      <rect x={270} y={82} width={8} height={1} fill={out} />
      <PxWheel cx={291} out={out} />
    </g>
  );
}

// ③ 식당·미용실 상가 (요리사·종업원·미용사): 왼쪽 식당(포렴·김 나는 그릇) + 가운데 문 + 오른쪽 미용실(삼색 기둥)
function FoodBeautyScene({ c, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const j = JOB_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={22} c={c} out={out} />
      <PxBox x={50} y={46} w={220} h={46} fill={c.wall} out={out} />
      <PxBox x={46} y={42} w={228} h={4} fill={c.roofC} out={out} />
      {/* 식당 */}
      <PxBox x={58} y={52} w={76} h={10} fill={k.red} out={out} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={'a' + i} x={64 + i * 14} y={56} width={9} height={2} fill={j.white} />)}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <PxBox key={'n' + i} x={60 + i * 10} y={64} w={8} h={8} fill={j.cream} out={out} />)}
      <PxBox x={62} y={76} w={30} h={12} fill={dark ? GLASS.lit : j.steam} out={out} />
      <PxBox x={70} y={80} w={8} h={4} fill={j.white} out={out} />
      <rect x={72} y={77} width={1} height={2} fill={j.white} opacity={0.7} />
      <rect x={75} y={76} width={1} height={3} fill={j.white} opacity={0.7} />
      <PxWin x={102} y={76} w={26} h={12} out={out} dark={dark} lit />
      {/* 가운데 문 */}
      <PxDoor x={153} y={70} out={out} />
      {/* 미용실 */}
      <PxBox x={174} y={64} w={6} h={24} fill={j.white} out={out} />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={'p' + i} x={174} y={64 + i * 4} width={6} height={2} fill={i % 2 ? k.red : k.blue} />)}
      <PxBox x={186} y={52} w={76} h={10} fill={k.blue} out={out} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={'b' + i} x={192 + i * 14} y={56} width={9} height={2} fill={j.white} />)}
      <PxWin x={200} y={66} w={48} h={22} out={out} dark={dark} lit />
      <PxBox x={214} y={74} w={8} h={10} fill={j.skin} out={out} />
      <rect x={214} y={72} width={8} height={3} fill={j.hair} />
      <PxBox x={282} y={82} w={12} h={10} fill={j.green} out={out} />
      <rect x={285} y={74} width={6} height={8} fill={j.green} />
    </g>
  );
}

// ④ 차고·물류센터 (배달·운전기사·환경미화원): 셔터 차고 3칸 + 택배 트럭 + 배달 오토바이 + 상자·고깔
function GarageScene({ dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const j = JOB_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      <PxBox x={16} y={80} w={10} h={10} fill={k.basket} out={out} />
      <PxBox x={20} y={70} w={10} h={10} fill={k.basket} out={out} />
      <PxBox x={40} y={44} w={150} h={48} fill={j.garage} out={out} />
      <PxBox x={38} y={40} w={154} h={4} fill={j.roofG} out={out} />
      <PxBox x={64} y={48} w={100} h={7} fill={k.orange} out={out} />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={'s' + i} x={70 + i * 16} y={50} width={10} height={2} fill={j.white} />)}
      {[50, 96, 142].map((x) => <PxShutter key={x} x={x} y={58} w={38} h={34} n={8} k={k} out={out} />)}
      <PxCone x={195} fill={k.orange} out={out} />
      {/* 트럭 */}
      <PxBox x={208} y={64} w={48} h={22} fill={j.white} out={out} />
      <rect x={210} y={72} width={44} height={3} fill={k.orange} />
      <PxBox x={256} y={70} w={18} h={16} fill={k.orange} out={out} />
      <PxWin x={262} y={73} w={9} h={6} out={out} dark={dark} />
      <PxWheel cx={220} out={out} />
      <PxWheel cx={264} out={out} />
      {/* 배달 오토바이 */}
      <PxBox x={282} y={80} w={14} h={5} fill={k.red} out={out} />
      <PxBox x={290} y={73} w={8} h={6} fill={k.basket} out={out} />
      <PxWheel cx={284} out={out} />
      <PxWheel cx={297} out={out} />
    </g>
  );
}

// ⑤ 공사장 (날품팔이·용접공·배관공): 비계 친 짓다 만 건물 + 타워 크레인 + 시멘트 포대 + 고깔 + 안전 펜스
const SCAF_X = Array.from({ length: 9 }, (_, i) => 64 + i * 12);
const SCAF_Y = [28, 42, 56, 70, 84];
const HOLES = [34, 48, 62, 76].flatMap((y) => [76, 96, 116, 136].map((x) => [x, y]));

function ConstructionScene({ dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const j = JOB_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      {[20, 32, 44].map((x) => <PxCone key={x} x={x} fill={k.orange} out={out} />)}
      <PxBox x={70} y={30} w={84} h={62} fill={j.frame} out={out} />
      {HOLES.map(([x, y]) => <PxBox key={x + '-' + y} x={x} y={y} w={12} h={8} fill={j.hole} out={out} />)}
      {SCAF_X.map((x) => <rect key={'v' + x} x={x} y={26} width={2} height={66} fill={j.yellow} />)}
      {SCAF_Y.map((y) => <rect key={'h' + y} x={64} y={y} width={100} height={2} fill={j.yellow} />)}
      {/* 크레인 */}
      <rect x={214} y={10} width={4} height={82} fill={k.orange} />
      {Array.from({ length: 10 }, (_, i) => <rect key={'c' + i} x={214} y={12 + i * 8} width={4} height={1} fill={out} />)}
      <rect x={176} y={10} width={94} height={3} fill={k.orange} />
      <PxBox x={256} y={13} w={12} h={7} fill={k.steelD} out={out} />
      <rect x={188} y={13} width={1} height={26} fill={out} />
      <PxBox x={184} y={39} w={10} h={6} fill={k.steel} out={out} />
      {/* 시멘트 포대 · 펜스 */}
      <PxBox x={236} y={82} w={12} h={10} fill={j.bag} out={out} />
      <PxBox x={250} y={82} w={12} h={10} fill={j.bag} out={out} />
      <PxBox x={243} y={73} w={12} h={8} fill={j.bag} out={out} />
      {[0, 1, 2].map((i) => <PxBox key={'f' + i} x={276 + i * 12} y={80} w={10} h={12} fill={i % 2 ? out : j.yellow} out={out} />)}
    </g>
  );
}

// ⑥ 작업실 (크리에이터·예술가): 보라 지붕 공방 + 큰 창 안 이젤·캔버스 + 팔레트 간판 + 화분
function StudioScene({ c, deco, dark }) {
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const k = WORK_C[dark ? 'dark' : 'light'];
  const j = JOB_C[dark ? 'dark' : 'light'];
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={36} c={c} out={out} />
      <PxDeco kind={deco} x={282} c={c} out={out} />
      <PxBox x={96} y={48} w={128} h={44} fill={c.wall} out={out} />
      <PxGable x={92} y={47} w={136} fill={j.studio} out={out} />
      {/* 큰 창 + 이젤 */}
      <PxWin x={104} y={58} w={44} h={26} out={out} dark={dark} lit />
      <rect x={126} y={58} width={1} height={26} fill={out} />
      <rect x={118} y={70} width={1} height={14} fill={out} />
      <rect x={134} y={70} width={1} height={14} fill={out} />
      <PxBox x={116} y={62} w={20} h={12} fill={j.canvas} out={out} />
      <rect x={119} y={65} width={6} height={4} fill={k.blue} />
      <rect x={126} y={64} width={7} height={3} fill={k.orange} />
      <rect x={122} y={69} width={10} height={2} fill={j.green} />
      <PxDoor x={153} y={68} out={out} />
      <PxWin x={176} y={58} w={40} h={14} out={out} dark={dark} />
      <PxBox x={180} y={76} w={32} h={8} fill={WOOD} out={out} />
      {/* 팔레트 간판 */}
      <PxBox x={190} y={36} w={20} h={8} fill={j.palette} out={out} />
      <rect x={193} y={38} width={2} height={2} fill={k.red} />
      <rect x={198} y={37} width={2} height={2} fill={k.blue} />
      <rect x={203} y={39} width={2} height={2} fill={j.yellow} />
      {/* 화분 */}
      <PxBox x={232} y={82} w={10} h={10} fill={k.orange} out={out} />
      <rect x={235} y={74} width={4} height={8} fill={j.green} />
      <PxBox x={80} y={82} w={10} h={10} fill={k.blue} out={out} />
      <rect x={83} y={74} width={4} height={8} fill={j.green} />
    </g>
  );
}

// ───── 상황 장소 (12/30): 해군 기지 · 공군 기지 · 고용센터 · 큰 병원 · 요양원 · 피난촌 ─────
//   해군·공군·요양원·피난촌은 교도소·군 부대처럼 '우리 집' 자리에 그려짐 (villageData.houseOf)
//   고용센터는 일 없을 때 '일터' 자리, 큰 병원은 체력이 아주 낮을 때 '보건소' 자리
const SIT_C = {
  light: {
    hull: '#8a93a0', hullD: '#6e7682', deck: '#b9bfc8', bridge: '#e6e9ee', pier: '#b8b4ae', pierD: '#9e9a94',
    navy: '#2f3b5c', sailor: '#f4f4f0', cap: '#ffffff', blueRoof: '#4a6fa5', gold: '#f2c230', skin: '#f2c9a0',
    tarmac: '#8e9096', line: '#ffffff', hangar: '#a9b0b8', hangarD: '#8a9098', jet: '#9aa3ae', jetD: '#6e7682', air: '#5b7398', airD: '#3f5272', sock: '#f2862e',
    sign: '#4a7bd0', paper: '#ffffff', board: '#a8745a', shirt1: '#7bb35a', shirt2: '#e8584c', shirt3: '#9b6fd0',
    hosp: '#f4f6f8', cross: '#e8584c', amb: '#ffffff', ambR: '#e8584c',
    care: '#fbeedd', careRoof: '#c98a5a', rail: '#9aa0a8', chair: '#4a7bd0', flower1: '#f29ab0', flower2: '#f2c230', leaf: '#7bb35a',
    tent: '#d9cdb0', tentD: '#b8aa88', tent2: '#e8e4dc', tank: '#4a7bd0', fire: '#f2862e', fireY: '#f2c230', smoke: '#cfc8c4', cloth1: '#e8584c', cloth2: '#4a9a7a', cloth3: '#f2c230',
  },
  dark: {
    hull: '#5c6372', hullD: '#4a505e', deck: '#727a88', bridge: '#8a909e', pier: '#6e6c72', pierD: '#5c5a60',
    navy: '#232c46', sailor: '#c8ccd8', cap: '#d8dce6', blueRoof: '#3a5582', gold: '#e0b028', skin: '#c9a07e',
    tarmac: '#4a4c56', line: '#c8ccd8', hangar: '#6a707e', hangarD: '#565c68', jet: '#6c7482', jetD: '#4e5562', air: '#475a7a', airD: '#33425c', sock: '#b86a30',
    sign: '#3f65a6', paper: '#c8ccd8', board: '#7a5a4a', shirt1: '#509250', shirt2: '#a44e49', shirt3: '#6d4e8e',
    hosp: '#8a90a2', cross: '#c84a44', amb: '#c8ccd8', ambR: '#a8443c',
    care: '#8a7f86', careRoof: '#7a5a4e', rail: '#6a707d', chair: '#3f65a6', flower1: '#a8687e', flower2: '#b79a40', leaf: '#509250',
    tent: '#7e7660', tentD: '#625b4a', tent2: '#8a8680', tank: '#3f65a6', fire: '#f2862e', fireY: '#ffd98a', smoke: '#767b8f', cloth1: '#a44e49', cloth2: '#43836b', cloth3: '#b79a40',
  },
};

// 서 있는 사람 (작은 픽셀, 옷 색만 다름) - 줄 선 사람 · 피난민
function PxStand({ x, shirt, s, out }) {
  return (
    <g>
      <PxBox x={x + 2} y={88} w={2} h={4} fill={s.navy} out={out} />
      <PxBox x={x + 6} y={88} w={2} h={4} fill={s.navy} out={out} />
      <PxBox x={x + 1} y={82} w={8} h={6} fill={shirt} out={out} />
      <PxBox x={x + 2} y={77} w={6} h={5} fill={s.skin} out={out} />
      <rect x={x + 2} y={77} width={6} height={2} fill={out} />
    </g>
  );
}

// 닻 (7 × 8칸)
const ANCHOR = [[3, 0], [2, 1], [3, 1], [4, 1], [3, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [3, 4], [3, 5], [0, 5], [6, 5], [0, 6], [3, 6], [6, 6], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7]];
// 날개 마크 (12 × 5칸)
const WING = [[5, 0], [6, 0], [0, 1], [1, 1], [2, 1], [4, 1], [5, 1], [6, 1], [7, 1], [9, 1], [10, 1], [11, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [5, 4], [6, 4]];

// 위병소 (해군·공군 공용): 마크 판 + 문 + 창 2개
function PxGatehouse({ s, roof, mark, out, dark }) {
  return (
    <g>
      <PxBox x={130} y={50} w={60} h={42} fill={s.bridge} out={out} />
      <PxBox x={126} y={46} w={68} h={4} fill={roof} out={out} />
      <PxBox x={150} y={62} w={20} h={30} fill={s.deck} out={out} />
      <PxWin x={138} y={58} w={10} h={8} out={out} dark={dark} lit />
      <PxWin x={172} y={58} w={10} h={8} out={out} dark={dark} />
      {mark}
    </g>
  );
}

// ① 해군 기지: 바다 + 군함 + 부두 + 닻 마크 위병소 + 수병
function NavyScene({ c, dark }) {
  const s = SIT_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const sailor = { olive: s.sailor, oliveD: s.navy, helm: s.cap, skin: s.skin };
  return (
    <g shapeRendering="crispEdges">
      <rect x={0} y={60} width={320} height={26} fill={c.water} />
      {[[24, 64], [210, 66], [270, 70], [120, 62]].map(([x, y]) => <rect key={x} x={x} y={y} width={14} height={1} fill="#ffffff" opacity={dark ? 0.3 : 0.7} />)}
      {/* 군함 (뒤 왼쪽) */}
      <PxBox x={10} y={70} w={104} h={12} fill={s.hull} out={out} />
      <rect x={10} y={78} width={104} height={4} fill={s.hullD} />
      <PxBox x={40} y={58} w={34} h={12} fill={s.deck} out={out} />
      <PxBox x={50} y={48} w={16} h={10} fill={s.bridge} out={out} />
      <rect x={54} y={51} width={8} height={2} fill={out} />
      <rect x={57} y={34} width={2} height={14} fill={out} />
      <rect x={52} y={38} width={12} height={1} fill={out} />
      <PxBox x={84} y={64} w={14} h={6} fill={s.hullD} out={out} />
      <rect x={98} y={66} width={12} height={2} fill={out} />
      <rect x={22} y={73} width={2} height={4} fill="#ffffff" />
      <rect x={26} y={73} width={2} height={4} fill="#ffffff" />
      {/* 부두 */}
      <PxBox x={0} y={86} w={320} h={6} fill={s.pier} out={out} />
      {Array.from({ length: 16 }, (_, i) => <rect key={'p' + i} x={i * 20} y={86} width={1} height={6} fill={s.pierD} />)}
      <PxGatehouse s={s} roof={s.blueRoof} out={out} dark={dark} mark={(
        <g>
          <PxBox x={155} y={51} w={10} h={10} fill={s.navy} out={out} />
          {ANCHOR.map(([i, j]) => <rect key={'a' + i + '-' + j} x={157 + i} y={52 + j} width={1} height={1} fill={s.gold} />)}
        </g>
      )} />
      {/* 깃대 */}
      <rect x={236} y={30} width={2} height={56} fill={out} />
      <PxBox x={238} y={31} w={16} h={10} fill={s.paper} out={out} />
      <rect x={238} y={35} width={16} height={2} fill={s.navy} />
      <PxSoldier x={112} m={sailor} out={out} />
      <PxSoldier x={196} m={sailor} out={out} />
    </g>
  );
}

// ② 공군 기지: 둥근 격납고 + 활주로 + 전투기 + 관제탑 + 날개 마크 위병소 + 바람자루
function PxJet({ x, y, s, out }) {
  return (
    <g>
      <PxBox x={x} y={y + 4} w={52} h={5} fill={s.jet} out={out} />
      <PxBox x={x + 4} y={y + 2} w={8} h={2} fill={s.air} out={out} />
      <PxBox x={x + 18} y={y + 9} w={18} h={3} fill={s.jetD} out={out} />
      <PxBox x={x + 40} y={y - 4} w={8} h={8} fill={s.jetD} out={out} />
      <rect x={x - 3} y={y + 5} width={3} height={3} fill={out} />
      <rect x={x + 52} y={y + 5} width={4} height={3} fill={s.sock} />
      <rect x={x + 14} y={y + 13} width={2} height={4} fill={out} />
      <rect x={x + 36} y={y + 13} width={2} height={4} fill={out} />
    </g>
  );
}

function AirbaseScene({ dark }) {
  const s = SIT_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  const airman = { olive: s.air, oliveD: s.airD, helm: s.airD, skin: s.skin };
  return (
    <g shapeRendering="crispEdges">
      {/* 격납고 */}
      <PxArc cx={60} y={92} rx={46} ry={30} fill={s.hangar} out={out} />
      <PxBox x={34} y={70} w={52} h={22} fill={s.hangarD} out={out} />
      {[0, 1, 2, 3].map((i) => <rect key={'h' + i} x={34} y={74 + i * 5} width={52} height={1} fill={out} opacity={0.4} />)}
      {/* 관제탑 */}
      <PxBox x={268} y={40} w={10} h={52} fill={s.hangar} out={out} />
      <PxBox x={262} y={30} w={22} h={10} fill={dark ? GLASS.lit : GLASS.light} out={out} />
      <PxBox x={260} y={27} w={26} h={3} fill={s.airD} out={out} />
      {/* 활주로 + 전투기 */}
      <PxBox x={0} y={86} w={320} h={6} fill={s.tarmac} out={out} />
      {Array.from({ length: 11 }, (_, i) => <rect key={'r' + i} x={8 + i * 30} y={89} width={14} height={1} fill={s.line} />)}
      <PxJet x={196} y={66} s={s} out={out} />
      {/* 바람자루 */}
      <rect x={300} y={60} width={1} height={26} fill={out} />
      <PxBox x={301} y={60} w={10} h={4} fill={s.sock} out={out} />
      <rect x={305} y={60} width={2} height={4} fill="#ffffff" />
      <PxGatehouse s={s} roof={s.air} out={out} dark={dark} mark={(
        <g>
          <PxBox x={153} y={52} w={14} h={7} fill={s.airD} out={out} />
          {WING.map(([i, j]) => <rect key={'w' + i + '-' + j} x={154 + i} y={53 + j} width={1} height={1} fill={s.gold} />)}
        </g>
      )} />
      <PxSoldier x={112} m={airman} out={out} />
    </g>
  );
}

// ③ 고용센터 (일이 없을 때 일터 자리): 파란 간판 건물 + 구인 게시판 + 줄 선 사람들 + 벤치
const POSTS = [[30, 60], [44, 62], [58, 59], [33, 72], [47, 74], [61, 71]];
function JobCenterScene({ c, deco, dark }) {
  const s = SIT_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      {/* 구인 게시판 */}
      <rect x={30} y={82} width={2} height={10} fill={out} />
      <rect x={70} y={82} width={2} height={10} fill={out} />
      <PxBox x={26} y={56} w={50} h={26} fill={s.board} out={out} />
      {POSTS.map(([x, y]) => (
        <g key={x + '-' + y}>
          <PxBox x={x} y={y} w={10} h={8} fill={s.paper} out={out} />
          <rect x={x + 2} y={y + 2} width={6} height={1} fill={out} opacity={0.5} />
          <rect x={x + 2} y={y + 4} width={4} height={1} fill={out} opacity={0.5} />
        </g>
      ))}
      {/* 고용센터 건물 */}
      <PxBox x={100} y={44} w={120} h={48} fill={c.wall} out={out} />
      <PxBox x={96} y={40} w={128} h={4} fill={s.sign} out={out} />
      <PxBox x={122} y={48} w={76} h={10} fill={s.sign} out={out} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={'t' + i} x={127 + i * 14} y={52} width={9} height={2} fill={s.paper} />)}
      {[106, 122, 182, 198].map((x) => <PxWin key={x} x={x} y={64} w={12} h={10} out={out} dark={dark} lit={x === 122} />)}
      <PxBox x={150} y={66} w={20} h={26} fill={dark ? GLASS.lit : GLASS.light} out={out} />
      <rect x={160} y={66} width={1} height={26} fill={out} />
      {/* 줄 선 사람들 */}
      <PxStand x={226} shirt={s.shirt1} s={s} out={out} />
      <PxStand x={240} shirt={s.shirt2} s={s} out={out} />
      <PxStand x={254} shirt={s.shirt3} s={s} out={out} />
      <PxSeat x={274} c={c} out={out} />
      <PxDeco kind={deco} x={300} c={c} out={out} />
    </g>
  );
}

// ④ 큰 병원 (체력이 아주 낮을 때 보건소 자리): 높은 흰 건물 + 빨간 십자 + 유리 현관·차양 + 구급차
function HospitalScene({ c, deco, dark }) {
  const s = SIT_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      <PxDeco kind={deco} x={30} c={c} out={out} />
      <PxBox x={84} y={22} w={152} h={70} fill={s.hosp} out={out} />
      <PxBox x={80} y={18} w={160} h={4} fill={s.hullD} out={out} />
      {/* 빨간 십자 */}
      <PxBox x={152} y={24} w={16} h={16} fill={s.paper} out={out} />
      <rect x={158} y={26} width={4} height={12} fill={s.cross} />
      <rect x={154} y={30} width={12} height={4} fill={s.cross} />
      {[44, 56].map((y, r) => [92, 108, 124, 184, 200, 216].map((x, i) => <PxWin key={x + '-' + y} x={x} y={y} w={10} h={7} out={out} dark={dark} lit={(r + i) % 3 === 0} />))}
      {[92, 108, 124, 184, 200, 216].map((x, i) => <PxWin key={'b' + x} x={x} y={68} w={10} h={7} out={out} dark={dark} lit={i % 2 === 0} />)}
      {/* 현관 차양 + 유리문 */}
      <PxBox x={140} y={62} w={40} h={4} fill={s.cross} out={out} />
      <PxBox x={146} y={68} w={28} h={24} fill={dark ? GLASS.lit : GLASS.light} out={out} />
      <rect x={160} y={68} width={1} height={24} fill={out} />
      {/* 구급차 */}
      <PxBox x={250} y={72} w={40} h={14} fill={s.amb} out={out} />
      <PxBox x={290} y={76} w={12} h={10} fill={s.amb} out={out} />
      <PxWin x={293} y={78} w={7} h={4} out={out} dark={dark} />
      <rect x={250} y={79} width={52} height={2} fill={s.ambR} />
      <rect x={266} y={74} width={2} height={6} fill={s.ambR} />
      <rect x={264} y={76} width={6} height={2} fill={s.ambR} />
      <PxBox x={260} y={69} w={6} h={2} fill={s.ambR} out={out} />
      <PxWheel cx={260} out={out} />
      <PxWheel cx={292} out={out} />
    </g>
  );
}

// ⑤ 요양원: 낮고 긴 따뜻한 건물 + 경사로·난간 + 꽃밭 + 휠체어 + 벤치
function PxWheelchair({ x, s, out }) {
  return (
    <g>
      <PxBox x={x} y={80} w={10} h={2} fill={s.chair} out={out} />
      <rect x={x + 9} y={72} width={2} height={10} fill={out} />
      <rect x={x + 9} y={72} width={4} height={1} fill={out} />
      <rect x={x + 2} y={84} width={6} height={6} fill={out} />
      <rect x={x + 3} y={85} width={4} height={4} fill={s.rail} />
      <rect x={x} y={89} width={2} height={2} fill={out} />
    </g>
  );
}

function NursingHomeScene({ c, dark }) {
  const s = SIT_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      <PxTree x={14} c={c} out={out} />
      <PxBox x={50} y={50} w={220} h={42} fill={s.care} out={out} />
      <PxGable x={46} y={49} w={228} step={4} fill={s.careRoof} out={out} />
      {[60, 80, 100, 120, 180, 200, 220, 240].map((x, i) => <PxWin key={'u' + x} x={x} y={56} w={12} h={8} out={out} dark={dark} lit={i % 3 === 0} />)}
      {[60, 80, 100, 200, 220, 240].map((x, i) => <PxWin key={'d' + x} x={x} y={72} w={12} h={8} out={out} dark={dark} lit={i % 2 === 1} />)}
      <PxDoor x={153} y={66} w={14} out={out} />
      {/* 경사로 + 난간 */}
      {Array.from({ length: 24 }, (_, i) => <rect key={'r' + i} x={128 + i} y={92 - Math.floor(i / 4)} width={1} height={Math.floor(i / 4)} fill={s.pierD} />)}
      <rect x={128} y={82} width={24} height={1} fill={s.rail} />
      <rect x={128} y={82} width={1} height={10} fill={s.rail} />
      {/* 꽃밭 */}
      <PxBox x={54} y={86} w={60} h={4} fill={WOOD} out={out} />
      {Array.from({ length: 10 }, (_, i) => <rect key={'f' + i} x={57 + i * 6} y={83} width={3} height={3} fill={i % 2 ? s.flower1 : s.flower2} />)}
      <PxWheelchair x={186} s={s} out={out} />
      <PxSeat x={214} c={c} out={out} />
      <PxTree x={290} c={c} out={out} />
    </g>
  );
}

// ⑥ 피난촌 (전쟁 중): 천막 여러 채 + 물탱크 + 빨랫줄 + 모닥불 · 연기 + 상자 + 사람들
function PxTent({ x, w, h, fill, dark: shade, out }) {
  const rows = Array.from({ length: h }, (_, k) => k);
  return (
    <g>
      {rows.map((k) => {
        const half = Math.round((w / 2) * ((k + 1) / h));
        return <rect key={'o' + k} x={x + w / 2 - half - 1} y={92 - h + k - 1} width={half * 2 + 2} height={2} fill={out} />;
      })}
      {rows.map((k) => {
        const half = Math.round((w / 2) * ((k + 1) / h));
        return <rect key={k} x={x + w / 2 - half} y={92 - h + k} width={half * 2} height={1} fill={fill} />;
      })}
      <rect x={x + w / 2 - 3} y={92 - Math.floor(h / 2)} width={6} height={Math.floor(h / 2)} fill={shade} />
    </g>
  );
}

function RefugeeScene({ dark }) {
  const s = SIT_C[dark ? 'dark' : 'light'];
  const out = dark ? PX_OUT.dark : PX_OUT.light;
  return (
    <g shapeRendering="crispEdges">
      {/* 물탱크 */}
      <rect x={24} y={74} width={2} height={18} fill={out} />
      <rect x={46} y={74} width={2} height={18} fill={out} />
      <PxBox x={20} y={56} w={32} h={18} fill={s.tank} out={out} />
      <rect x={20} y={62} width={32} height={1} fill={out} opacity={0.4} />
      {/* 천막 */}
      <PxTent x={60} w={40} h={24} fill={s.tent} dark={s.tentD} out={out} />
      <PxTent x={102} w={34} h={20} fill={s.tent2} dark={s.tentD} out={out} />
      <PxTent x={186} w={40} h={24} fill={s.tent} dark={s.tentD} out={out} />
      <PxTent x={230} w={34} h={20} fill={s.tent2} dark={s.tentD} out={out} />
      {/* 빨랫줄 */}
      <rect x={268} y={60} width={1} height={32} fill={out} />
      <rect x={312} y={60} width={1} height={32} fill={out} />
      <rect x={268} y={61} width={45} height={1} fill={out} />
      {[[272, s.cloth1], [284, s.cloth2], [296, s.cloth3]].map(([x, col]) => <PxBox key={x} x={x} y={62} w={8} h={9} fill={col} out={out} />)}
      {/* 모닥불 · 연기 · 상자 */}
      <rect x={150} y={90} width={20} height={2} fill={out} />
      <PxBox x={155} y={84} w={10} h={6} fill={s.fire} out={out} />
      <rect x={158} y={82} width={4} height={4} fill={s.fireY} />
      <PxBox x={157} y={72} w={4} h={3} fill={s.smoke} out={out} />
      <PxBox x={160} y={64} w={5} h={3} fill={s.smoke} out={out} />
      <PxBox x={138} y={82} w={10} h={10} fill={WOOD} out={out} />
      <PxStand x={172} shirt={s.cloth2} s={s} out={out} />
    </g>
  );
}

// 일터 그림: 직업 이름으로 먼저 고르고 (12/30), 모르는 직업이면 예전처럼 나라 산업 비중(industry)으로
function WorkScene({ industry, jobName, urban, c, roof, deco, dark }) {
  switch (workSceneOf(jobName)) {
    case 'harbor': return <HarborScene c={c} dark={dark} />;
    case 'farm': return <FarmScene roof={roof} dark={dark} />;
    case 'market': return <MarketScene c={c} deco={deco} dark={dark} />;
    case 'shop': return <ShopScene c={c} roof={roof} deco={deco} dark={dark} />;
    case 'food': return <FoodBeautyScene c={c} deco={deco} dark={dark} />;
    case 'factory': return <FactoryScene c={c} deco={deco} dark={dark} />;
    case 'garage': return <GarageScene dark={dark} />;
    case 'construction': return <ConstructionScene dark={dark} />;
    case 'studio': return <StudioScene c={c} deco={deco} dark={dark} />;
    case 'office': return <OfficeScene c={c} deco={deco} dark={dark} />;
    default: break;
  }
  if (industry === 'AGRI') return <FarmScene roof={roof} dark={dark} />;
  if (industry === 'INDUSTRY') return <FactoryScene c={c} deco={deco} dark={dark} />;
  if (industry === 'SERVICE') return urban ? <OfficeScene c={c} deco={deco} dark={dark} /> : <ShopScene c={c} roof={roof} deco={deco} dark={dark} />;
  return urban ? <MixedWorkScene c={c} deco={deco} dark={dark} /> : <FarmScene roof={roof} dark={dark} />;
}

// 장소별 장면
function Scene({ place, c, t, urban, house, vehicle, industry, jobName, jobless, severe, dark }) {
  const roof = t.roof;
  const deco = t.deco;
  switch (place) {
    case 'home':
      if (house.kind === 'prison') return <PrisonScene dark={dark} />;
      if (house.kind === 'barracks') return <BarracksScene dark={dark} />;
      if (house.kind === 'navy') return <NavyScene c={c} dark={dark} />;
      if (house.kind === 'airbase') return <AirbaseScene dark={dark} />;
      if (house.kind === 'care') return <NursingHomeScene c={c} dark={dark} />;
      if (house.kind === 'refugee') return <RefugeeScene dark={dark} />;
      return (
        <g>
          {urban ? <CityScene tier={house.tier} c={c} dark={dark} /> : <HomeScene tier={house.tier} c={c} roof={roof} deco={deco} dark={dark} />}
          {vehicle && <Vehicle kind={vehicle} x={232} />}
        </g>
      );
    case 'univ':
      return <UnivScene c={c} roof={roof} deco={deco} dark={dark} />;
    case 'school':
      return <SchoolScene c={c} roof={roof} deco={deco} dark={dark} />;
    case 'work':
      if (jobless) return <JobCenterScene c={c} deco={deco} dark={dark} />;
      return <WorkScene industry={industry} jobName={jobName} urban={urban} c={c} roof={roof} deco={deco} dark={dark} />;
    case 'clinic':
      if (severe) return <HospitalScene c={c} deco={deco} dark={dark} />;
      return <ClinicScene c={c} roof={roof} deco={deco} dark={dark} />;
    default: // park: 분수 광장 (마을회관을 합침)
      return <PlazaScene c={c} dark={dark} />;
  }
}

// 우리 집 가족이 서는 자리 (%, 집 문 앞 50 은 비워 둠)
const FAMILY_SLOTS = [36, 64, 28, 72, 43, 80, 22, 57, 86, 16];

// 가족 한 명: 나이에 따라 크기·머리색, 집 앞을 천천히 왔다 갔다 (CSS v-wander)
function FamilyPerson({ m, i }) {
  const size = ageGroup(m.age); // baby · kid · adult · elder
  return (
    <div className={'v-person fam ' + size} style={{ left: FAMILY_SLOTS[i % FAMILY_SLOTS.length] + '%', top: GROUND_Y + '%' }}>
      <div className="v-wander" style={{ animationDuration: 9 + (i % 4) * 2.5 + 's', animationDelay: -i * 1.7 + 's' }}>
        <Figure look={familyLook({ seed: m.seed ?? m.id, gender: m.gender, age: m.age })} />
        <div className="v-name">{m.label}{m.age != null ? ' ' + m.age + '세' : ''}</div>
      </div>
    </div>
  );
}

// 반려동물 (우리 집 화면에만): 마당을 천천히 오가고, 가는 방향을 바라봄 (CSS v-wander · v-pet-face)
const PET_X = 40;
const PARK_X = 82; // 집 앞에 세워 둔 코스튬 탈것 자리 (%)
// 12/30: 종류마다 움직임이 다름 - 앵무새(b)는 하늘을 날아다니고, 햄스터(h)는 작게 빨리,
//   토끼(r)는 깡충깡충, 물고기(f)는 어항째 제자리 (안에서 물고기만 헤엄침)
const PET_MOVE = { b: 'bird', h: 'small', r: 'hop', f: 'still' };
const BIRD_Y = 30; // 앵무새가 나는 높이 (화면 위에서 %)
function PetWalker({ pet }) {
  const move = PET_MOVE[pet.kind] || '';
  if (move === 'bird') {
    return (
      <div className="v-person pet bird" style={{ left: PET_X + '%', top: BIRD_Y + '%' }}>
        <div className="v-pet-fly">
          <Pet kind={pet.kind} name={pet.name} />
          <div className="v-name">{pet.name}</div>
        </div>
      </div>
    );
  }
  return (
    <div className={'v-person pet ' + move} style={{ left: PET_X + '%', top: GROUND_Y + '%' }}>
      <div className="v-pet-walk">
        <Pet kind={pet.kind} name={pet.name} coat={pet.coat} />
        <div className="v-name">{pet.name}</div>
      </div>
    </div>
  );
}

// 먼 풍경 (권역)
function Land({ kind, c }) {
  if (kind === 'paddy') return <><path d="M0 70 L50 46 L110 58 L180 40 L250 56 L320 44 L320 100 L0 100 Z" fill={c.far} /><path d="M0 82 Q80 74 160 80 T320 78 L320 100 L0 100 Z" fill={c.near} /></>;
  if (kind === 'river') return <><path d="M0 64 Q70 52 140 60 T260 56 T320 58 L320 100 L0 100 Z" fill={c.far} /><path d="M0 84 Q100 78 180 84 T320 82 L320 92 L0 94 Z" fill={c.water} opacity="0.7" /></>;
  if (kind === 'steppe') return <><path d="M0 74 L40 40 L76 60 L124 26 L170 62 L212 38 L262 66 L300 46 L320 58 L320 100 L0 100 Z" fill={c.far} /><path d="M124 26 L136 38 L129 37 L124 43 L118 36 L113 37 Z M212 38 L222 48 L214 46 L206 49 Z" fill="#ffffff" opacity="0.6" /><path d="M0 84 Q80 78 160 82 T320 80 L320 100 L0 100 Z" fill={c.near} /></>;
  if (kind === 'dunes') return <><path d="M0 70 Q50 50 104 66 Q160 46 224 64 Q272 52 320 60 L320 100 L0 100 Z" fill={c.far} /><path d="M0 84 Q72 72 144 82 Q216 74 320 80 L320 100 L0 100 Z" fill={c.near} /></>;
  return <><path d="M0 66 Q40 44 80 58 Q128 34 176 56 Q232 40 272 54 Q296 48 320 52 L320 100 L0 100 Z" fill={c.far} /><path d="M0 80 Q64 68 128 78 Q192 66 256 76 Q288 72 320 74 L320 100 L0 100 Z" fill={c.near} /></>;
}

// 집이 바뀌었을 때 알림 문구 (이전 종류·단계 → 지금 house), 알릴 게 없으면 null
//   교도소·군 부대를 오갈 때는 알리지 않음 (이동 불가 안내가 따로 있음)
// 이동할 수 없는 곳 (교도소 · 군 부대 · 해군 · 공군): 가족·반려동물 없이 나 혼자, 우리 집 화면에 고정
const LOCKED = { prison: '수감 중엔 이동할 수 없어요', barracks: '군 복무 중엔 이동할 수 없어요', navy: '군 복무 중엔 이동할 수 없어요', airbase: '군 복무 중엔 이동할 수 없어요' };
// 집 대신 머무는 곳 (12/30): 요양원 · 피난촌 - 이동은 되지만 '이사' 알림은 띄우지 않음
const STAY = { care: true, refugee: true };

function housePop(prevKind, prevTier, h) {
  const away = (k) => !!LOCKED[k] || !!STAY[k];
  if (away(prevKind) || away(h.kind)) return null;
  if (h.kind === 'own' && prevKind !== 'own') return '내 집을 마련했어요';
  if (prevKind === 'parents' && h.kind !== 'parents') return '새 집으로 이사했어요';
  if (prevKind === h.kind && h.tier !== prevTier) {
    return h.tier > prevTier ? '▲ 집이 넓어졌어요' : '▼ 작은 집으로 옮겼어요';
  }
  return null;
}

function VillageScene({ countryCode, age, gender = 'M', place = 'home', urban = true, caption, myMessage, others: othersProp, costume, family: familyProp, house: houseProp, vehicle = null, industry = null, jobName = null, jobless = false, severe = false, pet = null, happiness = null, onMove }) {
  const house = houseProp || { tier: 3, kind: 'parents' };
  const family = Array.isArray(familyProp) ? familyProp : [];
  const others = Array.isArray(othersProp) ? othersProp : [];
  const info = COUNTRIES[countryCode] || ['', 'EAST'];
  const flagCode = info[0];
  const t = THEMES[info[1]];
  const mode = useTheme(); // light = 노을 마을, dark = 밤 마을
  const mood = moodOf(happiness); // 하늘 날씨: low 흐림·비 / mid 보통 / high 맑음
  const away = !!LOCKED[house.kind]; // 교도소·군 부대·해군·공군: 가족·반려동물 없이 나 혼자
  const c = t[mode];

  const start = idxOf(place);
  const [scene, setScene] = useState(start); // 지금 보이는 장소 화면
  const [enter, setEnter] = useState('');    // 넘어온 방향 (화면 전환 움직임)
  const [x, setX] = useState(DOOR_X);
  const [dir, setDir] = useState('right');
  const [walking, setWalking] = useState(false);
  const [walkId, setWalkId] = useState(0); // 걷기 명령 번호: 새로 걸으라고 할 때마다 +1 → 걷기 반복을 확실히 다시 시작
  const pos = useRef(DOOR_X);
  const sceneRef = useRef(start);
  const target = useRef({ scene: start, x: DOOR_X }); // 가려는 곳 (장소 화면, 그 안 위치)
  const boxRef = useRef(null);
  // 집 종류·단계가 바뀌면 알림 (PlayPage 신원 기록 ▲▼ 칩과 같은 방식: 렌더 중에 이전 값과 비교해 상태 갱신)
  //   n: 알림 번호, 바뀔 때마다 +1 → key 로 써서 같은 문구여도 애니메이션을 처음부터 다시
  const houseKey = house.kind + '-' + house.tier;
  const [houseSeen, setHouseSeen] = useState({ key: houseKey, pop: null, n: 0 });
  if (houseSeen.key !== houseKey) {
    const [pk, pt] = houseSeen.key.split('-');
    setHouseSeen({ key: houseKey, pop: housePop(pk, Number(pt), house), n: houseSeen.n + 1 });
  }
  const awayRef = useRef(away); // 방향키 처리(처음 한 번만 등록)에서도 지금 값을 읽게 ref 로
  useEffect(() => {
    awayRef.current = away;
    // 교도소·군 부대 상태로 전환되면 다른 장소에 머물러 있던 화면을 즉시 home으로 맞춤
    if (away && sceneRef.current !== idxOf('home')) {
      const h = idxOf('home');
      sceneRef.current = h;
      target.current = { scene: h, x: DOOR_X };
      setScene(h);
      setWalking(false);
    }
  }, [away]);

  const go = (sc, gx) => {
    // 교도소·군 부대에 있는 동안은 다른 장소로 못 감 (우리 집 화면 안에서만 걷기)
    const goal = awayRef.current ? idxOf('home') : clamp(sc, 0, PLACES.length - 1);
    target.current = { scene: goal, x: clamp(gx, MIN_X, MAX_X) };
    const right = target.current.scene > sceneRef.current
      || (target.current.scene === sceneRef.current && target.current.x > pos.current);
    setDir(right ? 'right' : 'left');
    setWalking(true);
    setWalkId((n) => n + 1); // 막 멈춘 순간에 다시 걸으라고 해도 effect 가 새로 돌게 함
  };


  // 인생 상황이 바뀌면 (입학·취업·은퇴 …) 그 장소 앞으로 걸어감
  //   나라가 바뀌면(이민) 맨 아래 Village 가 key 로 이 화면을 새로 만들어서, 새 마을 올해 장소에서 시작
  useEffect(() => {
    go(idxOf(place), DOOR_X + 6);
  }, [place]);

  // 걷기: 다른 장소로 가는 중이면 화면 끝까지 가서 넘어감
  useEffect(() => {
    if (!walking) return undefined;
    let frame;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)); // 프레임이 느려도 걷는 속도는 같게 (첫 프레임 시각이 시작보다 앞서면 음수 → 0, 반대로 걷지 않게)
      last = now;
      const tg = target.current;
      const sc = sceneRef.current;
      const goal = tg.scene > sc ? 100 : tg.scene < sc ? 0 : tg.x;
      const cur = pos.current;
      const move = SPEED * dt;
      let next = Math.abs(goal - cur) <= move ? goal : cur + Math.sign(goal - cur) * move;

      if (next >= 100 - EDGE && tg.scene > sc) {
        // 오른쪽 끝 → 다음 장소 화면 (왼쪽에서 들어옴)
        sceneRef.current = sc + 1;
        setScene(sc + 1);
        setEnter('from-right');
        next = EDGE + 1;
      } else if (next <= EDGE && tg.scene < sc) {
        sceneRef.current = sc - 1;
        setScene(sc - 1);
        setEnter('from-left');
        next = 100 - EDGE - 1;
      }
      pos.current = next;
      setX(next);
      if (sceneRef.current === tg.scene && Math.abs(next - tg.x) < 0.01) {
        setWalking(false);
        return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [walking, walkId]);

  // 방향키 (C08): ←·→ 누르고 있으면 계속 걷고, 화면 끝에서 옆 장소로 넘어감. 떼면 그 자리에 멈춤
  //   마을 밖으로는 못 나감 (첫 장소 왼쪽 끝·마지막 장소 오른쪽 끝에서 멈춤)
  useEffect(() => {
    const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    const held = { key: null };
    const down = (e) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || typing(document.activeElement) || e.altKey || e.metaKey || e.ctrlKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      if (held.key === e.key) return; // 꾹 누르는 중 반복 입력은 무시
      held.key = e.key;
      if (e.key === 'ArrowRight') go(PLACES.length - 1, MAX_X);
      else go(0, MIN_X);
    };
    const up = (e) => {
      if (e.key !== held.key) return;
      held.key = null;
      target.current = { scene: sceneRef.current, x: pos.current }; // 지금 자리에서 멈춤
    };
    const clearHeld = () => {
      if (!held.key) return;
      held.key = null;
      target.current = { scene: sceneRef.current, x: pos.current }; // 탭 전환 시 걷기 고착 방지
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clearHeld);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clearHeld);
    };
  }, []);

  // 땅 누르기: 그 자리로. 양 끝 근처를 누르면 옆 장소로 넘어감
  const onPointerDown = (e) => {
    if (e.button !== 0 || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const sc = sceneRef.current;
    if (px > 93 && sc < PLACES.length - 1) go(sc + 1, 18);
    else if (px < 7 && sc > 0) go(sc - 1, 82);
    else go(sc, px);
  };

  // C15 채팅(김민승): 내 위치를 바깥(useChat)에 알려 줌 → 같은 나라 사람 화면에서 나도 같이 움직임 (onMove 없으면 아무 일 없음)
  useEffect(() => {
    if (onMove) onMove({ place: PLACES[scene].id, x, dir, walking });
  }, [onMove, scene, x, dir, walking]);

  const base = PLACES[scene];
  // 12/30: 일 찾는 중이면 일터 → 고용센터, 많이 아프면 보건소 → 큰 병원 (이름표도 바꿈)
  const here = base.id === 'work' && jobless ? { ...base, name: '고용센터', desc: '일자리를 찾는 곳' }
    : base.id === 'clinic' && severe ? { ...base, name: '큰 병원', desc: '큰 병을 치료하는 곳' } : base;
  const prev = PLACES[scene - 1];
  const next = PLACES[scene + 1];
  const atDoor = Math.abs(x - DOOR_X) < 14;
  // 코스튬 탈것(C21): 우리 집 화면에서는 기본 모습(탈것은 집 앞에 세워 둠), 다른 장소 화면에서만 타고 다님
  const parked = here.id === 'home';
  const ride = !away && costume && COSTUMES[costume.ride];
  const homeVehicle = ride ? null : vehicle; // 코스튬 탈것이 없을 때만 예전 가진 물건(owns) 탈것을 집 앞에

  return (
    <div ref={boxRef} className={'village ' + mode + ' mood-' + mood} style={{ background: c.sky }}
      onPointerDown={onPointerDown} role="application"
      aria-label={`${t.name} 마을 ${here.name}. 땅을 누르거나 ←·→ 방향키로 걷고, 양 끝으로 가면 옆 장소로 넘어가요`}>
      {mode === 'dark'
        ? SKY_STARS.map(([sx, sy, s], i) => (
          <span key={i} className="v-star" style={{ left: sx + '%', top: sy + '%', width: s, height: s, animationDelay: (i % 5) * 0.6 + 's' }} />
        ))
        : <span className="v-sun" aria-hidden="true" />}
      <MoodSky mood={mood} dark={mode === 'dark'} />
      {mode === 'dark' && mood === 'high' && <span className="v-shoot" aria-hidden="true" />}

      {/* 장소 화면: 바뀔 때마다 옆에서 밀려 들어옴 */}
      <div key={scene + '-' + countryCode} className={'v-scene ' + enter}>
        <svg className="v-art" viewBox="0 0 320 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <Land kind={t.land} c={c} />
          <rect x="0" y="92" width="320" height="38" fill={c.ground} />
          <rect x="0" y="104" width="320" height="12" fill={c.road} />
          <path d="M0 110 H320" stroke="#ffffff" strokeOpacity={mode === 'dark' ? 0.25 : 0.6} strokeDasharray="8 7" strokeWidth="1" />
          <Scene place={here.id} c={c} t={t} urban={urban} house={house} vehicle={homeVehicle} industry={industry} jobName={jobName} jobless={jobless} severe={severe} dark={mode === 'dark'} />
        </svg>

        {/* 우리 집 가족 (우리 집 화면에만) */}
        {here.id === 'home' && !away && family.map((m, i) => <FamilyPerson key={m.id} m={m} i={i} />)}

        {/* 반려동물 (우리 집 화면에만, 강아지·고양이) */}
        {here.id === 'home' && !away && house.kind !== 'care' && pet && <PetWalker pet={pet} />}

        {/* 집 앞에 세워 둔 코스튬 탈것 (우리 집 화면에만, 사람 뒤) - 그림은 Figure 의 탈것을 크게 */}
        {parked && ride && (
          <div className="v-parked" style={{ left: PARK_X + '%', top: GROUND_Y + '%' }}>
            <ParkedRide style={ride.style} color={ride.color} />
          </div>
        )}

        {/* 같은 나라 접속자 (흐린 실루엣, C15) - 같은 장소에 있는 사람만, 우리 집은 가족만 있는 공간이라 안 보임 */}
        {here.id !== 'home' && others.filter((o) => (o.place || 'home') === here.id).map((o) => (
          <div key={o.id} className={'v-person other ' + ageGroup(o.age) + ' ' + (o.dir || 'right') + (o.walking ? ' walking' : '')}
            style={{ left: o.x + '%', top: GROUND_Y + '%' }}>
            {o.message && <div className="v-bubble">{o.message}</div>}
            <Figure look={lookOf({ gender: o.gender, age: o.age, costume: o.costume })} />
            <div className="v-name">{o.name}{o.age != null && ', ' + o.age + '세'}</div>
          </div>
        ))}
      </div>

      {/* 나 */}
      <div className={'v-person me ' + ageGroup(age) + ' ' + dir + (walking ? ' walking' : '')} style={{ left: x + '%', top: GROUND_Y + '%' }}>
        {myMessage && <div className="v-bubble mine">{myMessage}</div>}
        <Figure look={myLook({ gender, age, costume, kind: house.kind, parked, work: here.id === 'clinic' ? medWear(jobName) : null })} />
        <div className="v-name mine">나{age != null && ', ' + age + '세'}</div>
      </div>

      {/* 비 (행복이 낮을 때) */}
      {mood === 'low' && <div className="v-rain" aria-hidden="true" />}

      {/* 위: 지금 장소 + 상황 */}
      <div className="v-place-name" aria-live="polite">
        <b>{here.name}</b>
        <span>{here.id === 'home' && (away || (atDoor && !walking)) ? HOUSE_KINDS[house.kind]
          : atDoor && !walking ? here.desc : `${t.name} 마을`}</span>
      </div>
      {away && (
        <div className="v-lock">
          {LOCKED[house.kind]}
        </div>
      )}
      {houseSeen.pop && (
        <div key={houseSeen.n} className="v-house-pop" role="status">우리 집 · {houseSeen.pop}</div>
      )}
      {caption && (
        <div className="v-caption">
          {flagCode && <img src={`https://flagcdn.com/w20/${flagCode}.png`} alt="" />}
          {caption}
        </div>
      )}

      {/* 양 끝: 옆 장소로 */}
      {prev && !away && (
        <button type="button" className="v-edge left" onPointerDown={(e) => e.stopPropagation()}
          onClick={() => go(scene - 1, 82)} aria-label={`${ro(prev.name)} 가기`}>◀ {prev.name}</button>
      )}
      {next && !away && (
        <button type="button" className="v-edge right" onPointerDown={(e) => e.stopPropagation()}
          onClick={() => go(scene + 1, 18)} aria-label={`${ro(next.name)} 가기`}>{next.name} ▶</button>
      )}

      {/* 마을 지도: 장소 점 + 지금 위치 */}
      <div className="v-mini" aria-hidden="true">
        {PLACES.map((p, i) => <i key={p.id} className={i === scene ? 'on' : ''} title={p.name} />)}
      </div>
    </div>
  );
}

// 나라가 바뀌면(이민) 마을을 처음부터 다시 그림
//   key 가 바뀌면 React 가 안쪽 상태(장소 화면·위치·걷기)를 새로 만들어서, effect 안에서 상태를 되돌리지 않아도 됨
function Village(props) {
  return <VillageScene key={props.countryCode} {...props} />;
}

export default Village;