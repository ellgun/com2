// 사이트 페이지 생성기: node build/build.mjs
// days.json을 바탕으로 메인 페이지(index.html)와 일차별 메뉴 페이지(dayN/index.html)를 만든다.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const days = JSON.parse(fs.readFileSync(path.join(root, 'build', 'days.json'), 'utf8'));

const SUBJECTS = {
  pc: { name: '1과목 컴퓨터 일반', short: '컴퓨터 일반' },
  xl: { name: '2과목 스프레드시트 일반', short: '스프레드시트 일반' },
};

// 모의고사 묶음: 과목별(pc, xl) + 두 과목을 함께 푸는 실전 모의고사(full)
const GROUPS = {
  pc: { ...SUBJECTS.pc, desc: '1과목 컴퓨터 일반 — 기출 모의고사(CBT)와 일차별 학습' },
  xl: { ...SUBJECTS.xl, desc: '2과목 스프레드시트 일반 — 기출 모의고사(CBT)와 일차별 학습' },
  full: { name: '실전 모의고사', short: '실전 모의고사', desc: '1과목 + 2과목 40문제를 실제 시험처럼 40분 동안 풀어 봅니다.' },
};

// 과목별 기출 모의고사(CBT): build/exams/<과목>-<회차>.json
const examDir = path.join(root, 'build', 'exams');
const exams = fs.existsSync(examDir)
  ? fs.readdirSync(examDir).filter(f => f.endsWith('.json'))
      .map(f => ({ id: f.replace(/\.json$/, ''), ...JSON.parse(fs.readFileSync(path.join(examDir, f), 'utf8')) }))
      .sort((a, b) => a.round - b.round)
  : [];

// 사이트 잠금: 모든 페이지의 본문(<main>)을 암호로 AES-GCM 암호화한다.
// 암호는 파일에 적지 않고 빌드할 때 환경 변수 COM2_PASSWORD로만 받는다. 솔트·반복 횟수는 build/lock.json.
import crypto from 'crypto';
const lockCfgFile = path.join(root, 'build', 'lock.json');
const lockCfg = fs.existsSync(lockCfgFile) ? JSON.parse(fs.readFileSync(lockCfgFile, 'utf8')) : null;
let lockKey = null;
if (lockCfg) {
  const pw = process.env.COM2_PASSWORD;
  if (!pw) { console.error('사이트 잠금이 켜져 있습니다. COM2_PASSWORD 환경 변수로 암호를 넣고 다시 실행하세요.'); process.exit(1); }
  lockKey = crypto.pbkdf2Sync(pw, Buffer.from(lockCfg.salt, 'base64'), lockCfg.iterations, 32, 'sha256');
  // 이미 공개된 페이지와 같은 암호인지 확인용 값 (암호 자체는 남지 않음)
  const check = crypto.createHash('sha256').update(lockKey).digest('base64');
  if (lockCfg.check && lockCfg.check !== check) { console.error('암호가 기존 사이트 암호와 다릅니다. 암호를 바꾸려면 build/lock.json의 check 값을 지우고 다시 실행하세요.'); process.exit(1); }
  if (!lockCfg.check) { lockCfg.check = check; fs.writeFileSync(lockCfgFile, JSON.stringify(lockCfg, null, 2) + '\n'); }
}
function lockMain(html, base) {
  if (!lockKey) return html;
  return html.replace(/<main class="wrap">\n([\s\S]*)\n<\/main>/, (_, body) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', lockKey, iv);
    const ct = Buffer.concat([c.update(body, 'utf8'), c.final(), c.getAuthTag()]);
    const payload = JSON.stringify({ salt: lockCfg.salt, iter: lockCfg.iterations, iv: iv.toString('base64'), ct: ct.toString('base64') });
    return `<main class="wrap">
<form class="lock-gate" id="lock-gate" hidden>
  <h1>🔒 암호를 입력하세요</h1>
  <p>이 사이트는 암호를 아는 사람만 볼 수 있습니다. 한 번 입력하면 이 기기에서는 다시 묻지 않습니다.</p>
  <div class="row"><input type="password" id="lock-pw" inputmode="numeric" autocomplete="current-password" aria-label="암호" required><button class="btn" type="submit">열기</button></div>
  <p class="lock-msg" id="lock-msg" role="alert"></p>
</form>
<script id="locked" type="application/json">${payload}</script>
<script src="${base}assets/lock.js"></script>
</main>`;
  }).replace('</head>', '<meta name="robots" content="noindex, nofollow">\n</head>');
}

// 균쌤 강의 노트: build/gyun/lecN.json
const gyunDir = path.join(root, 'build', 'gyun');
const lectures = fs.existsSync(gyunDir)
  ? fs.readdirSync(gyunDir).filter(f => /^lec\d+\.json$/.test(f))
      .map(f => JSON.parse(fs.readFileSync(path.join(gyunDir, f), 'utf8')))
      .sort((a, b) => a.no - b.no)
  : [];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 가운뎃점(·) 뒤에서 줄이 바뀔 수 있게 한다 (띄어쓰기 없는 긴 함수 목록이 칸 밖으로 나가지 않도록).
const wbr = s => s.replace(/·(?=\S)/g, '·<wbr>');

function page({ title, base, crumbs, body }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<link rel="stylesheet" href="${base}assets/style.css">
</head>
<body>
<header class="site-head"><div class="wrap">
  <a class="brand" href="${base}index.html">컴활2급</a>
  ${crumbs ? `<span class="crumbs">${crumbs}</span>` : ''}
</div></header>
<main class="wrap">
${body}
</main>
<footer class="site-foot"><div class="wrap">컴퓨터활용능력 2급 필기 10일 합격 챌린지 강의를 바탕으로 정리한 개인 학습 자료입니다. 시험 범위와 세부 내용은 교재와 기출문제로 함께 확인하세요.${lockCfg ? ' <button class="linkish" id="lock-now" type="button">이 기기에서 잠그기</button>' : ''}</div></footer>
</body>
</html>
`;
}

function write(rel, html) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const base = '../'.repeat(rel.split('/').length - 1);
  fs.writeFileSync(file, lockMain(html, base), 'utf8');
  console.log('wrote', rel);
}

// 메인 페이지
let sections = '';
for (const [key, s] of Object.entries(SUBJECTS)) {
  const list = days.filter(d => d.subject === key);
  if (!list.length) continue;
  const hasExam = exams.some(x => x.subject === key);
  sections += `<div class="subject"><h2>${s.name}</h2><span>${list.length}일</span>${hasExam ? `<a class="more" href="${key}/index.html">기출 모의고사 →</a>` : ''}</div>
<div class="days">
${list.map(d => `  <a class="day-card ${key}" href="day${d.day}/index.html">
    <span class="num">${d.day}일차</span>
    <h3>${esc(d.title)}</h3>
    <p>${esc(d.topics)}</p>
  </a>`).join('\n')}
</div>
`;
}

const fullExams = exams.filter(x => x.subject === 'full');
const fullSection = fullExams.length ? `<div class="subject"><h2>실전 모의고사</h2><span>1·2과목 ${fullExams.length}회</span><a class="more" href="full/index.html">전체 보기 →</a></div>
<div class="exam-list">
${fullExams.map(x => `  <a class="exam-item" href="full/exam-${x.round}.html">
    <div><strong>${esc(x.title)}</strong><span>${x.questions.length}문제 · ${x.minutes}분 · 자동 채점</span></div>
    <span class="btn">풀기</span>
  </a>`).join('\n')}
</div>
` : '';

// 강의 번호 표시: label(예: '총정리')이 있으면 그것을, 없으면 'N강'
const lecName = l => l.label || `${l.no}강`;
const lecCount = lectures.filter(l => !l.label && l.subject === 'pc').length;
const pcExtra = lectures.some(l => l.label && l.subject === 'pc');
const xlLecs = lectures.filter(l => l.subject === 'xl');
const mmss = t => t >= 3600
  ? `${Math.floor(t / 3600)}:${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
  : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
// 메인 화면에는 '균쌤 강의' 입구 하나만 두고, 강의 목록은 gyun/index.html에서 고른다.
const gyunSection = lectures.length ? `<div class="subject"><h2>균쌤 강의</h2><span>${lecCount}강${pcExtra ? ' + 총정리' : ''}${xlLecs.length ? ` + 2과목 ${xlLecs.length}강` : ''}</span></div>
<div class="exam-list">
  <a class="exam-item gyun-entry" href="gyun/index.html">
    <div><strong>균쌤 강의 보러 가기</strong><span>1과목 ${lecCount > 2 ? `1~${lecCount}강` : lectures.map(lecName).join(' · ')}${pcExtra ? ' + 전체 요약' : ''}${xlLecs.length ? ` · 2과목 ${xlLecs.length > 2 ? `1~${xlLecs.length}강` : xlLecs.map(lecName).join(' · ')}` : ''} · 강의 영상 · 핵심 요약 · 강의 속 문제</span></div>
    <span class="btn">들어가기</span>
  </a>
</div>
` : '';

write('index.html', page({
  title: '컴활2급',
  base: '',
  body: `<section class="hero">
  <h1>컴퓨터활용능력 2급 필기</h1>
  <p>일차별 핵심정리 · 모의고사 · 음성 듣기</p>
</section>
${fullSection}${gyunSection}${sections}`,
}));

// 균쌤 강의: 목록(gyun/index.html)과 강의 노트(gyun/lecN.html: 영상·바로가기·요약·키워드·문제)
if (lectures.length) {
  const credit = l => `출처: <a href="https://www.youtube.com/watch?v=${l.video}" target="_blank" rel="noopener">${esc(l.channel)} 유튜브 강의</a>를 보고 직접 다시 정리한 개인 학습 노트입니다. 강의 자료(교재)를 옮긴 것이 아니며, 정확한 내용은 원본 강의로 확인하세요.`;
  write('gyun/index.html', page({
    title: '균쌤 강의 | 컴활2급',
    base: '../',
    crumbs: '<a href="../index.html">전체</a> › 균쌤 강의',
    body: `<section class="hero">
  <h1>균쌤 강의</h1>
  <p>합격다드림_균쌤 유튜브 강의를 보며 정리한 노트 · 영상 바로 보기 · 강의 속 문제 풀기</p>
</section>
${Object.entries(SUBJECTS).map(([key, sub]) => {
  const list = lectures.filter(l => l.subject === key);
  return list.length ? `<div class="subject"><h2>${sub.name}</h2><span>${list.length}편</span></div>
<div class="days">
${list.map(l => `  <a class="day-card gyun" href="lec${l.no}.html">
    <span class="num">${lecName(l)}</span>
    <h3>${esc(l.title)}</h3>
    <p>${wbr(esc(l.topics))} · 영상 ${esc(l.minutes)}${l.questions.length ? ` · 문제 ${l.questions.length}개` : ''}</p>
  </a>`).join('\n')}
</div>` : '';
}).join('\n')}
<p class="credit">출처: <a href="${lectures[0].channelUrl}" target="_blank" rel="noopener">${esc(lectures[0].channel)} 유튜브 채널</a> 강의를 보고 직접 다시 정리한 개인 학습 노트입니다. 강의 자료(교재)를 옮긴 것이 아니며, 정확한 내용은 원본 강의로 확인하세요.</p>`,
  }));
  lectures.forEach((l, li) => {
    // 이전·다음은 같은 과목 안에서만 잇는다.
    const same = x => x && x.subject === l.subject ? x : null;
    const prev = same(lectures[li - 1]), next = same(lectures[li + 1]);
    const short = x => esc(x.title.replace(/^.*· /, ''));
    const watch = t => `<a class="ts" href="https://youtu.be/${l.video}?t=${t}" data-t="${t}" target="_blank" rel="noopener">▶ ${mmss(t)}</a>`;
    const quiz = JSON.stringify(l.questions.map(q => ({
      // box: 문제에 딸린 설명 박스(빈칸·지문). quiz.js가 문제를 <p> 안에 넣으므로 블록 span으로 감싼다.
      q: esc(q.q) + (q.box ? `<span class="q-box">${esc(q.box)}</span>` : ''), o: q.o.map(esc), a: q.a,
      e: esc(q.e) + ` <a class="ts" href="https://youtu.be/${l.video}?t=${q.t}" data-t="${q.t}" target="_blank" rel="noopener">▶ 영상 풀이 ${mmss(q.t)}</a>`,
    }))).replace(/</g, '\\u003c');
    write(`gyun/lec${l.no}.html`, page({
      title: `균쌤 ${lecName(l)} | 컴활2급`,
      base: '../',
      crumbs: `<a href="../index.html">전체</a> › <a href="index.html">균쌤 강의</a> › ${lecName(l)}`,
      body: `<section class="hero">
  <h1>${esc(l.title)}</h1>
  <p>${wbr(esc(l.topics))}</p>
</section>
<p class="credit">${credit(l)}</p>
<div class="video-wrap" id="video"><iframe id="yt" src="https://www.youtube-nocookie.com/embed/${l.video}?rel=0${l.start ? `&start=${l.start}` : ''}" title="${esc(l.videoTitle)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>
<div class="chapters"><h2>시간대별 바로가기</h2><ul>
${l.chapters.map(c => `  <li>${watch(c.t)} <span>${esc(c.label)}</span></li>`).join('\n')}
</ul></div>
<article class="doc gyun-note">
<h2>핵심 요약</h2>
${l.summary.map(sec => `<section><h3>${esc(sec.h)} ${watch(sec.t)}</h3><ul>
${sec.items.map(it => `  <li>${wbr(it)}</li>`).join('\n')}
</ul></section>`).join('\n')}
<h2>한눈에 보는 키워드</h2>
<table><tbody>
${l.keywords.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('\n')}
</tbody></table>
</article>
${l.questions.length ? `<section class="hero" id="quiz-top"><h1 style="font-size:24px">강의 속 문제 ${l.questions.length}개</h1><p>영상에 나온 기출문제입니다. 답을 고른 뒤 [채점하기]를 누르면 해설과 영상 풀이 위치가 나옵니다.</p></section>
<div class="quiz-bar"><span id="progress"></span><a href="#video">영상 보기</a></div>
<ol class="quiz-list" id="quiz"></ol>
<div class="result" id="result" hidden></div>
<div class="quiz-actions">
  <button class="btn" id="submit" type="button">채점하기</button>
  <button class="btn ghost" id="retry" type="button" hidden>다시 풀기</button>
  <label hidden><input type="checkbox" id="wrong-only"> 틀린 문제만 보기</label>
</div>` : ''}
<div class="pager">
  ${prev ? `<a href="lec${prev.no}.html">← ${lecName(prev)} · ${short(prev)}</a>` : '<a href="index.html">← 균쌤 강의 목록</a>'}
  ${next ? `<a href="lec${next.no}.html">${lecName(next)} · ${short(next)} →</a>` : '<a href="index.html">균쌤 강의 목록 →</a>'}
</div>
${l.questions.length ? `<script id="quiz-data" type="application/json">${quiz}</script>
<script src="../assets/quiz.js"></script>
` : ''}<script src="../assets/gyun.js"></script>`,
    }));
  });
}

// 핵심정리 페이지: build/summaries/dayN.html 원본에서 출처 문단과 본문을 꺼내 사이트 틀에 넣는다.
// 같은 일차의 PDF(ITQ 폴더)가 있으면 dayN/summary.pdf로 복사해 내려받기 링크를 단다.
// 원본 PDF·음성 폴더(ITQ). 저장소를 ITQ 밖에서 빌드할 때는 COM2_SRC 환경 변수로 위치를 알려 준다.
const pdfDir = process.env.COM2_SRC ? path.resolve(process.env.COM2_SRC) : path.resolve(root, '..');
days.forEach(d => {
  const src = fs.readFileSync(path.join(root, 'build', 'summaries', `day${d.day}.html`), 'utf8');
  const note = (src.match(/<p class="src">([\s\S]*?)<\/p>/) || [, ''])[1];
  const start = src.indexOf('</p>', src.indexOf('<p class="src">')) + 4;
  const end = src.search(/<p class="foot"/);
  const content = src.slice(start, end).replace(/<!--[\s\S]*?-->/g, '').trim();
  const pdf = path.join(pdfDir, `컴활2급_${d.day}일차_핵심정리.pdf`);
  const target = path.join(root, `day${d.day}`, 'summary.pdf');
  if (fs.existsSync(pdf)) fs.copyFileSync(pdf, target);
  const hasPdf = fs.existsSync(target); // 원본 폴더가 없어도 이미 있는 PDF는 링크 유지
  write(`day${d.day}/summary.html`, page({
    title: `${d.day}일차 핵심정리 | 컴활2급`,
    base: '../',
    crumbs: `<a href="../index.html">전체</a> › <a href="index.html">${d.day}일차</a> › 핵심정리`,
    body: `<section class="hero">
  <h1>${d.day}일차 핵심정리</h1>
  <p>${esc(d.title)} — ${esc(d.topics)}</p>
</section>
<div class="doc-tools">
  <span>${note}</span>
  ${hasPdf ? '<a class="btn" href="summary.pdf" download>PDF 내려받기</a>' : ''}
</div>
<article class="doc">
${content}
</article>
<div class="pager">
  <a href="index.html">← ${d.day}일차 메뉴</a>
  <a href="quiz.html">모의고사 풀기 →</a>
</div>`,
  }));
});

// 모의고사 페이지: build/quizzes/dayN.json(q 문제, o 보기 4개, a 정답 번호 0~3, e 해설)을 넣고 assets/quiz.js가 채점한다.
days.forEach(d => {
  const file = path.join(root, 'build', 'quizzes', `day${d.day}.json`);
  if (!fs.existsSync(file)) return;
  const quiz = JSON.parse(fs.readFileSync(file, 'utf8'));
  const json = JSON.stringify(quiz.map(q => ({ q: esc(q.q), o: q.o.map(esc), a: q.a, e: esc(q.e) }))).replace(/</g, '\\u003c');
  write(`day${d.day}/quiz.html`, page({
    title: `${d.day}일차 모의고사 | 컴활2급`,
    base: '../',
    crumbs: `<a href="../index.html">전체</a> › <a href="index.html">${d.day}일차</a> › 모의고사`,
    body: `<section class="hero">
  <h1>${d.day}일차 모의고사</h1>
  <p>${esc(d.title)} — ${quiz.length}문제 · 4지선다 · 답을 고른 뒤 아래 [채점하기]를 누르세요.</p>
</section>
<div class="quiz-bar"><span id="progress"></span><a href="summary.html">핵심정리 보기</a></div>
<ol class="quiz-list" id="quiz"></ol>
<div class="result" id="result" hidden></div>
<div class="quiz-actions">
  <button class="btn" id="submit" type="button">채점하기</button>
  <button class="btn ghost" id="retry" type="button" hidden>다시 풀기</button>
  <label hidden><input type="checkbox" id="wrong-only"> 틀린 문제만 보기</label>
</div>
<div class="pager">
  <a href="summary.html">← 핵심정리</a>
  <a href="audio.html">음성 듣기 →</a>
</div>
<script id="quiz-data" type="application/json">${json}</script>
<script src="../assets/quiz.js"></script>`,
  }));
});

// 음성 듣기 페이지: '새 폴더'의 보통 속도 MP3를 dayN/audio.mp3로 복사하고, 음성 원고를 함께 보여 준다.
// 빠르게 듣기는 별도 파일 대신 플레이어의 재생 속도 버튼으로 처리한다.
const voiceDir = path.join(pdfDir, '새 폴더');
const scriptFile = n => [path.join(voiceDir, `컴활2급_${n}일차_읽을글.txt`), path.join(voiceDir, `comp2_day${n}_narration.txt`)].find(f => fs.existsSync(f));
days.forEach(d => {
  const mp3 = path.join(voiceDir, `컴활2급_${d.day}일차_SunHi_보통속도.mp3`);
  if (!fs.existsSync(mp3)) return;
  const dest = path.join(root, `day${d.day}`, 'audio.mp3');
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(mp3).size) fs.copyFileSync(mp3, dest);
  const sf = scriptFile(d.day);
  const paras = sf ? fs.readFileSync(sf, 'utf8').replace(/^﻿/, '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean) : [];
  const minutes = Math.round(fs.statSync(mp3).size / 12000 / 60); // 96kbps MP3 기준 대략 길이
  write(`day${d.day}/audio.html`, page({
    title: `${d.day}일차 음성 듣기 | 컴활2급`,
    base: '../',
    crumbs: `<a href="../index.html">전체</a> › <a href="index.html">${d.day}일차</a> › 음성 듣기`,
    body: `<section class="hero">
  <h1>${d.day}일차 음성 듣기</h1>
  <p>${esc(d.title)} — 약 ${minutes}분 · 이동하면서 귀로 복습하세요.</p>
</section>
<div class="player-card">
  <audio id="player" data-day="${d.day}" controls preload="metadata" src="audio.mp3"></audio>
  <div class="controls">
    <span class="label">속도</span>
    <button class="chip" type="button" data-rate="0.8">0.8×</button>
    <button class="chip on" type="button" data-rate="1">1×</button>
    <button class="chip" type="button" data-rate="1.2">1.2×</button>
    <button class="chip" type="button" data-rate="1.5">1.5×</button>
    <span class="gap"></span>
    <button class="chip" type="button" data-skip="-10">↺ 10초</button>
    <button class="chip" type="button" data-skip="10">10초 ↻</button>
  </div>
  <p class="resume" id="resume" hidden></p>
</div>
${paras.length ? `<details class="script">
  <summary>음성 원고 보기</summary>
  ${paras.map(p => `<p>${esc(p)}</p>`).join('\n  ')}
</details>` : ''}
<div class="pager">
  <a href="quiz.html">← 모의고사</a>
  <a href="index.html">${d.day}일차 메뉴 →</a>
</div>
<script src="../assets/audio.js"></script>`,
  }));
});

// 과목 페이지(pc/index.html)와 CBT 모의고사 페이지(pc/exam-1.html)
for (const [key, s] of Object.entries(GROUPS)) {
  const list = exams.filter(x => x.subject === key);
  if (!list.length) continue;
  const dayLinks = days.filter(d => d.subject === key);
  write(`${key}/index.html`, page({
    title: `${s.short} | 컴활2급`,
    base: '../',
    crumbs: `<a href="../index.html">전체</a> › ${s.short}`,
    body: `<section class="hero">
  <h1>${s.short}</h1>
  <p>${esc(s.desc)}</p>
</section>
<div class="subject"><h2>모의고사</h2><span>${list.length}회</span></div>
<div class="exam-list">
${list.map(x => `  <a class="exam-item" href="exam-${x.round}.html">
    <div><strong>${esc(x.title)}</strong><span>${esc(x.source)} · ${x.questions.length}문제 · ${x.minutes}분</span></div>
    <span class="btn">풀기</span>
  </a>`).join('\n')}
</div>
${dayLinks.length ? `<div class="subject"><h2>일차별 학습</h2><span>${dayLinks.length}일</span></div>
<div class="days">
${dayLinks.map(d => `  <a class="day-card ${key}" href="../day${d.day}/index.html">
    <span class="num">${d.day}일차</span>
    <h3>${esc(d.title)}</h3>
    <p>${esc(d.topics)}</p>
  </a>`).join('\n')}
</div>` : ''}`,
  }));

  for (const x of list) {
    const data = JSON.stringify({ id: x.id, minutes: x.minutes, questions: x.questions }).replace(/</g, '\\u003c');
    write(`${key}/exam-${x.round}.html`, page({
      title: `${x.title} | 컴활2급`,
      base: '../',
      crumbs: `<a href="../index.html">전체</a> › <a href="index.html">${s.short}</a> › 모의고사 ${x.round}회`,
      body: `<section id="intro">
  <section class="hero">
    <h1>${esc(x.title)}</h1>
    <p>${esc(x.source)}</p>
  </section>
  <div class="cbt-intro">
    <dl>
      <dt>문항 수</dt><dd>${x.questions.length}문제 (4지선다)</dd>
      <dt>제한 시간</dt><dd>${x.minutes}분</dd>
      <dt>합격 기준</dt><dd>과목당 40점 이상, 평균 60점 이상</dd>
    </dl>
    <ul>
      <li>한 화면에 한 문제씩 나옵니다. 보기를 누르면 답이 표기되고, 같은 보기를 다시 누르면 취소됩니다.</li>
      <li>답안 표기란에서 문제 번호를 눌러 바로 이동할 수 있습니다. (키보드: 1~4 답 선택, ← → 이동)</li>
      <li>시간이 끝나면 표기한 답안으로 자동 채점됩니다. 풀던 내용은 이 기기에 저장되어 이어 풀 수 있습니다.</li>
      <li>${esc(x.note)}</li>
    </ul>
    <button class="btn" id="start" type="button">시험 시작</button>
    <div class="cbt-resume" id="resume" hidden><span id="resume-info"></span><button class="btn ghost" id="resume-btn" type="button">이어서 풀기</button></div>
  </div>
</section>

<section id="exam" hidden>
  <div class="cbt-top">
    <span class="title">${esc(x.title)}</span>
    <span class="timer" id="timer" title="남은 시간">00:00</span>
    <span class="left-wrap" id="left-wrap">안 푼 문제 <b id="left">0</b></span>
    <span class="font-ctl"><button class="chip" id="font-down" type="button" aria-label="글자 작게">가-</button><button class="chip" id="font-up" type="button" aria-label="글자 크게">가+</button></span>
    <button class="chip" id="sheet-toggle" type="button">답안 표기란</button>
  </div>
  <div class="cbt-body">
    <div class="cbt-main">
      <div class="cbt-qhead"><span class="num" id="q-num">1</span><span>번</span><span class="prog" id="progress"></span></div>
      <p id="q-text"></p>
      <div class="cbt-figs" id="q-fig"></div>
      <div class="cbt-opts" id="q-opts"></div>
      <div class="cbt-nav">
        <button class="btn ghost" id="prev" type="button">‹ 이전</button>
        <button class="btn" id="next" type="button">다음 ›</button>
      </div>
    </div>
    <aside class="cbt-sheet">
      <h2>답안 표기란 <button class="chip" id="sheet-close" type="button">닫기</button></h2>
      <div class="sheet-grid" id="sheet-grid"></div>
      <button class="btn" id="submit" type="button">답안 제출</button>
    </aside>
  </div>
</section>

<dialog class="cbt-dialog" id="confirm">
  <p id="confirm-msg"></p>
  <div class="row"><button class="btn ghost" id="confirm-no" type="button">계속 풀기</button><button class="btn" id="confirm-yes" type="button">제출하기</button></div>
</dialog>

<section id="result" hidden>
  <section class="hero"><h1>채점 결과</h1><p>${esc(x.title)} — ${esc(x.source)}</p></section>
  <div class="score-card" id="score"></div>
  <div class="sheet-grid result-grid" id="result-grid"></div>
  <div class="quiz-actions">
    <label><input type="checkbox" id="wrong-only"> 틀린 문제만 보기</label>
    <button class="btn ghost" id="retry" type="button">다시 풀기</button>
    <a href="index.html">${s.short} 목록</a>
  </div>
  <ol class="quiz-list" id="review"></ol>
</section>
<script id="exam-data" type="application/json">${data}</script>
<script src="../assets/cbt.js"></script>`,
    }));
  }
}

// 일차별 메뉴 페이지
days.forEach((d, i) => {
  const prev = days[i - 1], next = days[i + 1];
  write(`day${d.day}/index.html`, page({
    title: `${d.day}일차 ${d.title} | 컴활2급`,
    base: '../',
    crumbs: `<a href="../index.html">전체</a> › ${d.day}일차`,
    body: `<section class="hero">
  <h1>${d.day}일차 · ${esc(d.title)}</h1>
  <p>${SUBJECTS[d.subject].name} — ${esc(d.topics)}</p>
</section>
<nav class="menu">
  <a href="summary.html"><span class="icon">📘</span><strong>핵심정리</strong><span>강의 내용과 시험 함정 정리</span></a>
  <a href="quiz.html"><span class="icon">📝</span><strong>모의고사</strong><span>20문제 · 자동 채점과 해설</span></a>
  <a href="audio.html"><span class="icon">🎧</span><strong>음성 듣기</strong><span>핵심정리를 귀로 복습</span></a>
</nav>
<div class="pager">
  <span>${prev ? `<a href="../day${prev.day}/index.html">← ${prev.day}일차</a>` : ''}</span>
  <span>${next ? `<a href="../day${next.day}/index.html">${next.day}일차 →</a>` : ''}</span>
</div>`,
  }));
});
