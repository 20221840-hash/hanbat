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
  const data = { updated: kst, ...summarize(byBoard, now) };
  await writeFile(new URL('../data.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
  console.log('ok', kst, data.gems.length, 'gems');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
