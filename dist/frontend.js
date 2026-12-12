/**
 * Chat UI Refresh — Lumiverse(Spindle) frontend extension
 *
 * 설계 원칙
 *  - Lumiverse 본체 소스는 수정하지 않는다. 문서화된 훅만 쓴다:
 *      [data-component="..."], [data-spindle-mount="..."], [data-lumiverse-surface="..."]
 *  - 모든 CSS는 html[data-lsx="on"] [data-component="ChatView"] 아래로만 적용한다.
 *  - 비활성화/제거 시 style, 주입한 DOM, 호스트 노드에 붙인 data-lsx-* 속성을 전부 되돌린다.
 *  - 호스트의 CSS 모듈 클래스(해시)는 [class*="_name_"] 부분 일치로만 참조하고,
 *    못 찾으면 "그 부분만 원래 모양"으로 남도록 설계했다(기능은 깨지지 않음).
 */

const STORE_KEY = 'lumiverse_chat_ui_refresh:v1';

const DEFAULTS = Object.freeze({
  enabled: true,
  fontSize: 15.5,
  lineHeight: 1.8,
  gap: 28,
  width: 760,
  padX: 16,
  bg: '#ffffff',
  accent: '#222222',
  userBg: '', // 빈 문자열 = 배경색에서 자동 계산
  showAvatar: true,
  showMeta: true,
  showHeader: true,
  hideWallpaper: true,
  hideNativeToolbar: true,
});

/* ───────────────────────── 색 유틸 ───────────────────────── */

function hexToRgb(hex) {
  let s = String(hex || '').trim().replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function luminance([r, g, b]) {
  const f = (c) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function mixRgb(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}
const rgb = (a) => `rgb(${a.join(',')})`;
const rgba = (a, al) => `rgba(${a.join(',')},${al})`;

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** 설정 → CSS 변수 */
function computeVars(s) {
  const bg = hexToRgb(s.bg) || [255, 255, 255];
  const dark = luminance(bg) < 0.4;
  const text = dark ? [236, 236, 236] : [26, 26, 26];
  const user =
    (s.userBg && hexToRgb(s.userBg)) ||
    mixRgb(bg, dark ? [255, 255, 255] : [0, 0, 0], dark ? 0.09 : 0.055);
  const accent = hexToRgb(s.accent) || [34, 34, 34];
  const onAccent = luminance(accent) > 0.5 ? [17, 17, 17] : [255, 255, 255];
  return {
    '--lsx-bg': rgb(bg),
    '--lsx-text': rgb(text),
    '--lsx-text-2': rgba(text, 0.62),
    '--lsx-text-3': rgba(text, 0.42),
    '--lsx-hair': rgba(text, 0.1),
    '--lsx-user-bg': rgb(user),
    '--lsx-field': rgb(user),
    '--lsx-accent': rgb(accent),
    '--lsx-on-accent': rgb(onAccent),
    '--lsx-fs': `${clampNum(s.fontSize, 11, 24, DEFAULTS.fontSize)}px`,
    '--lsx-px': `${clampNum(s.padX, 0, 48, DEFAULTS.padX)}px`,
    '--lsx-lh': String(clampNum(s.lineHeight, 1.2, 2.4, DEFAULTS.lineHeight)),
    '--lsx-gap': `${clampNum(s.gap, 0, 80, DEFAULTS.gap)}px`,
    '--lsx-w': `${clampNum(s.width, 480, 1400, DEFAULTS.width)}px`,
  };
}

/* ───────────────────────── 저장소 ───────────────────────── */

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS };
    const p = JSON.parse(raw);
    const out = { ...DEFAULTS, ...(p && typeof p === 'object' ? p : {}) };
    // v2: 기본값 개편(줄 간격 1.8, 좌우 여백 16px). 예전 기본값 그대로 쓰던 사람만 새 기본값으로 옮긴다.
    if (!p || p.ver !== 2) {
      if (out.lineHeight === 1.75) out.lineHeight = 1.8;
      out.ver = 2;
    }
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}
function saveSettings(s) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...s, ver: 2 }));
  } catch {
    /* 저장 실패해도 세션 동안은 동작 */
  }
}

/* ───────────────────────── 아이콘 ───────────────────────── */

const svg = (inner, size = 20) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const ICON = {
  back: svg('<path d="M15 18l-6-6 6-6"/>', 22),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>', 20),
  more: svg('<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>', 20),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 22),
  sliders: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>', 20),
  dot: svg('<circle cx="12" cy="12" r="3"/>', 20),
  regen: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>', 18),
  swap: svg('<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>', 14),
  prev: svg('<path d="M15 18l-6-6 6-6"/>', 20),
  next: svg('<path d="M9 18l6-6-6-6"/>', 20),
};

/* ───────────────────────── CSS ───────────────────────── */

const V = 'html[data-lsx="on"] [data-component="ChatView"]';
/** 설정 토글(html 속성)과 결합한 ChatView 범위: html[data-lsx="on"][data-lsx-xxx="1"] [data-component="ChatView"] */
const VT = (attr) => `html[data-lsx="on"][${attr}] [data-component="ChatView"]`;
const MS = ':is([data-component="BubbleMessage"],[data-component="MinimalMessage"])';
const M = `${V} ${MS}`;
const MT = (attr) => `${VT(attr)} ${MS}`;
/** CSS 모듈 해시 클래스: BubbleMessage_name__x1y2 / _name_x1y2 둘 다 매치 */
const K = (n) => `[class*="_${n}_"]`;
const P = (n) => `[class*="_${n}"]`; // name, nameChar, nameUser 접두 일치
const BUBBLE = K('bubble');
const HEADER = K('header');
const NAME = P('name');
const ACT_ROOT = `:is([data-component="BubbleActions"],${K('actionsWrap')})`;

const BASE_CSS = `
/* ===== 바탕 ===== */
${V}{background:var(--lsx-bg)!important;color:var(--lsx-text)}
${VT('data-lsx-nowall="1"')} :is(${K('sceneBackgroundLayer')},${K('sceneTextContextLayer')},${K('wallpaperTransitionLayer')},[data-component="WallpaperLayer"]){display:none!important}
${VT('data-lsx-nowall="1"')} :is([data-lumiverse-surface="chat-body"],[data-lumiverse-surface="chat-column"],[data-lumiverse-surface="chat-column-inner"]){background:var(--lsx-bg)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important;border:0!important}
${V} [data-component="MessageList"]{background:transparent!important;padding-left:var(--lsx-px,16px)!important;padding-right:var(--lsx-px,16px)!important;scrollbar-width:thin}

/* ===== 기본 상단 툴바(더보기로 통합) ===== */
${VT('data-lsx-hidetb="1"')} [data-lsx-top]{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;border:0!important;opacity:0!important;pointer-events:none!important}

/* ===== 메시지 공통 ===== */
${M}{width:100%!important;max-width:var(--lsx-w)!important;margin-left:auto!important;margin-right:auto!important;box-sizing:border-box!important;padding:calc(var(--lsx-gap)/2) 0!important;background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border-radius:0!important;display:flex!important;flex-direction:column!important;align-items:stretch!important}
${M}:is(${K('highlight')},${K('selected')}){background:var(--lsx-user-bg)!important;border-radius:14px!important}
${M} > ${K('avatarBg')}{display:none!important}

/* ===== AI 메시지: 배경 없는 넓은 본문 ===== */
${M} > ${BUBBLE}{background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border-radius:0!important;padding:0!important;margin:0!important;width:100%!important;max-width:none!important;color:var(--lsx-text)}
${M} > ${BUBBLE} > ${HEADER}{display:flex!important;align-items:center!important;gap:8px!important;margin:0 0 8px!important;padding:0!important;background:none!important;border:0!important;min-height:0!important}
${M} > ${BUBBLE} > ${HEADER} ${K('headerLeft')}{display:flex!important;align-items:center!important;gap:8px!important;min-width:0}
${M} > ${BUBBLE} > ${HEADER} ${K('avatar')},${M} > ${K('avatar')}{width:28px!important;height:28px!important;min-width:28px!important;border-radius:50%!important;overflow:hidden!important;flex:none!important;border:0!important;box-shadow:none!important}
${M} > ${BUBBLE} > ${HEADER} ${K('avatar')} img,${M} > ${K('avatar')} img{width:100%!important;height:100%!important;object-fit:cover!important}
${M} > ${BUBBLE} > ${HEADER} ${K('metaWrap')}{display:flex!important;align-items:baseline!important;gap:8px!important;min-width:0}
${M} > ${BUBBLE} > ${HEADER} ${NAME}{font-size:13.5px!important;font-weight:600!important;color:var(--lsx-text)!important}
${M} > ${BUBBLE} > ${HEADER} ${K('metaPill')}{font-size:11px!important;font-weight:400!important;color:var(--lsx-text-3)!important;background:none!important;border:0!important;box-shadow:none!important;padding:0!important}
${M} > ${BUBBLE} > ${HEADER} ${K('metaPill')} *{color:inherit!important}
${M} > ${BUBBLE} > ${K('content')}{font-size:var(--lsx-fs)!important;line-height:var(--lsx-lh)!important;color:var(--lsx-text);padding:0!important;background:none!important}
${M} > ${BUBBLE} > ${K('content')} :is(p,li,blockquote){line-height:var(--lsx-lh)!important}
${M} [data-component="MessageContent"]{font-size:var(--lsx-fs)!important;line-height:var(--lsx-lh)!important}
${M} [data-component="MessageContent"] :is(p,li,blockquote){line-height:var(--lsx-lh)!important}

/* ===== MinimalMessage 모드: 왼쪽 아바타 + 본문 ===== */
${V} [data-component="MinimalMessage"]{display:grid!important;grid-template-columns:28px minmax(0,1fr)!important;column-gap:10px!important;align-items:start!important}
${V} [data-component="MinimalMessage"] > *{grid-column:2}
${V} [data-component="MinimalMessage"] > ${K('avatar')}{grid-column:1!important;grid-row:1!important}

/* ===== 유저 메시지: 오른쪽 회색 말풍선 ===== */
${M}[data-part="user"]{display:flex!important;flex-direction:column!important;align-items:flex-end!important}
${M}[data-part="user"] > ${K('avatar')},${M}[data-part="user"] > ${BUBBLE} > ${HEADER} ${K('avatar')},${M}[data-part="user"] > ${BUBBLE} > ${HEADER} ${NAME}{display:none!important}
${M}[data-part="user"] > ${BUBBLE}{background:var(--lsx-user-bg)!important;border-radius:20px!important;padding:10px 15px!important;width:fit-content!important;max-width:min(88%,560px)!important;margin-left:auto!important}
${M}[data-part="user"] > ${BUBBLE} > ${HEADER}{display:none!important}
${V} [data-select-mode]:not([data-select-mode="false"]) ${MS}[data-part="user"] > ${BUBBLE} > ${HEADER}{display:flex!important;justify-content:flex-end}

/* ===== 메시지 하단 버튼: 재생성 → 복사 → 수정 → 삭제 (왼쪽 한 줄) ===== */
${V} ${ACT_ROOT}{position:static!important;inset:auto!important;transform:none!important;display:flex!important;align-items:center!important;width:fit-content!important;max-width:100%;height:auto!important;margin:4px 0 0!important;padding:0!important;background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;opacity:1!important}
${M}[data-part="user"] ${ACT_ROOT}{align-self:flex-end!important}
${V} [data-lsx-abar]{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:flex-start!important;gap:2px!important;width:fit-content!important;padding:0!important;margin:0!important;background:none!important;border:0!important;box-shadow:none!important}
${V} [data-lsx-abar] > button{flex:none!important;width:32px!important;height:32px!important;min-width:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;border-radius:8px!important;color:var(--lsx-text-3)!important;display:grid!important;place-items:center!important;opacity:1!important;-webkit-tap-highlight-color:transparent}
${V} [data-lsx-abar] > button:not([data-lsx-r]):not([data-lvr-act]):not([data-lsx-regen]){display:none!important}
${V} [data-lsx-abar] > button svg{width:17px!important;height:17px!important;stroke-width:1.6!important}
${V} [data-lsx-abar] > [data-lsx-regen]{order:0}
${V} [data-lsx-abar] > [data-lsx-r="copy"]{order:10}
${V} [data-lsx-abar] > [data-lvr-act]{order:15}
${V} [data-lsx-abar] > [data-lsx-r="edit"]{order:20}
${V} [data-lsx-abar] > [data-lsx-r="del"]{order:30}
${V} [data-lsx-abar] > button:active{background:var(--lsx-user-bg)!important;color:var(--lsx-text)!important}
@media (hover:hover){
${V} [data-lsx-abar] > button:hover{color:var(--lsx-text)!important;background:var(--lsx-user-bg)!important}
}
/* 이전 응답 확인(1/3, 좌우 화살표)은 더보기 메뉴로 이동 */
${V} [data-component="SwipeControls"]{display:none!important}

/* ===== 설정 토글 ===== */
${MT('data-lsx-avatar="0"')} > ${BUBBLE} > ${HEADER} ${K('avatar')},${MT('data-lsx-avatar="0"')} > ${K('avatar')}{display:none!important}
${VT('data-lsx-avatar="0"')} [data-component="MinimalMessage"]{grid-template-columns:minmax(0,1fr)!important}
${VT('data-lsx-avatar="0"')} [data-component="MinimalMessage"] > *{grid-column:1!important}
${MT('data-lsx-meta="0"')} > ${BUBBLE} > ${HEADER} ${K('metaPill')}{display:none!important}

/* ===== 하단 고정 영역: 퀵슬롯 + 입력창 ===== */
${V} [data-component="InputArea"]{left:0!important;right:0!important;bottom:calc(var(--app-keyboard-inset-bottom,0px) / var(--lumiverse-ui-scale,1))!important;width:auto!important;border-radius:0!important;background:var(--lsx-bg)!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;contain:none!important;transform:none!important;gap:0!important;padding:0 12px calc(8px + max(0px, env(safe-area-inset-bottom,0px) - var(--app-keyboard-inset-bottom,0px)) / var(--lumiverse-ui-scale,1))!important;box-sizing:border-box!important;--lsx-ia:1}
/* 퀵슬롯: 입력창 바로 위 36~40px, 아이콘만 */
${V} [data-component="InputArea"] ${K('actionBar')}{display:flex!important;flex-wrap:nowrap!important;align-items:center!important;gap:2px!important;height:40px!important;min-height:36px!important;width:100%;max-width:var(--lsx-w);margin:0 auto!important;padding:0 var(--lsx-mw,0px) 0 0!important;clip-path:inset(0 var(--lsx-mw,0px) 0 0);box-sizing:border-box!important;overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;background:none!important;border:0!important;box-shadow:none!important}
${V} [data-component="InputArea"] ${K('actionBar')}::-webkit-scrollbar{display:none}
${V} [data-component="InputArea"] ${K('actionBar')} button{flex:none!important;width:36px!important;height:36px!important;min-width:0!important;padding:0!important;border:0!important;border-radius:10px!important;background:none!important;box-shadow:none!important;color:var(--lsx-text-2)!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;position:relative;-webkit-tap-highlight-color:transparent}
${V} [data-component="InputArea"] ${K('actionBar')} button svg{width:20px!important;height:20px!important;stroke-width:1.6!important}
${V} [data-component="InputArea"] ${K('actionBar')} button:active{background:var(--lsx-user-bg)!important}
${V} [data-component="InputArea"] ${K('actionBar')} :is(${K('actionBtnActive')},[aria-pressed="true"]){color:var(--lsx-text)!important;background:var(--lsx-user-bg)!important}
${V} [data-component="InputArea"] ${K('actionBar')} ${K('badge')}{position:absolute!important;top:3px!important;right:1px!important;min-width:14px!important;height:14px!important;margin:0!important;font-size:11px!important;line-height:14px!important;padding:0 3px!important}
${V} [data-component="InputArea"] ${K('actionBar')} :is(${K('actionDivider')},[data-composer-action="home"],button[aria-label="Customize composer"]){display:none!important}
${V} [data-component="InputArea"] ${K('extensionToolbar')}:empty{display:none!important}
/* 퀵슬롯 안으로 옮겨 온 버튼과 모델 선택 버튼 */
.lsx-qwrap{display:contents}
.lsx-qs{flex:none;width:36px;height:36px;padding:0;border:0;border-radius:10px;background:none;color:var(--lsx-text-2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lsx-qs svg{width:20px;height:20px}
.lsx-fmt{flex:none;display:inline-flex;align-items:center;gap:2px;height:30px;margin:0 4px 0 0;padding:0 3px;border-radius:15px;background:var(--lsx-field,rgba(128,128,128,.16))}
.lsx-fmt button{width:30px;height:26px;padding:0;border:0;border-radius:13px;background:none;color:var(--lsx-text);font:600 17px/1 system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lsx-fmt button:active{background:rgba(128,128,128,.28)}
.lsx-qs img{width:22px;height:22px;border-radius:50%;object-fit:cover;display:block}
.lsx-qs:active{background:var(--lsx-user-bg)}
.lsx-model{position:absolute;z-index:3;top:var(--lsx-qtop,4px);right:max(12px,calc(50% - var(--lsx-w,760px)/2 + 12px));max-width:42%;height:32px;padding:0 10px 0 12px;border:0;border-radius:16px;background:var(--lsx-bg);color:var(--lsx-text-2);display:inline-flex;align-items:center;gap:4px;font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;-webkit-tap-highlight-color:transparent;}
.lsx-model-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lsx-model svg{width:14px;height:14px;flex:none;opacity:.7}
.lsx-model:active{background:var(--lsx-user-bg)}
html[data-lsx="on"] [data-lsx-moved]:not(${K('drawerTab')}){display:none!important}
html[data-lsx="on"] ${K('drawerTab')}[data-lsx-moved]{visibility:hidden!important;pointer-events:none!important}
/* 입력 줄: 밝은 회색 둥근 입력창 */
${V} [data-lsx-row]{display:flex!important;align-items:flex-end!important;gap:4px!important;width:100%;max-width:var(--lsx-w);min-height:48px;margin:0 auto!important;box-sizing:border-box!important;background:var(--lsx-field)!important;border:0!important;border-radius:18px!important;padding:6px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
${V} [data-lsx-row] > :has(> textarea){flex:1 1 auto!important;min-width:0!important;min-height:36px!important;max-height:180px!important;background:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;align-items:center!important}
${V} [data-lsx-row] textarea{background:transparent!important;border:0!important;outline:0!important;box-shadow:none!important;color:var(--lsx-text)!important;font-size:16px!important;line-height:1.5!important;padding:7px 4px!important}
${V} [data-lsx-row] textarea::placeholder{color:var(--lsx-text-3)!important}
${V} [data-lsx-row] > :has([data-lsx-plus]){display:contents}
${V} [data-lsx-row] ${K('sendBtnShell')}{width:36px!important;min-height:36px!important;align-self:flex-end!important}
${V} [data-lsx-role="send"]{flex:none!important;width:36px!important;height:36px!important;min-width:0!important;padding:0!important;border:0!important;border-radius:50%!important;background:var(--lsx-accent)!important;color:var(--lsx-on-accent)!important;box-shadow:none!important;display:grid!important;place-items:center!important}
${V} [data-lsx-role="send"] svg{width:17px!important;height:17px!important;color:inherit!important}
${V} [data-lsx-role="send"][disabled]{opacity:.3!important}
${V} [data-lsx-role="send"][data-lsx-mode="continue"] svg{display:none!important}
${V} [data-lsx-role="send"][data-lsx-mode="continue"]::before{content:"";display:block;width:18px;height:18px;background:currentColor;-webkit-mask:var(--lsx-ic-continue) center/contain no-repeat;mask:var(--lsx-ic-continue) center/contain no-repeat}
${V} :is([data-lsx-role="attach"],[data-lsx-role="mic"]){display:none!important}
/* 퀵슬롯 메뉴(페르소나·가이드·연결 선택 등)는 하단 팝업으로 */
${V} [data-composer-popover] ${K('popover')}{position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:6!important;box-sizing:border-box!important;width:100%!important;max-width:520px!important;margin:0 auto!important;max-height:min(64vh,calc(var(--app-scaled-viewport-height,100vh)*.64))!important;overflow-y:auto!important;border:0!important;border-radius:22px 22px 0 0!important;background:var(--lsx-bg)!important;color:var(--lsx-text)!important;padding:16px 10px calc(14px + env(safe-area-inset-bottom,0px))!important;box-shadow:0 -10px 34px rgba(0,0,0,.2)!important;gap:2px!important}
${V} [data-composer-popover] ${K('popover')} button{color:inherit}
.lsx-pop-backdrop{position:fixed;left:0;top:0;width:100%;height:100%;z-index:5;background:rgba(0,0,0,.3)}
`;

/** 헤더·+버튼·바텀시트는 확장이 켜져 있을 때만 DOM에 존재하므로 전역 클래스(lsx-*) 사용 */
const UI_CSS = `
.lsx-header{position:sticky;top:0;z-index:30;flex:0 0 auto;display:flex;align-items:center;gap:4px;box-sizing:border-box;height:52px;padding:0 8px 0 4px;background:var(--lsx-bg);color:var(--lsx-text);width:100%}
.lsx-who{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 auto}
.lsx-av{width:32px;height:32px;border-radius:50%;background:var(--lsx-user-bg);overflow:hidden;flex:none}
.lsx-av img{width:100%;height:100%;object-fit:cover;display:block}
.lsx-nm{font-size:16px;font-weight:600;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--lsx-text)}
.lsx-ib,.lsx-plus{flex:none;width:40px;height:40px;padding:0;border:0;border-radius:12px;background:transparent;color:var(--lsx-text);display:grid;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lsx-plus{width:36px;height:36px;border-radius:50%;color:var(--lsx-text-2)}
.lsx-ib:active,.lsx-plus:active{background:var(--lsx-user-bg)}
@media (hover:hover){.lsx-ib:hover,.lsx-plus:hover{background:var(--lsx-user-bg)}}
@media (max-width:420px){.lsx-ib{width:38px}}

.lsx-backdrop{position:fixed;left:0;top:0;width:100%;height:100%;z-index:99990;background:rgba(0,0,0,.38);opacity:0;transition:opacity .18s ease;display:flex;align-items:flex-end;justify-content:center}
.lsx-backdrop.lsx-open{opacity:1}
.lsx-sheet{box-sizing:border-box;width:100%;max-width:520px;max-height:min(80vh,calc(var(--app-scaled-viewport-height,100vh)*.8));display:flex;flex-direction:column;background:var(--lsx-bg,#fff);color:var(--lsx-text,#1a1a1a);border-radius:22px 22px 0 0;padding:6px 8px calc(12px + env(safe-area-inset-bottom,0px));transform:translateY(100%);transition:transform .22s ease;outline:none}
.lsx-open .lsx-sheet{transform:translateY(0)}
.lsx-grab{flex:none;width:36px;height:4px;border-radius:2px;background:var(--lsx-hair,rgba(0,0,0,.12));margin:6px auto 8px;touch-action:none}
.lsx-title{flex:none;font-size:13px;font-weight:600;color:var(--lsx-text-3,#888);padding:2px 12px 8px}
.lsx-list{overflow-y:auto;overscroll-behavior:contain}
.lsx-item{display:flex;align-items:center;gap:14px;width:100%;box-sizing:border-box;padding:12px;border:0;border-radius:12px;background:transparent;color:inherit;font:inherit;font-size:15px;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lsx-item:active{background:var(--lsx-user-bg,#f0f0f0)}
@media (hover:hover){.lsx-item:hover{background:var(--lsx-user-bg,#f0f0f0)}}
.lsx-item[disabled]{opacity:.4;pointer-events:none}
.lsx-ic{flex:none;width:22px;height:22px;display:grid;place-items:center;color:var(--lsx-text-2,#555)}
.lsx-ic svg{width:20px;height:20px}
.lsx-lb{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lsx-div{height:1px;margin:6px 12px;background:var(--lsx-hair,rgba(0,0,0,.1))}
@media (min-width:768px){.lsx-backdrop{align-items:center}.lsx-sheet{border-radius:22px;padding-bottom:12px;transform:translateY(12px);opacity:0;transition:transform .2s ease,opacity .2s ease}.lsx-open .lsx-sheet{transform:none;opacity:1}}
`;

const SETTINGS_CSS = `
.lsx-settings{box-sizing:border-box;padding:4px 2px 12px;color:var(--lumiverse-text,inherit);font-size:14px}
.lsx-settings h4{margin:18px 0 6px;font-size:12px;font-weight:600;opacity:.6;letter-spacing:.02em}
.lsx-settings h4:first-child{margin-top:4px}
.lsx-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;min-height:36px}
.lsx-row > label{flex:1 1 auto}
.lsx-val{font-variant-numeric:tabular-nums;opacity:.6;min-width:46px;text-align:right}
.lsx-range{width:100%;accent-color:currentColor}
.lsx-col{padding:6px 0}
.lsx-col .lsx-row{padding:0 0 2px;min-height:0}
.lsx-switch{appearance:none;-webkit-appearance:none;width:42px;height:24px;border-radius:12px;background:rgba(128,128,128,.35);position:relative;cursor:pointer;flex:none;transition:background .15s;margin:0}
.lsx-switch::after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s}
.lsx-switch:checked{background:#2b2b2b}
.lsx-switch:checked::after{transform:translateX(18px)}
.lsx-color{width:44px;height:30px;padding:0;border:0;background:none;cursor:pointer}
.lsx-btn{padding:8px 14px;border-radius:10px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font:inherit;cursor:pointer}
.lsx-btn + .lsx-btn{margin-left:8px}
.lsx-diag{margin-top:8px;font-size:12.5px;line-height:1.6}
.lsx-diag div{padding:1px 0}
`;

/* ───────────────────────── setup ───────────────────────── */

export function setup(ctx) {
  const root = document.documentElement;
  const disposers = [];
  let state = loadSettings();
  let active = false;
  let removeStyle = null;
  let removeSettingsStyle = null;
  let observer = null;
  let rafId = 0;
  let header = null;
  let headerWrap = null;
  let plusBtn = null;
  let plusWrap = null;
  let sheet = null; // { wrap, backdrop, onKey }
  let info = { name: '', src: '' };
  let drawerTab = null;
  let settingsModal = null;
  let qsWrap = null; // 퀵슬롯 막대 안에 주입한 버튼 묶음(옮겨 온 프로필·반짝이)
  let modelWrap = null; // 막대 오른쪽에 고정되는 모델 선택 버튼
  let qsSig = '';
  let popBackdrop = null;
  let boundTa = null;
  const model = { label: '', key: '', at: 0, busy: false };
  const settingsListeners = new Set(); // 열려 있는 설정 화면 갱신용

  const log = (...a) => console.debug('[chat-ui]', ...a);

  /* ---------- DOM 주입 헬퍼 (문서화된 ctx.dom.inject 우선, 실패 시 직접 삽입) ---------- */
  function mountHtml(target, html, position = 'beforeend') {
    const t = typeof target === 'string' ? document.querySelector(target) : target;
    if (!t) return null;
    try {
      const w = ctx.dom.inject(t, html, position);
      if (w && w.isConnected) return w;
    } catch (e) {
      log('inject fallback', e && e.message);
    }
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    const el = tpl.content.firstElementChild;
    if (!el) return null;
    if (position === 'afterbegin') t.insertBefore(el, t.firstChild);
    else t.appendChild(el);
    return el;
  }
  function unmountHtml(el) {
    if (!el) return;
    try {
      ctx.dom.uninject(el);
    } catch {
      /* ignore */
    }
    if (el.isConnected) el.remove();
  }
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));

  /* ---------- 설정 적용 ---------- */
  function clearApplied() {
    root.removeAttribute('data-lsx');
    ['data-lsx-nowall', 'data-lsx-hidetb', 'data-lsx-avatar', 'data-lsx-meta', 'data-lsx-kb'].forEach((a) => root.removeAttribute(a));
    Object.keys(computeVars(DEFAULTS)).forEach((k) => root.style.removeProperty(k));
    root.style.removeProperty('--lsx-ic-continue');
  }
  function applySettings() {
    if (!active) return;
    const vars = computeVars(state);
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    root.style.setProperty('--lsx-ic-continue', `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>')}")`);
    root.setAttribute('data-lsx', 'on');
    root.setAttribute('data-lsx-nowall', state.hideWallpaper ? '1' : '0');
    root.setAttribute('data-lsx-hidetb', state.hideNativeToolbar ? '1' : '0');
    root.setAttribute('data-lsx-avatar', state.showAvatar ? '1' : '0');
    root.setAttribute('data-lsx-meta', state.showMeta ? '1' : '0');
    scheduleSync();
  }

  /* ---------- 활성/비활성 ---------- */
  function enable() {
    if (active) return;
    active = true;
    try {
      removeStyle = ctx.dom.addStyle(BASE_CSS + UI_CSS);
    } catch (e) {
      log('addStyle failed', e);
    }
    applySettings();
    startObserver();
    scheduleSync();
  }
  function disable() {
    if (!active) return;
    active = false;
    stopObserver();
    closeSheet(true);
    removeHeader();
    removePlus();
    removeQuickslot();
    removePopBackdrop();
    unmark();
    if (removeStyle) {
      try {
        removeStyle();
      } catch {
        /* ignore */
      }
      removeStyle = null;
    }
    clearApplied();
  }
  function update(patch) {
    state = { ...state, ...patch };
    saveSettings(state);
    if (state.enabled) {
      if (!active) enable();
      else applySettings();
    } else if (active) {
      disable();
    }
    settingsListeners.forEach((fn) => fn());
  }

  /* ---------- 감시/동기화 ---------- */
  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(scheduleSync);
    observer.observe(document.body, { childList: true, subtree: true });
  }
  function stopObserver() {
    if (observer) observer.disconnect();
    observer = null;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function scheduleSync() {
    if (!active || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      try {
        sync();
      } catch (e) {
        log('sync error', e);
      }
    });
  }

  function sync() {
    if (!active) return;
    const view = $('[data-component="ChatView"]');
    if (!view) {
      removeHeader();
      removePlus();
      removeQuickslot();
      removePopBackdrop();
      return;
    }
    syncHeader(view);
    syncHeaderInfo(view);
    syncTopToolbar(view);
    syncComposer(view);
    syncQuickslot(view);
    syncPopover(view);
    syncMessageActions(view);
  }

  /* ---------- 헤더 ---------- */
  function removeHeader() {
    if (headerWrap) unmountHtml(headerWrap);
    headerWrap = null;
    header = null;
  }
  function syncHeader(view) {
    if (!state.showHeader) {
      removeHeader();
      return;
    }
    const mount = $('[data-spindle-mount="chat_header_left"]', view);
    const inner = $('[data-lumiverse-surface="chat-column-inner"]', view);
    const host = mount || inner;
    if (!host) return;
    if (header && header.isConnected && view.contains(header)) return;
    removeHeader();
    const html = `
      <div class="lsx-header" data-lsx-header>
        <button type="button" class="lsx-ib" data-lsx-act="back" aria-label="뒤로가기">${ICON.back}</button>
        <div class="lsx-who">
          <span class="lsx-av"><img alt="" hidden></span>
          <span class="lsx-nm"></span>
        </div>
        <button type="button" class="lsx-ib" data-lsx-act="settings" aria-label="채팅 설정">${ICON.gear}</button>
        <button type="button" class="lsx-ib" data-lsx-act="more" aria-label="더보기">${ICON.more}</button>
      </div>`;
    headerWrap = mountHtml(host, html, mount ? 'beforeend' : 'afterbegin');
    header = headerWrap && (headerWrap.matches?.('.lsx-header') ? headerWrap : $('.lsx-header', headerWrap));
    if (!header) {
      headerWrap = null;
      return;
    }
    header.addEventListener('click', onHeaderClick);
    paintHeaderInfo(true);
  }
  function onHeaderClick(e) {
    const btn = e.target.closest('[data-lsx-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-lsx-act');
    if (act === 'back') {
      if (history.length > 1) history.back();
      else location.assign('/');
    } else if (act === 'settings') {
      try {
        ctx.events.emit('open-settings', { view: 'general' });
      } catch (err) {
        log('open-settings failed', err);
      }
    } else if (act === 'more') {
      openMoreSheet();
    }
  }
  function syncHeaderInfo(view) {
    if (!header) return;
    const ais = $$(
      ':is([data-component="BubbleMessage"],[data-component="MinimalMessage"]):not([data-part="user"])',
      view,
    );
    const last = ais[ais.length - 1];
    if (last) {
      const img = $(`${K('avatar')} img`, last) || $('[class*="avatar"] img', last);
      const nameEl = $(NAME, last);
      const name = nameEl ? nameEl.textContent.trim() : '';
      const src = img ? img.currentSrc || img.getAttribute('src') || '' : '';
      if (name) info.name = name;
      if (src) info.src = src;
    }
    paintHeaderInfo(false);
  }
  function paintHeaderInfo(force) {
    if (!header) return;
    const nm = $('.lsx-nm', header);
    const im = $('.lsx-av img', header);
    const name = info.name || document.title || '채팅';
    if (nm && (force || nm.textContent !== name)) nm.textContent = name;
    if (im) {
      if (info.src && (force || im.getAttribute('src') !== info.src)) im.setAttribute('src', info.src);
      im.hidden = !info.src;
    }
  }

  /* ---------- 상단 툴바 / 메시지 버튼 표시 ---------- */
  function syncTopToolbar(view) {
    const tb = $('[data-spindle-mount="chat_top_dock"]', view);
    if (tb && !tb.querySelector('[data-component="MessageList"]') && !tb.hasAttribute('data-lsx-top')) {
      tb.setAttribute('data-lsx-top', '');
    }
  }
  // 메시지 하단 버튼: 복사·수정·삭제만 남기고(나머지는 길게 누르기 메뉴에 있음),
  // 마지막 AI 메시지에는 재생성 버튼을 앞에 붙인다. 순서는 CSS order로 맞춘다.
  const ROLES = [
    ['copy', /lucide-(copy|check)\b/],
    ['edit', /lucide-pencil/],
    ['del', /lucide-trash/],
  ];
  const AI_SEL = ':is([data-component="BubbleMessage"],[data-component="MinimalMessage"]):not([data-part="user"])';
  function regenSource(msg) {
    const comp = $('[data-composer-action="regen"] button:not([disabled])');
    if (comp) return () => comp.click();
    const sw = $('[data-component="SwipeControls"]', msg);
    if (sw) {
      const btns = $$('button', sw);
      const next = btns[btns.length - 1];
      const m = (sw.textContent || '').match(/(\d+)\s*\/\s*(\d+)/);
      if (next && !next.disabled && m && m[1] === m[2]) return () => next.click();
    }
    return null;
  }
  function syncMessageActions(view) {
    const all = $$(MS, view);
    const lastMsg = all[all.length - 1];
    $$(`${MS} svg[class*="lucide-pencil"]`, view).forEach((ic) => {
      const editBtn = ic.closest('button');
      const bar = editBtn && editBtn.parentElement;
      const msg = bar && bar.closest(MS);
      if (!bar || !msg) return;
      if (!bar.hasAttribute('data-lsx-abar')) bar.setAttribute('data-lsx-abar', '');
      Array.from(bar.children).forEach((b) => {
        if (b.tagName !== 'BUTTON' || b.hasAttribute('data-lsx-regen') || b.hasAttribute('data-lvr-act')) return;
        const c = iconClass(b);
        const hit = ROLES.find(([, rx]) => rx.test(c));
        if (hit) {
          if (b.getAttribute('data-lsx-r') !== hit[0]) b.setAttribute('data-lsx-r', hit[0]);
        } else if (b.hasAttribute('data-lsx-r')) {
          b.removeAttribute('data-lsx-r');
        }
      });
      // 재생성: 맨 마지막 메시지가 AI 응답이고(첫 인사 제외) 실제로 재생성할 수 있을 때만
      const isAi = msg.getAttribute('data-part') !== 'user';
      const want = isAi && msg === lastMsg && !!$('[data-component="SwipeControls"]', msg) && !!regenSource(msg);
      let rb = $(':scope > [data-lsx-regen]', bar);
      if (want && !rb) {
        rb = document.createElement('button');
        rb.type = 'button';
        rb.setAttribute('data-lsx-regen', '');
        rb.setAttribute('aria-label', '재생성');
        rb.title = '재생성';
        rb.innerHTML = ICON.regen;
        rb.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const m = rb.closest(MS);
          const run = m && regenSource(m);
          if (run) run();
        });
        bar.insertBefore(rb, bar.firstChild);
      } else if (!want && rb) {
        rb.remove();
      }
    });
  }

  /* ---------- 입력창 ---------- */
  function removePlus() {
    if (plusWrap) unmountHtml(plusWrap);
    plusWrap = null;
    plusBtn = null;
  }
  function findComposerParts(view) {
    const ia = $('[data-component="InputArea"]', view) || $('[data-component="InputArea"]');
    if (!ia) return null;
    const ta = $('textarea[name="chat-message"]', ia) || $('textarea', ia);
    if (!ta) return { ia, ta: null, row: null, bar: null };
    let row = ta.closest(K('inputRow'));
    if (!row) row = ta.parentElement && ta.parentElement.parentElement;
    if (row && (row === ia || !ia.contains(row) || row.querySelector('[data-component]'))) row = null;
    let bar = null;
    const barMount = $('[data-spindle-mount="chat_actions"]', ia);
    if (barMount && barMount.parentElement && barMount.parentElement !== ia) {
      const p = barMount.parentElement;
      // 안전장치: 입력창 본체(textarea)를 품은 요소는 절대 숨기지 않는다
      if (!p.contains(ta)) bar = p;
    }
    return { ia, ta, row, bar };
  }
  function iconClass(btn) {
    const s = $('svg', btn);
    return s ? String(s.getAttribute('class') || '') : '';
  }
  function syncComposer(view) {
    const parts = findComposerParts(view);
    if (!parts || !parts.row) {
      removePlus();
      return;
    }
    const { row, bar } = parts;
    if (!row.hasAttribute('data-lsx-row')) row.setAttribute('data-lsx-row', '');

    const buttons = $$('button', row).filter((b) => !b.hasAttribute('data-lsx-plus') && !b.closest('[data-spindle-mount]') && !b.closest('[data-lsx-plus-wrap]'));
    buttons.forEach((b) => {
      const c = iconClass(b);
      let role = '';
      if (/paperclip/.test(c)) role = 'attach';
      else if (/lucide-mic/.test(c)) role = 'mic';
      if (role && b.getAttribute('data-lsx-role') !== role) b.setAttribute('data-lsx-role', role);
    });
    const tail = buttons.filter((b) => !b.hasAttribute('data-lsx-role'));
    const send = tail[tail.length - 1] || $('[data-lsx-role="send"]', row);
    if (send && send.getAttribute('data-lsx-role') !== 'send') {
      $$('[data-lsx-role="send"]', row).forEach((o) => o !== send && o.removeAttribute('data-lsx-role'));
      send.setAttribute('data-lsx-role', 'send');
    }

    if (send) paintSendMode(view, parts.ia, row, send);
    if (parts.ta && boundTa !== parts.ta) {
      boundTa = parts.ta;
      parts.ta.addEventListener('input', scheduleSync);
    }
    if (!plusBtn || !plusBtn.isConnected || !row.contains(plusBtn)) {
      removePlus();
      const html = `<span data-lsx-plus-wrap style="display:contents"><button type="button" class="lsx-plus" data-lsx-plus aria-label="추가 기능">${ICON.plus}</button></span>`;
      plusWrap = mountHtml(row, html, 'afterbegin');
      plusBtn = plusWrap ? $('[data-lsx-plus]', row) : null;
      if (plusBtn) plusBtn.addEventListener('click', onPlusClick);
    }
  }
  // 전송 / 이어서 생성 / 생성 중지 전환
  function paintSendMode(view, ia, row, send) {
    let mode = 'send';
    if (/sendBtnStop/.test(String(send.className))) mode = 'stop';
    else {
      const ta = $('textarea', row);
      const empty = !ta || !ta.value.trim();
      const msgs = $$(MS, view);
      const last = msgs[msgs.length - 1];
      const lastIsAi = !!last && last.getAttribute('data-part') !== 'user';
      const cont = $('[data-composer-action="continue"] button:not([disabled])', ia);
      if (empty && lastIsAi && cont) mode = 'continue';
    }
    if (send.getAttribute('data-lsx-mode') !== mode) send.setAttribute('data-lsx-mode', mode);
    if (!send.hasAttribute('data-lsx-bound')) {
      send.setAttribute('data-lsx-bound', '');
      send.addEventListener('click', (e) => {
        if (send.getAttribute('data-lsx-mode') !== 'continue') return;
        const c = $('[data-composer-action="continue"] button:not([disabled])');
        if (!c) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        c.click();
      });
    }
  }

  /* ---------- 퀵슬롯: 옮겨 온 버튼 + 모델 선택 ---------- */
  function removeQuickslot() {
    if (qsWrap) unmountHtml(qsWrap);
    if (modelWrap) unmountHtml(modelWrap);
    qsWrap = null;
    modelWrap = null;
    qsSig = '';
    const iaEl = $('[data-component="InputArea"]');
    if (iaEl) ['--lsx-mw', '--lsx-qtop'].forEach((v) => iaEl.style.removeProperty(v));
    $$('[data-lsx-moved]').forEach((el) => el.removeAttribute('data-lsx-moved'));
  }
  // 화면 오른쪽 가장자리에 있던 프로필·반짝이(패널) 버튼을 찾는다.
  function collectMoved() {
    const out = [];
    const qt = $('[data-component="QuickToolbar"]');
    if (qt) {
      const prof = $('button[data-toolbar-action="profile"]', qt);
      if (prof) out.push({ key: 'profile', el: prof, label: '프로필' });
      $$('button[data-toolbar-action]', qt).forEach((b) => {
        if (b === prof) return;
        if (/sparkle/i.test(iconClass(b))) out.push({ key: `sp:${b.getAttribute('data-toolbar-action')}`, el: b, label: b.getAttribute('aria-label') || '반짝이' });
      });
    }
    const tab = $(K('drawerTab'));
    if (tab) out.push({ key: 'drawer', el: tab, label: '패널 열기' });
    return out;
  }
  function shortModel(m) {
    let t = String(m || '').trim();
    if (t.includes('/')) t = t.split('/').pop();
    return t.length > 26 ? `${t.slice(0, 25)}…` : t;
  }
  function paintModel() {
    const n = modelWrap && $('.lsx-model-name', modelWrap);
    if (n && n.textContent !== (model.label || '모델')) n.textContent = model.label || '모델';
    measureModel();
  }
  async function refreshModel(force) {
    if (model.busy || (!force && Date.now() - model.at < 2500)) return;
    model.busy = true;
    try {
      const opt = { credentials: 'same-origin', headers: { Accept: 'application/json' } };
      const [a, l] = await Promise.all([
        fetch('/api/v1/settings/activeProfileId', opt).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/connections?limit=200', opt).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      let pid = a && a.value;
      if (typeof pid === 'string') {
        try {
          pid = JSON.parse(pid);
        } catch {
          /* 그대로 사용 */
        }
      }
      const list = (l && (l.data || l)) || [];
      const prof = Array.isArray(list) ? list.find((x) => x.id === pid) || list.find((x) => x.is_default) : null;
      if (prof) {
        model.label = shortModel(prof.model || prof.name);
        model.at = Date.now();
        paintModel();
      }
    } catch (e) {
      log('model refresh failed', e && e.message);
    } finally {
      model.busy = false;
      model.at = Date.now();
    }
  }
  // 모델 버튼 폭만큼 막대 오른쪽을 비워 아이콘이 겹치지 않게 하고, 막대 높이 위치를 따라간다.
  function measureModel() {
    const ia = $('[data-component="InputArea"]');
    const btn = modelWrap && $('.lsx-model', modelWrap);
    const bar = ia && $(K('actionBar'), ia);
    if (!ia || !btn || !bar) return;
    const w = Math.ceil(btn.getBoundingClientRect().width) + 8;
    if (ia.style.getPropertyValue('--lsx-mw') !== `${w}px`) ia.style.setProperty('--lsx-mw', `${w}px`);
    const top = `${bar.offsetTop + Math.max(0, Math.round((bar.offsetHeight - 32) / 2))}px`;
    if (ia.style.getPropertyValue('--lsx-qtop') !== top) ia.style.setProperty('--lsx-qtop', top);
  }
  function openModelPicker() {
    const ia = $('[data-component="InputArea"]');
    const conn = ia && ($('[data-composer-action="connections"] button', ia) || $('[data-lumiverse-connections-launcher]', ia));
    if (conn && !conn.disabled) {
      conn.click();
      return;
    }
    openSheet({
      title: '연결 · 모델 선택',
      items: [
        { label: '퀵슬롯에서 "연결" 버튼이 꺼져 있어요', disabled: true },
        { icon: ICON.sliders, label: '+ 메뉴 → 퀵슬롯 편집에서 켜 주세요', disabled: true },
      ],
    });
  }
  // * 와 " 를 한 쌍으로 넣고 커서를 가운데에 둔다 (글자를 선택했다면 그 글자를 감싼다)
  function wrapInput(ia, open, close) {
    const ta = $('textarea', ia);
    if (!ta) return;
    const a = ta.selectionStart ?? ta.value.length;
    const b = ta.selectionEnd ?? a;
    const v = ta.value;
    const next = v.slice(0, a) + open + v.slice(a, b) + close + v.slice(b);
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, next);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    const pos = a === b ? a + open.length : b + open.length + close.length;
    try {
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(pos, pos);
    } catch (e) {}
  }
  function makeFmtButtons(ia) {
    const g = document.createElement('span');
    g.className = 'lsx-fmt';
    g.setAttribute('data-lsx-fmt', '');
    [['*', '*', '*', '기울임 · 지문 *  *'], ['"', '"', '"', '따옴표 "  "']].forEach(([ch, o, c, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = ch;
      b.setAttribute('aria-label', label);
      b.title = label;
      // 누르는 순간 입력창이 포커스를 잃어 키보드가 내려가는 걸 막는다
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        wrapInput(ia, o, c);
      });
      g.appendChild(b);
    });
    return g;
  }
  function syncQuickslot(view) {
    const ia = $('[data-component="InputArea"]', view);
    const mount = ia && $('[data-spindle-mount="chat_actions"]', ia);
    if (!ia || !mount) {
      removeQuickslot();
      return;
    }
    const moved = collectMoved();
    moved.forEach((m) => {
      if (!m.el.hasAttribute('data-lsx-moved')) m.el.setAttribute('data-lsx-moved', '');
    });
    const sig = moved.map((m) => m.key).join('|');
    if (!qsWrap || !qsWrap.isConnected || !ia.contains(qsWrap) || sig !== qsSig) {
      if (qsWrap) unmountHtml(qsWrap);
      qsSig = sig;
      qsWrap = mountHtml(mount, '<span class="lsx-qwrap" data-lsx-qs></span>', 'beforeend');
      const holder = qsWrap && (qsWrap.matches?.('.lsx-qwrap') ? qsWrap : $('.lsx-qwrap', qsWrap));
      if (holder) {
        holder.appendChild(makeFmtButtons(ia));
        moved.forEach((m) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lsx-qs';
          b.setAttribute('aria-label', m.label);
          b.title = m.label;
          const img = $('img', m.el);
          const svgEl = $('svg', m.el);
          if (img && m.key === 'profile' && img.getAttribute('src')) {
            const im = document.createElement('img');
            im.alt = '';
            im.src = img.getAttribute('src');
            b.appendChild(im);
          } else if (svgEl) b.innerHTML = svgEl.outerHTML;
          else b.innerHTML = ICON.dot;
          b.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const fresh = collectMoved().find((x) => x.key === m.key);
            if (fresh && !fresh.el.disabled) fresh.el.click();
          });
          holder.appendChild(b);
        });
      }
    }
    if (!modelWrap || !modelWrap.isConnected || !ia.contains(modelWrap)) {
      if (modelWrap) unmountHtml(modelWrap);
      const above = $('[data-spindle-mount="chat_composer_above"]', ia);
      modelWrap = mountHtml(above || ia, `<span class="lsx-qwrap" data-lsx-qs><button type="button" class="lsx-model" data-lsx-model aria-label="연결 · 모델 선택"><span class="lsx-model-name"></span>${ICON.swap}</button></span>`, above ? 'beforeend' : 'afterbegin');
      const mb = modelWrap && $('[data-lsx-model]', modelWrap);
      if (mb) mb.addEventListener('click', openModelPicker);
      paintModel();
    } else {
      measureModel();
    }
    // 연결(모델)이 바뀌면 표시 이름을 갱신
    const conn = $('[data-composer-action="connections"] button, [data-lumiverse-connections-launcher]', ia);
    const key = conn ? `${conn.getAttribute('title') || ''}|${conn.getAttribute('aria-label') || ''}` : '';
    if (key !== model.key || !model.at) {
      model.key = key;
      refreshModel(true);
    }
  }

  /* ---------- 퀵슬롯 메뉴가 열려 있으면 바깥 터치로 닫기 ---------- */
  function removePopBackdrop() {
    if (popBackdrop) unmountHtml(popBackdrop);
    popBackdrop = null;
  }
  function syncPopover(view) {
    const open = $(`[data-component="InputArea"] ${K('popoverSlotOpen')} ${K('popover')}`, view);
    if (!open) {
      if (popBackdrop) {
        removePopBackdrop();
        refreshModel(true);
      }
      return;
    }
    if (popBackdrop && popBackdrop.isConnected) return;
    const iaEl = $('[data-component="InputArea"]', view);
    if (!iaEl) return;
    popBackdrop = mountHtml(iaEl, '<div class="lsx-pop-backdrop" data-lsx-pop></div>', 'afterbegin');
    if (popBackdrop) {
      popBackdrop.addEventListener('click', () => {
        const ia = $('[data-component="InputArea"]');
        const act = ia && $(`${K('actionBar')} ${K('actionBtnActive')}`, ia);
        if (act) act.click();
        else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        removePopBackdrop();
      });
    }
  }

  function onPlusClick(e) {
    e.preventDefault();
    e.stopPropagation();
    const view = $('[data-component="ChatView"]');
    const parts = view && findComposerParts(view);
    const items = [];
    const seen = new Set();
    const push = (btn, fallbackLabel) => {
      if (!btn || seen.has(btn)) return;
      seen.add(btn);
      items.push(proxyItem(btn, fallbackLabel));
    };
    if (parts && parts.row) {
      push($('[data-lsx-role="attach"]', parts.row), '파일 첨부');
      push($('[data-lsx-role="mic"]', parts.row), '음성 입력');
    }
    if (parts && parts.ia) push($('button[aria-label="Customize composer"]', parts.ia), '퀵슬롯 편집');
    if (!items.length) items.push({ label: '사용할 수 있는 추가 기능이 없습니다', disabled: true });
    openSheet({ title: '추가 기능', items });
  }

  /* ---------- 바텀 시트 ---------- */
  function proxyItem(btn, fallbackLabel) {
    const label = (btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.textContent || '').trim() || fallbackLabel || '기능';
    const s = $('svg', btn);
    return {
      icon: s ? s.outerHTML : ICON.dot,
      label,
      disabled: btn.disabled === true,
      onClick: () => {
        // 시트를 먼저 닫고, 원래 버튼을 그대로 눌러 준다(원래 동작·팝오버 유지)
        setTimeout(() => {
          try {
            if (btn.isConnected) btn.click();
          } catch (err) {
            log('proxy click failed', err);
          }
        }, 30);
      },
    };
  }
  function openMoreSheet() {
    const items = [];
    const seen = new Set();
    $$('[data-spindle-mount="chat_top_dock"] button').forEach((b) => {
      if (seen.has(b)) return;
      seen.add(b);
      items.push(proxyItem(b, '기능'));
    });
    const aiSw = $$(`${AI_SEL} [data-component="SwipeControls"]`);
    const sw = aiSw[aiSw.length - 1];
    if (sw) {
      const btns = $$('button', sw);
      const m = (sw.textContent || '').match(/(\d+)\s*\/\s*(\d+)/);
      const cur = m ? Number(m[1]) : 0;
      const tot = m ? Number(m[2]) : 0;
      const tag = m ? ` (${cur}/${tot})` : '';
      const prev = btns[0];
      const next = btns[btns.length - 1];
      if (items.length) items.push({ divider: true });
      items.push({ icon: ICON.prev, label: `이전 응답 보기${tag}`, disabled: !prev || prev.disabled, onClick: () => setTimeout(() => prev && prev.click(), 30) });
      // 마지막 응답에서 '다음'은 새 응답 생성이 되므로 막아 둔다(재생성은 아래 버튼으로)
      items.push({ icon: ICON.next, label: `다음 응답 보기${tag}`, disabled: !next || next.disabled || (m && cur >= tot), onClick: () => setTimeout(() => next && next.click(), 30) });
    }
    if (items.length) items.push({ divider: true });
    items.push({ icon: ICON.sliders, label: '채팅 UI 설정', onClick: () => setTimeout(openSettingsModal, 30) });
    items.push({ icon: ICON.gear, label: 'Lumiverse 설정', onClick: () => setTimeout(() => { try { ctx.events.emit('open-settings', { view: 'general' }); } catch { /* ignore */ } }, 30) });
    openSheet({ title: '더보기', items });
  }
  function closeSheet(immediate) {
    if (!sheet) return;
    const s = sheet;
    sheet = null;
    document.removeEventListener('keydown', s.onKey, true);
    const done = () => unmountHtml(s.wrap);
    if (immediate || !s.backdrop) return done();
    s.backdrop.classList.remove('lsx-open');
    setTimeout(done, 220);
  }
  function openSheet({ title, items }) {
    closeSheet(true);
    const html = `
      <div class="lsx-backdrop" data-lsx-sheet>
        <div class="lsx-sheet" role="dialog" aria-modal="true" tabindex="-1">
          <div class="lsx-grab"></div>
          <div class="lsx-title"></div>
          <div class="lsx-list"></div>
        </div>
      </div>`;
    const wrap = mountHtml(document.body, html, 'beforeend');
    if (!wrap) return;
    const backdrop = wrap.matches?.('.lsx-backdrop') ? wrap : $('.lsx-backdrop', wrap);
    const panel = $('.lsx-sheet', backdrop);
    $('.lsx-title', backdrop).textContent = title || '';
    const list = $('.lsx-list', backdrop);
    items.forEach((it) => {
      if (it.divider) {
        const d = document.createElement('div');
        d.className = 'lsx-div';
        list.appendChild(d);
        return;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lsx-item';
      if (it.disabled) b.disabled = true;
      const ic = document.createElement('span');
      ic.className = 'lsx-ic';
      if (it.icon && String(it.icon).trim().startsWith('<svg')) ic.innerHTML = it.icon;
      const lb = document.createElement('span');
      lb.className = 'lsx-lb';
      lb.textContent = it.label;
      b.append(ic, lb);
      b.addEventListener('click', () => {
        closeSheet(true);
        if (it.onClick) it.onClick();
      });
      list.appendChild(b);
    });
    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        closeSheet(false);
      }
    };
    document.addEventListener('keydown', onKey, true);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeSheet(false);
    });
    // 아래로 끌어서 닫기
    const grab = $('.lsx-grab', backdrop);
    let startY = null;
    grab.addEventListener('pointerdown', (ev) => {
      startY = ev.clientY;
      grab.setPointerCapture?.(ev.pointerId);
    });
    grab.addEventListener('pointermove', (ev) => {
      if (startY == null) return;
      const dy = Math.max(0, ev.clientY - startY);
      panel.style.transition = 'none';
      panel.style.transform = `translateY(${dy}px)`;
    });
    const endDrag = (ev) => {
      if (startY == null) return;
      const dy = ev.clientY - startY;
      startY = null;
      panel.style.transition = '';
      panel.style.transform = '';
      if (dy > 70) closeSheet(false);
    };
    grab.addEventListener('pointerup', endDrag);
    grab.addEventListener('pointercancel', endDrag);

    sheet = { wrap, backdrop, onKey };
    requestAnimationFrame(() => {
      backdrop.classList.add('lsx-open');
      panel.focus({ preventScroll: true });
    });
  }

  /* ---------- 원복 ---------- */
  function unmark() {
    $$('[data-lsx-regen]').forEach((el) => el.remove());
    const attrs = ['data-lsx-row', 'data-lsx-bar', 'data-lsx-top', 'data-lsx-role', 'data-lsx-seen', 'data-lsx-hide', 'data-lsx-abar', 'data-lsx-r', 'data-lsx-mode', 'data-lsx-bound', 'data-lsx-moved'];
    $$(attrs.map((a) => `[${a}]`).join(',')).forEach((el) => attrs.forEach((a) => el.removeAttribute(a)));
    if (boundTa) {
      boundTa.removeEventListener('input', scheduleSync);
      boundTa = null;
    }
  }

  /* ───────────────────────── 설정 화면 ───────────────────────── */

  function diagnose() {
    const out = [];
    const add = (ok, label, detail = '') => out.push({ ok, label, detail });
    const view = $('[data-component="ChatView"]');
    add(!!view, '채팅 화면(ChatView) 감지', view ? '' : '채팅방을 연 상태에서 다시 확인하세요');
    if (!view) return out;
    add(!!$('[data-component="MessageList"]', view), '메시지 목록 감지');
    const msgs = $$(':is([data-component="BubbleMessage"],[data-component="MinimalMessage"])', view);
    const mode = msgs[0] ? msgs[0].getAttribute('data-component') : '';
    add(msgs.length > 0, '메시지 감지', msgs.length ? `${msgs.length}개 · ${mode === 'BubbleMessage' ? '버블' : '미니멀'} 모드` : '메시지가 화면에 없음');
    if (msgs[0]) add(!!$(`${BUBBLE} > ${HEADER}`, msgs[0]), '메시지 내부 클래스 훅(말풍선/헤더)', '실패 시 일부 디자인만 기본 모양으로 남음');
    add(!!header && header.isConnected, '상단 헤더 삽입');
    const parts = findComposerParts(view);
    add(!!(parts && parts.ta), '입력창 감지');
    add(!!(parts && parts.row), '입력창 줄(row) 감지');
    add(!!(parts && parts.row && $('[data-lsx-role="send"]', parts.row)), '전송 버튼 감지');
    add(!!(parts && parts.bar), '퀵슬롯 막대 감지', '실패해도 입력은 정상');
    add(!!modelWrap && modelWrap.isConnected, '모델 선택 버튼 삽입', model.label ? `현재: ${model.label}` : '모델명을 아직 못 읽음');
    add(!!$('[data-lsx-abar]', view) || !msgs.length, '메시지 하단 버튼 정리');
    return out;
  }

  function renderSettings(rootEl) {
    rootEl.textContent = '';
    rootEl.classList.add('lsx-settings');
    const mk = (tag, attrs = {}, text) => {
      const el = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      if (text != null) el.textContent = text;
      return el;
    };
    const h = (t) => rootEl.appendChild(mk('h4', {}, t));

    const switchRow = (key, label) => {
      const row = mk('div', { class: 'lsx-row' });
      const lab = mk('label', {}, label);
      const inp = mk('input', { type: 'checkbox', class: 'lsx-switch' });
      inp.checked = !!state[key];
      inp.addEventListener('change', () => update({ [key]: inp.checked }));
      lab.addEventListener('click', () => inp.click());
      row.append(lab, inp);
      rootEl.appendChild(row);
      return () => (inp.checked = !!state[key]);
    };
    const rangeRow = (key, label, min, max, step, fmt) => {
      const col = mk('div', { class: 'lsx-col' });
      const top = mk('div', { class: 'lsx-row' });
      const lab = mk('label', {}, label);
      const val = mk('span', { class: 'lsx-val' }, fmt(state[key]));
      top.append(lab, val);
      const inp = mk('input', { type: 'range', class: 'lsx-range', min: String(min), max: String(max), step: String(step) });
      inp.value = String(state[key]);
      inp.addEventListener('input', () => {
        const v = Number(inp.value);
        val.textContent = fmt(v);
        update({ [key]: v });
      });
      col.append(top, inp);
      rootEl.appendChild(col);
      return () => {
        inp.value = String(state[key]);
        val.textContent = fmt(state[key]);
      };
    };
    const colorRow = (key, label, withAuto) => {
      const row = mk('div', { class: 'lsx-row' });
      row.appendChild(mk('label', {}, label));
      const right = mk('span', {});
      const inp = mk('input', { type: 'color', class: 'lsx-color' });
      const cur = () => state[key] || (key === 'userBg' ? rgbToHex(computeVars(state)['--lsx-user-bg']) : '#000000');
      inp.value = cur();
      inp.addEventListener('input', () => update({ [key]: inp.value }));
      right.appendChild(inp);
      if (withAuto) {
        const auto = mk('button', { type: 'button', class: 'lsx-btn' }, '자동');
        auto.addEventListener('click', () => {
          update({ [key]: '' });
          inp.value = cur();
        });
        right.appendChild(auto);
      }
      row.appendChild(right);
      rootEl.appendChild(row);
      return () => (inp.value = cur());
    };

    const refreshers = [];
    h('확장 프로그램');
    refreshers.push(switchRow('enabled', '채팅 UI 개편 사용'));

    h('글자와 간격');
    refreshers.push(rangeRow('fontSize', '글자 크기', 11, 22, 0.5, (v) => `${v}px`));
    refreshers.push(rangeRow('lineHeight', '줄 간격', 1.3, 2.2, 0.05, (v) => Number(v).toFixed(2)));
    refreshers.push(rangeRow('gap', '메시지 간격', 8, 64, 2, (v) => `${v}px`));
    refreshers.push(rangeRow('padX', '좌우 여백', 0, 40, 2, (v) => `${v}px`));
    refreshers.push(rangeRow('width', '본문 너비', 520, 1200, 10, (v) => `${v}px`));

    h('색상');
    refreshers.push(colorRow('bg', '배경색'));
    refreshers.push(colorRow('accent', '강조색 (전송 버튼)'));
    refreshers.push(colorRow('userBg', '내 말풍선 색', true));

    h('표시');
    refreshers.push(switchRow('showHeader', '상단 헤더'));
    refreshers.push(switchRow('showAvatar', '프로필 이미지'));
    refreshers.push(switchRow('showMeta', '메시지 정보 (번호·시간·토큰)'));
    refreshers.push(switchRow('hideWallpaper', '배경 이미지 숨기기'));
    refreshers.push(switchRow('hideNativeToolbar', '기본 상단 툴바 숨기기 (더보기로 이동)'));

    const actions = mk('div', { class: 'lsx-row', style: 'justify-content:flex-start;padding-top:14px' });
    const reset = mk('button', { type: 'button', class: 'lsx-btn' }, '기본값 복원');
    reset.addEventListener('click', () => update({ ...DEFAULTS }));
    const diagBtn = mk('button', { type: 'button', class: 'lsx-btn' }, '화면 진단');
    actions.append(reset, diagBtn);
    rootEl.appendChild(actions);
    const diagBox = mk('div', { class: 'lsx-diag' });
    rootEl.appendChild(diagBox);
    diagBtn.addEventListener('click', () => {
      diagBox.textContent = '';
      diagnose().forEach((d) => {
        const line = mk('div', {}, `${d.ok ? '✅' : '⚠️'} ${d.label}${d.detail ? ` — ${d.detail}` : ''}`);
        diagBox.appendChild(line);
      });
    });

    const refresh = () => refreshers.forEach((fn) => fn());
    settingsListeners.add(refresh);
    return () => settingsListeners.delete(refresh);
  }

  function rgbToHex(str) {
    const m = String(str).match(/(\d+)\D+(\d+)\D+(\d+)/);
    if (!m) return '#f0f0f0';
    return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  }

  function openSettingsModal() {
    try {
      if (settingsModal) settingsModal.dismiss();
    } catch {
      /* ignore */
    }
    try {
      const modal = ctx.ui.showModal({ title: '채팅 UI 설정', width: 420, maxHeight: 640 });
      const off = renderSettings(modal.root);
      modal.onDismiss(() => {
        off();
        if (settingsModal === modal) settingsModal = null;
      });
      settingsModal = modal;
    } catch (e) {
      log('showModal failed', e);
    }
  }

  /* ───────────────────────── 시작 ───────────────────────── */

  try {
    removeSettingsStyle = ctx.dom.addStyle(SETTINGS_CSS);
  } catch {
    /* ignore */
  }

  try {
    drawerTab = ctx.ui.registerDrawerTab({
      id: 'chat-ui-refresh',
      title: '채팅 UI',
      shortName: '채팅 UI',
      description: '채팅 화면의 글자·간격·색상·표시 설정',
      keywords: ['채팅', 'ui', '테마', '글자 크기', '말풍선', 'chat'],
      iconSvg: ICON.sliders,
    });
    const off = renderSettings(drawerTab.root);
    disposers.push(off);
  } catch (e) {
    log('drawer tab unavailable', e && e.message);
  }

  try {
    const un = ctx.ui.events.onKeyboardChange((s) => {
      if (s.visible) root.setAttribute('data-lsx-kb', '1');
      else root.removeAttribute('data-lsx-kb');
    });
    if (typeof un === 'function') disposers.push(un);
  } catch {
    /* 키보드 이벤트 없는 환경 */
  }

  try {
    if (ctx.composer && (ctx.host?.capabilities?.['composer-v1'] ?? 0) >= 1) {
      let lastChat = null;
      const un = ctx.composer.onChange((st) => {
        if (st.chatId !== lastChat) {
          lastChat = st.chatId;
          info = { name: '', src: '' }; // 채팅방이 바뀌면 헤더 정보 초기화
          scheduleSync();
        }
      });
      if (typeof un === 'function') disposers.push(un);
    }
  } catch {
    /* ignore */
  }

  if (state.enabled) enable();

  /* ───────────────────────── 정리(비활성화/제거) ───────────────────────── */
  return () => {
    disable();
    disposers.splice(0).forEach((fn) => {
      try {
        fn();
      } catch {
        /* ignore */
      }
    });
    settingsListeners.clear();
    try {
      if (settingsModal) settingsModal.dismiss();
    } catch {
      /* ignore */
    }
    try {
      if (drawerTab) drawerTab.destroy();
    } catch {
      /* ignore */
    }
    if (removeSettingsStyle) {
      try {
        removeSettingsStyle();
      } catch {
        /* ignore */
      }
    }
    try {
      ctx.dom.cleanup();
    } catch {
      /* ignore */
    }
  };
}

// 테스트용(호스트는 사용하지 않음)
export const __test = { computeVars, hexToRgb, luminance, DEFAULTS, BASE_CSS, UI_CSS };
