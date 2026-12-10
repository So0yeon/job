// 직업별 사진을 Pixabay에서 한 번만 내려받아 images/ 폴더에 저장하고 job-images.js를 만드는 스크립트
// 사용법 (PowerShell):  $env:PIXABAY_KEY="키"; node scripts/fetch-images.mjs
// 이미 받은 사진은 건너뛰므로, 중간에 멈춰도 다시 실행하면 이어서 받아요.
// 특정 직업 사진을 바꾸고 싶으면 images/<keyword>.jpg 를 지우고 다시 실행하세요.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const KEY = process.env.PIXABAY_KEY;
if (!KEY) { console.error("PIXABAY_KEY 환경변수를 설정하세요."); process.exit(1); }

const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
const keywords = [...new Set([...html.matchAll(/keyword:"([^"]+)"/g)].map(m => m[1]))];

const imgDir = new URL("images/", root);
mkdirSync(imgDir, { recursive: true });

// 키워드만으로 엉뚱한 사진이 나오는 직업은 검색어를 따로 지정
const QUERY = {
  interpreter: "interpreter headset conference",  // 통역사
  fashion: "fashion designer sewing",             // 패션디자이너
  nurse: "nurse hospital patient",                // 간호사
  teacher: "teacher classroom students",          // 교사
  therapy: "physiotherapy",                       // 물리치료사
  trainer: "personal trainer gym",                // 스포츠트레이너
  science: "dna laboratory",                      // 유전공학자
  restoration: "art restoration painting",       // 문화재보존가
  singer: "singer concert stage",
  actor: "theater actor stage",
  dancer: "dancer dance studio",
  announcer: "news anchor studio",
  comedian: "comedian microphone stage",
  animator: "animation drawing tablet",
  illustrator: "illustrator drawing",
  makeup: "makeup artist",
  lawyer: "lawyer court",
  prosecutor: "investigation evidence",
  soldier: "soldier salute",
  coastguard: "coast guard boat",
  rescue: "rescue team",
  civilservant: "office worker documents",
  politician: "parliament",
  accountant: "accountant calculator",
  banker: "bank teller",
  investor: "stock market chart",
  hotel: "hotel reception",
  tourguide: "tour guide tourists",
  semiconductor: "semiconductor wafer",
  automotive: "car engineer",
  datascience: "data analysis computer",
  hacker: "cyber security",
  battery: "lithium battery",
  weather: "weather forecast",
  paramedic: "paramedic ambulance",
  optician: "optician glasses",
  nursery: "kindergarten teacher children",
  barista: "barista coffee",
  hairdresser: "hairdresser salon",
  florist: "florist flowers",
  esports: "esports gamer",
  zookeeper: "zookeeper",
  carpenter: "carpenter woodwork",
};

// 같은 사진이 두 직업에 쓰이지 않도록 사진 id 기록
const srcFile = new URL("sources.json", imgDir);
const sources = existsSync(srcFile) ? JSON.parse(readFileSync(srcFile, "utf8")) : {};
for (const k of Object.keys(sources)) if (!existsSync(new URL(`${k}.jpg`, imgDir))) delete sources[k];

const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;

for (const kw of keywords) {
  const file = new URL(`${kw}.jpg`, imgDir);
  if (existsSync(file)) continue;

  const api = `https://pixabay.com/api/?key=${encodeURIComponent(KEY)}` +
    `&q=${encodeURIComponent(QUERY[kw] || kw)}&image_type=photo&orientation=horizontal&safesearch=true&per_page=20`;
  const res = await fetch(api);
  if (res.status === 429) { console.error("요청 한도 초과(429). 1분 뒤 다시 실행하세요."); failed++; break; }
  if (!res.ok) { console.error(`${kw}: HTTP ${res.status} ${await res.text()}`); failed++; continue; }

  const used = new Set(Object.values(sources).map(s => s.id));
  const hit = (await res.json()).hits?.find(h => !used.has(h.id));
  if (!hit) { console.warn(`${kw}: 검색 결과 없음 (이모지로 표시됨)`); failed++; continue; }

  const img = await fetch(hit.webformatURL);
  if (!img.ok) { console.error(`${kw}: 사진 다운로드 실패 ${img.status}`); failed++; continue; }
  writeFileSync(file, Buffer.from(await img.arrayBuffer()));
  sources[kw] = { id: hit.id, page: hit.pageURL };
  writeFileSync(srcFile, JSON.stringify(sources, null, 2));
  console.log(`${kw}: 저장 (${hit.pageURL})`);
  await sleep(700); // Pixabay 한도: 60초에 100회
}

// 실제로 있는 사진만 job-images.js에 기록
const images = {};
for (const kw of keywords) if (existsSync(new URL(`${kw}.jpg`, imgDir))) images[kw] = `images/${kw}.jpg`;
writeFileSync(new URL("job-images.js", root),
  "// scripts/fetch-images.mjs 로 생성됨. 직업 keyword → 사진 경로 (사진 출처: Pixabay)\n" +
  `window.JOB_IMAGES = ${JSON.stringify(images, null, 2)};\n`);

console.log(`완료: ${Object.keys(images).length}/${keywords.length}개 저장됨` + (failed ? ` (실패 ${failed}개)` : ""));
