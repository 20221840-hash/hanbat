// 한밭대 공지 게시판을 읽어 data.json을 만든다. (Node 20+, 외부 패키지 없음)
import { writeFile } from 'node:fs/promises';

const H = 'https://www.hanbat.ac.kr';
const BOARDS = [
  { key: '공지사항', id: 'BBSMSTR_000000000050', mno: 'sub07_01', pages: 5 },
  { key: '학사공지', id: 'BBSMSTR_000000000042', mno: 'sub05_01', pages: 2 },
  { key: '장학공지', id: 'BBSMSTR_000000001261', mno: '', pages: 1 },
  { key: '상담센터 공지', id: 'BBSMSTR_000000000048', mno: 'sub06_0504', pages: 1 },
  { key: '자유게시판', id: 'BBSMSTR_000000000069', mno: 'sub07_1006', pages: 1 },
  { key: '분실/습득', id: 'BBSMSTR_000000000066', mno: 'sub07_1003', pages: 1 },
  { key: '아르바이트', id: 'BBSMSTR_000000000065', mno: 'sub07_1002', pages: 1 },
  { key: '정보광장', id: 'BBSMSTR_000000000064', mno: 'sub07_1001', pages: 1 },
  { key: '행사안내', id: 'BBSMSTR_000000000051', mno: 'sub07_03', pages: 1 },
  { key: '온라인장터', id: 'BBSMSTR_000000000067', mno: 'sub07_1004', pages: 1 },
  { key: '카풀해요', id: 'BBSMSTR_000000000068', mno: 'sub07_1005', pages: 1 },
];

const CATS = {
  '장학': /장학|학자금/,
  '취업·현장실습': /취업|채용|현장실습|인턴|일자리|직무|기업/,
  '대회·공모전': /대회|공모|경진|챌린지|해커톤|상금/,
  '교육·특강': /교육|특강|강좌|캠프|아카데미|프로그램|워크숍/,
  '봉사·대외활동': /봉사|서포터즈|기자단|모니터|앰배서더|멘토|지킴이|네트워크/,
  '학사': /수강|휴학|복학|졸업|성적|학적|등록금|강의평가|계절/,
  '건강·상담': /상담|심리|마음|건강|검진/,
  '글로벌': /교환|해외|어학|유학|글로벌|국제/,
};
const GEM = /장학|학자금|지원금|무료|상금|현장실습|부트캠프|캠프|교육과정|특강|아카데미|대회|공모|경진|모집|선발|신청/;
const GEM_BOARDS = ['공지사항', '학사공지', '장학공지', '상담센터 공지'];
const NOT_GEM = /재입학|전과|휴학|복학|입영|현역병|병역|교원|교수|직원|조교|채용 공고|공개채용|입찰|점검|사칭|마감\)|\(마감|결과 발표|수상작|선발결과/;

const strip = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0*39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();

export function parseList(html) {
  const a = html.indexOf('<tbody'), b = html.indexOf('</tbody>');
  if (a < 0 || b < 0) return [];
  const rows = [];
  for (const tr of html.slice(a, b).split(/<tr[\s>]/).slice(1)) {
    const cell = (cls) => {
      const m = tr.match(new RegExp(`<td[^>]*class="${cls}"[^>]*>([\\s\\S]*?)</td>`));
      return m ? m[1] : '';
    };
    const subj = cell('subject');
    const id = (subj.match(/fn_search_detail\('([A-Za-z0-9]+)'\)/) || [])[1];
    const date = strip(cell('regDate'));
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    rows.push({
      id,
      pinned: /class="notice"/.test(tr.slice(0, 40)),
      title: strip(subj.replace(/<span[^>]*ir-bbs-new[^>]*>[\s\S]*?<\/span>/, '')),
      writer: strip(cell('writer')),
      views: +strip(cell('hit')).replace(/,/g, '') || 0,
      date,
    });
  }
  return rows;
}

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (student guide page builder)' } });
      if (r.ok) return await r.text();
    } catch {}
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error('fetch failed: ' + url);
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

export function summarize(byBoard, today = new Date()) {
  const age = (d) => (today - new Date(d + 'T00:00:00+09:00')) / 864e5;
  const md = (d) => { const [, m, dd] = d.split('-'); return `${+m}.${+dd}`; };
  const all = [];
  const boardN = [], boardV = [];
  for (const [key, rows] of Object.entries(byBoard)) {
    const u = [...new Map(rows.map((r) => [r.id, r])).values()];
    u.forEach((r) => all.push({ ...r, board: key }));
    const r90 = u.filter((r) => age(r.date) <= 90);
    const last = u.map((r) => r.date).sort().pop();
    boardN.push([key, r90.length, r90.length ? '' : last ? `(마지막 글 ${last.slice(2).replace(/-/g, '.')})` : '']);
    if (r90.length) boardV.push([key, median(r90.map((r) => r.views))]);
  }
  boardN.sort((a, b) => b[1] - a[1]);
  boardV.sort((a, b) => b[1] - a[1]);

  const recent = all.filter((r) => age(r.date) <= 90);
  const cat = Object.entries(CATS).map(([c, re]) => {
    const v = recent.filter((r) => re.test(r.title)).map((r) => r.views);
    return [c, median(v), `(${v.length}건)`];
  }).filter((x) => x[2] !== '(0건)').sort((a, b) => b[1] - a[1]);

  const off = {};
  recent.filter((r) => r.board === '공지사항').forEach((r) => {
    const w = r.writer === 'rise' ? '앵커(ANCHOR) 사업단' : r.writer;
    off[w] = (off[w] || 0) + 1;
  });
  const office = Object.entries(off).sort((a, b) => b[1] - a[1]).slice(0, 10);

  const year = all.filter((r) => age(r.date) <= 365 && !/교원|공개채용/.test(r.title))
    .sort((a, b) => b.views - a.views);
  const top = [...new Map(year.map((r) => [r.title, r])).values()].slice(0, 10)
    .map((r) => [r.title, r.board, md(r.date), r.views]);

  const tag = (t) => (Object.entries(CATS).find(([, re]) => re.test(t)) || ['모집'])[0];
  const viewCap = Math.max(300, median(recent.filter((r) => r.board === '학사공지').map((r) => r.views)));
  const gems = [...new Map(all
    .filter((r) => GEM_BOARDS.includes(r.board) && age(r.date) <= 21 && GEM.test(r.title) && !NOT_GEM.test(r.title) && r.views < viewCap)
    .map((r) => [r.title.replace(/\(재공지\)|\s+/g, ''), r])).values()]
    .sort((a, b) => b.date.localeCompare(a.date) || a.views - b.views)
    .slice(0, 9)
    .map((r) => {
      const b = BOARDS.find((x) => x.key === r.board);
      const url = `${H}/prog/bbsArticle/${b.id}/view.do?nttId=${r.id}${b.mno ? '&mno=' + b.mno : ''}`;
      return [tag(r.title), r.writer === 'rise' ? '앵커사업단' : r.writer, md(r.date), r.title, r.views, url];
    });

  return { cat, office, boardN, boardV, top, gems, total90: recent.filter((r) => r.board === '공지사항').length };
}

// 학사일정 목록에서 기간 한정 메뉴의 날짜를 뽑는다. 시각은 일정표에 없어서 수강 관련은 10:00 시작으로 둔다.
export function parseCalendar(months) {
  const out = { grade: [], drop: [], reg: [] };
  for (const { code, bgnde, endde, subject } of (months || []).flatMap((m) => m.list || [])) {
    if (code !== 'A' || !/^\d{4}-\d{2}-\d{2}/.test(bgnde || '')) continue;
    const add = (k, label, from) => out[k].push([label, `${bgnde.slice(0, 10)}T${from}`, `${(endde || bgnde).slice(0, 10)}T23:59`]);
    const term = (subject.match(/제[12]학기|(?:여름|겨울)계절학기/) || [''])[0].replace('제', '').replace('계절', ' 계절');
    if (/성적열람/.test(subject)) add('grade', `${term} 성적`, '00:00');
    else if (/예비수강신청/.test(subject)) add('reg', '예비수강', '10:00');
    else if (/수강정정/.test(subject)) add('reg', '수강정정', '10:00');
    else if (/수강신청 기간/.test(subject)) add('reg', '수강신청', '10:00');
    else if (/수강취소 신청/.test(subject)) add('drop', `${term} 수강취소`, '10:00');
  }
  return out;
}

async function getCalendar(year) {
  const r = await fetch(`${H}/prog/schafsSchdul/kor/sub05_0201/A/getScheduleList.do`, {
    method: 'POST',
    headers: { 'User-Agent': 'Mozilla/5.0 (student guide page builder)', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: `searchKeywordFrom=${year}&searchCondition2=A`,
  });
  if (!r.ok) throw new Error('status ' + r.status);
  return r.json();
}

// 공지 본문에서 '학생 신청 ’26.7.7.(화) 10:00 ~ 7.14.(화) 23:59' 같은 기간을 뽑는다.
export function parseNotice(html, title) {
  const term = (title.match(/제[12]학기|(?:여름|겨울) 계절학기/) || [''])[0].replace('제', '');
  const p2 = (n) => String(n).padStart(2, '0');
  // 표와 글꼴 태그 때문에 띄어쓰기가 제각각이라 공백을 모두 지우고 찾는다
  const re = /(?:개강[전후]수강철회|학생신청|변경:)[’'‘`]?(\d{4}|\d{2})\.(\d{1,2})\.(\d{1,2})\.?\([일월화수목금토]\)(\d{1,2}:\d{2})~(?:(?:[’'‘`]?(?:\d{4}|\d{2})\.)?(\d{1,2})\.)?(\d{1,2})\.?\([일월화수목금토]\)(\d{1,2}:\d{2})/g;
  return [...strip(html).replace(/&[lr]squo;/g, '’').replace(/&sim;|∼|～/g, '~').replace(/\s+/g, '').matchAll(re)].map(([, y, m1, d1, t1, m2, d2, t2]) => {
    const y1 = +y < 100 ? 2000 + +y : +y, me = +(m2 || m1);
    const what = /학점중복취소/.test(title) ? '성적중복포기' : '수강철회';
    return [`${term} ${what}`, `${y1}-${p2(m1)}-${p2(d1)}T${t1.padStart(5, '0')}`, `${me < +m1 ? y1 + 1 : y1}-${p2(me)}-${p2(d2)}T${t2.padStart(5, '0')}`];
  });
}

async function readTerms(rows, now) {
  const terms = { grade: [], dup: [], drop: [], reg: [] };
  const kst = new Date(now.getTime() + 9 * 36e5);
  const year = kst.getUTCFullYear() - (kst.getUTCMonth() < 2 ? 1 : 0); // 학년도는 3월에 시작
  for (const y of [year, year + 1]) {
    try {
      const c = parseCalendar(await getCalendar(y));
      for (const k in c) terms[k].push(...c[k]);
    } catch (e) { console.warn(y, '학사일정을 읽지 못함', e.message); }
  }
  const recent = [...new Map(rows.map((r) => [r.id, r])).values()]
    .filter((r) => now - new Date(r.date) < 60 * 864e5 && /학점중복취소|수강철회|수강취소/.test(r.title));
  for (const r of recent) {
    try {
      const k = /학점중복취소/.test(r.title) ? 'dup' : 'drop';
      terms[k].push(...parseNotice(await get(`${H}/bbs/BBSMSTR_000000000042/view.do?nttId=${r.id}`), r.title));
    } catch (e) { console.warn('공지를 읽지 못함', r.title, e.message); }
  }
  const today = kst.toISOString().slice(0, 10);
  for (const k in terms) terms[k] = terms[k].filter((p) => p[2].slice(0, 10) >= today).sort((a, b) => a[1].localeCompare(b[1]));
  return terms;
}

async function main() {
  const byBoard = {};
  for (const b of BOARDS) {
    byBoard[b.key] = [];
    for (let p = 1; p <= b.pages; p++) {
      const url = `${H}/bbs/${b.id}/list.do?${b.mno ? 'mno=' + b.mno + '&' : ''}pageIndex=${p}&pageUnit=100`;
      byBoard[b.key].push(...parseList(await get(url)));
      await new Promise((r) => setTimeout(r, 800));
    }
    console.log(b.key, byBoard[b.key].length);
  }
  if ((byBoard['공지사항'] || []).length < 50) throw new Error('too few rows; site layout may have changed');
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ');
  const data = { updated: kst, ...summarize(byBoard, now), terms: await readTerms(byBoard['학사공지'], now) };
  await writeFile(new URL('../data.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
  console.log('ok', kst, data.gems.length, 'gems');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
