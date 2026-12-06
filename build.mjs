// Builds the site into dist/. No dependencies. Run with: node build.mjs
//
// Inputs:
//   src/apps.json      the app catalogue (home, listing and app pages are generated from it)
//   src/pages/*.html   hand-written pages (policies, contact, 404)
//   src/layout.html    shared header and footer
//   public/            copied to the site root as-is
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const ROOT = import.meta.dirname;
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");
const SITE_NAME = "Whiture Applications";
const SITE_URL = "https://www.whiture.com";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/games/", label: "Games" },
  { href: "/apps/", label: "Apps" },
  { href: "/p/contact-us.html", label: "Contact" },
];

// Category pages keep their old Blogger URLs. `group` decides which overview page links to them.
const CATEGORIES = [
  { key: "board", group: "games", path: "/p/board-games.html", title: "Board & Card Games", short: "Board & Card", blurb: "Ludo, Snakes and Ladders, Solitaire and other classics." },
  { key: "puzzle", group: "games", path: "/p/puzzle-games_18.html", title: "Puzzle & Quiz Games", short: "Puzzle & Quiz", blurb: "Short puzzles and quizzes to keep your mind busy." },
  { key: "racing", group: "games", path: "/p/racing-games_18.html", title: "Racing & Arcade Games", short: "Racing & Arcade", blurb: "Traffic racers and retro arcade games." },
  { key: "utilities", group: "apps", path: "/p/utilities.html", title: "Utilities & Lifestyle", short: "Utilities & Lifestyle", blurb: "Calendars, dictionaries and everyday tools." },
  { key: "stories", group: "apps", path: "/p/stories.html", title: "Books & Learning", short: "Books & Learning", blurb: "Classics, history and reference titles to read on your phone." },
  { key: "tamil", group: "language", path: "/p/tamil.html", title: "Tamil Apps", short: "Tamil", blurb: "Apps and games in Tamil." },
  { key: "hindi", group: "language", path: "/p/hindi.html", title: "Hindi Apps", short: "Hindi", blurb: "Apps in Hindi." },
  { key: "english", group: "language", path: "/p/english.html", title: "English Apps", short: "English", blurb: "Apps in English." },
];
const GAME_KEYS = CATEGORIES.filter((c) => c.group === "games").map((c) => c.key);

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const apps = JSON.parse(await readFile(join(SRC, "apps.json"), "utf8"));
for (const app of apps) {
  for (const field of ["slug", "name", "tagline", "icon", "description", "categories"]) {
    if (!app[field]?.length) throw new Error(`apps.json: "${app.slug ?? app.name}" is missing ${field}`);
  }
  for (const key of app.categories) {
    if (!CATEGORIES.some((c) => c.key === key)) throw new Error(`apps.json: "${app.slug}" has unknown category ${key}`);
  }
  app.path = `/app/${app.slug}/`;
  app.isGame = app.categories.some((k) => GAME_KEYS.includes(k));
  app.rebuilding = app.status === "rebuilding";
}
const isLive = (a) => !a.rebuilding;

// Five-star store reviews, quoted word for word, keyed by app slug.
const testimonials = JSON.parse(await readFile(join(SRC, "testimonials.json"), "utf8"));
for (const slug of Object.keys(testimonials)) {
  if (!apps.some((a) => a.slug === slug)) throw new Error(`testimonials.json: no app with slug "${slug}"`);
}

function testimonialSection(app) {
  const list = testimonials[app.slug] ?? [];
  if (!list.length) return "";
  const cards = list
    .map(
      (t) => `<figure class="quote">
  <div class="stars" role="img" aria-label="5 out of 5 stars">★★★★★</div>
  <blockquote>${esc(t.text)}</blockquote>
  <figcaption><span class="quote-author">${esc(t.author)}</span> · ${esc(t.store)} review, ${new Date(`${t.date}T00:00:00Z`).getUTCFullYear()}</figcaption>
</figure>`,
    )
    .join("\n");
  return `<section class="band band-alt"><div class="wrap">
  <h2 class="section-title">${app.isGame ? "What players say" : "What users say"}</h2>
  <div class="quotes">
${cards}
  </div>
</div></section>`;
}
const inCategory = (key) => apps.filter((a) => a.categories.includes(key));

// ---------- shared pieces ----------

function platforms(app) {
  if (app.rebuilding) return `<span class="tag tag-soon">Being rebuilt</span>`;
  const names = [app.appStore && "iPhone", app.playStore && "Android"].filter(Boolean);
  return `<span class="platforms">${names.join(" · ")}</span>`;
}

function card(app) {
  return `<a class="card" href="${app.path}">
  <img src="${app.icon}" alt="" width="72" height="72" loading="lazy">
  <span class="card-body">
    <span class="card-name">${esc(app.name)}</span>
    <span class="card-tagline">${esc(app.tagline)}</span>
    ${platforms(app)}
  </span>
</a>`;
}

const grid = (list) => `<div class="grid">\n${list.map(card).join("\n")}\n</div>`;

// Live apps first; apps being rebuilt get their own section underneath.
function listing(list) {
  const live = list.filter(isLive);
  const soon = list.filter((a) => a.rebuilding);
  let html = grid(live);
  if (soon.length) {
    html += `\n<h2 class="section-title">Being rebuilt</h2>
<p class="section-lead">We have taken these down to rebuild them. They will be back on the stores when they are ready.</p>
${grid(soon)}`;
  }
  return html;
}

function chips(categories, currentKey) {
  return `<nav class="chips" aria-label="Categories">
${categories
  .map((c) => `  <a href="${c.path}"${c.key === currentKey ? ' aria-current="page"' : ""}>${esc(c.short)}</a>`)
  .join("\n")}
</nav>`;
}

const pageHead = (title, lead) =>
  `<header class="page-head"><div class="wrap">
  <h1>${esc(title)}</h1>
  ${lead ? `<p class="lead">${esc(lead)}</p>` : ""}
</div></header>`;

// Turns a plain-text store description into paragraphs, lists and sub-headings.
function describe(text) {
  const out = [];
  let items = [];
  const flush = () => {
    if (items.length) out.push(`<ul>\n${items.map((i) => `  <li>${esc(i)}</li>`).join("\n")}\n</ul>`);
    items = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^(?:[.•*-]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      items.push(bullet[1]);
      continue;
    }
    flush();
    const isHeading = line.length < 60 && /[A-Z]/.test(line) && line === line.toUpperCase() && !/[.!?]$/.test(line);
    out.push(isHeading ? `<h2>${esc(line.charAt(0) + line.slice(1).toLowerCase())}</h2>` : `<p>${esc(line)}</p>`);
  }
  flush();
  return out.join("\n");
}

// ---------- pages ----------

function homePage() {
  const live = apps.filter(isLive);
  const featured = apps.filter((a) => a.featured);
  const soon = apps.filter((a) => a.rebuilding);
  const tiles = CATEGORIES.map((c) => {
    const count = inCategory(c.key).filter(isLive).length;
    return `<a class="tile" href="${c.path}">
  <span class="tile-name">${esc(c.short)}</span>
  <span class="tile-blurb">${esc(c.blurb)}</span>
  <span class="tile-count">${count} ${count === 1 ? "title" : "titles"}</span>
</a>`;
  }).join("\n");

  return `<section class="hero"><div class="wrap">
  <p class="eyebrow">Mobile apps and games studio</p>
  <h1>Classic games and Indian-language apps for your phone</h1>
  <p class="hero-lead">Whiture Applications is an independent studio from Bengaluru, India. We make board games, puzzles, calendars and reading apps for iPhone and Android.</p>
  <p class="hero-actions">
    <a class="btn btn-light" href="/games/">Browse games</a>
    <a class="btn btn-ghost" href="/apps/">Browse apps</a>
  </p>
  <dl class="stats">
    <div><dt>${live.length}</dt><dd>apps and games on the stores</dd></div>
    <div><dt>10M+</dt><dd>downloads of Ludo Classic on Google Play</dd></div>
    <div><dt>3</dt><dd>languages: Tamil, Hindi and English</dd></div>
  </dl>
</div></section>

<section class="band"><div class="wrap">
  <h2 class="section-title">Featured</h2>
  ${grid(featured)}
</div></section>

<section class="band band-alt"><div class="wrap">
  <h2 class="section-title">Browse by category</h2>
  <div class="tiles">
${tiles}
  </div>
</div></section>

<section class="band"><div class="wrap">
  <h2 class="section-title">Being rebuilt</h2>
  <p class="section-lead">We have taken some of our older apps down to rebuild them. They will be back on the stores when they are ready.</p>
  ${grid(soon)}
</div></section>

<section class="band band-alt"><div class="wrap cta">
  <div>
    <h2 class="section-title">Get in touch</h2>
    <p class="section-lead">Questions, feedback or a problem with one of our apps? We read every message.</p>
  </div>
  <a class="btn btn-dark" href="/p/contact-us.html">Contact us</a>
</div></section>`;
}

function groupPage(group) {
  const isGames = group === "games";
  const list = apps.filter((a) => a.isGame === isGames);
  const cats = CATEGORIES.filter((c) => c.group === group || (!isGames && c.group === "language"));
  return {
    title: isGames ? "Games" : "Apps",
    description: isGames
      ? "Board, card, puzzle and arcade games from Whiture Applications for iPhone and Android."
      : "Calendars, dictionaries, books and reference apps from Whiture Applications in Tamil, Hindi and English.",
    body: `${pageHead(isGames ? "Games" : "Apps", isGames ? "Board games, puzzles and arcade classics for iPhone and Android." : "Calendars, tools and reading apps in Tamil, Hindi and English.")}
<div class="wrap section">
${chips(cats)}
${listing(list)}
</div>`,
  };
}

function categoryPage(cat) {
  const siblings = CATEGORIES.filter((c) => c.group === cat.group);
  return {
    title: cat.title,
    description: `${cat.title} from Whiture Applications. ${cat.blurb}`,
    body: `${pageHead(cat.title, cat.blurb)}
<div class="wrap section">
${chips(siblings, cat.key)}
${listing(inCategory(cat.key))}
</div>`,
  };
}

function appPage(app) {
  const cats = app.categories.map((k) => CATEGORIES.find((c) => c.key === k));
  const buttons = [
    app.appStore && `<a class="btn btn-dark" href="${app.appStore}" rel="noopener">Download on the App Store</a>`,
    app.playStore && `<a class="btn btn-dark" href="${app.playStore}" rel="noopener">Get it on Google Play</a>`,
  ].filter(Boolean);
  const actions = app.rebuilding
    ? `<p class="notice">We have taken this app down to rebuild it. It will be back on the stores when it is ready.</p>`
    : `<p class="app-actions">${buttons.join("\n")}</p>`;
  const downloads = app.playDownloads ? `<p class="app-meta">${esc(app.playDownloads)} downloads on Google Play</p>` : "";
  return {
    title: app.name,
    description: app.tagline,
    body: `<header class="page-head app-head"><div class="wrap">
  <img class="app-icon" src="${app.icon}" alt="${esc(app.name)} icon" width="128" height="128">
  <div>
    <p class="crumbs">${cats.map((c) => `<a href="${c.path}">${esc(c.short)}</a>`).join(" · ")}</p>
    <h1>${esc(app.name)}</h1>
    <p class="lead">${esc(app.tagline)}</p>
    ${actions}
    ${downloads}
  </div>
</div></header>
<div class="wrap section prose">
${describe(app.description)}
<p class="fineprint">See our <a href="/p/privacy.html">Privacy Policy</a> and <a href="/p/usage-policy.html">Usage Policy</a>.${app.accountDeletion ? ` To remove your player account, see <a href="${app.accountDeletion}">how to delete your account</a>.` : ""}</p>
</div>
${testimonialSection(app)}`,
  };
}

// Hand-written pages start with an HTML comment holding "key: value" lines.
function parsePage(raw, file) {
  const m = raw.match(/^<!--\n([\s\S]*?)\n-->\n?/);
  if (!m) throw new Error(`${file}: missing front-matter comment`);
  const meta = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  if (!meta.title) throw new Error(`${file}: missing title`);
  return { meta, body: raw.slice(m[0].length).trim() };
}

function formatDate(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function staticPage({ meta, body }) {
  const lead = meta.showUpdated === "true" && meta.updated ? `Last updated: ${formatDate(meta.updated)}` : "";
  return {
    title: meta.title,
    description: meta.description ?? `${meta.title} for apps and games by Whiture Applications.`,
    body: `${pageHead(meta.title, lead)}\n<div class="wrap section prose">\n${body}\n</div>`,
  };
}

// ---------- output ----------

const layout = await readFile(join(SRC, "layout.html"), "utf8");
const written = [];

async function write(path, page, { isHome = false, index = true } = {}) {
  const navPath = path.startsWith("/games") ? "/games/" : path.startsWith("/apps") ? "/apps/" : path;
  const values = {
    pageTitle: esc(isHome ? `${SITE_NAME}: mobile apps and games` : `${page.title} | ${SITE_NAME}`),
    description: esc(page.description),
    canonical: SITE_URL + path,
    nav: NAV.map((n) => `<a href="${n.href}"${n.href === navPath ? ' aria-current="page"' : ""}>${n.label}</a>`).join("\n          "),
    footerCategories: CATEGORIES.map((c) => `<a href="${c.path}">${esc(c.short)}</a>`).join("\n            "),
    content: page.body,
    year: String(new Date().getFullYear()),
  };
  const html = layout.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`layout: unknown placeholder {{${key}}}`);
    return values[key];
  });
  const file = join(DIST, path.endsWith("/") ? `${path}index.html` : path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
  if (index) written.push(path);
}

// Keeps a retired URL working by sending visitors to its replacement.
async function redirect(from, to) {
  const file = join(DIST, from);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    `<!doctype html><meta charset="utf-8"><title>${SITE_NAME}</title><link rel="canonical" href="${SITE_URL}${to}"><meta http-equiv="refresh" content="0; url=${to}"><a href="${to}">Continue</a>\n`,
  );
}

await rm(DIST, { recursive: true, force: true });
await cp(join(ROOT, "public"), DIST, { recursive: true });

await write(
  "/",
  {
    title: SITE_NAME,
    description: "Whiture Applications makes board games, puzzles, calendars and reading apps in Tamil, Hindi and English for iPhone and Android.",
    body: homePage(),
  },
  { isHome: true },
);
await write("/games/", groupPage("games"));
await write("/apps/", groupPage("apps"));
for (const cat of CATEGORIES) await write(cat.path, categoryPage(cat));
for (const app of apps) await write(app.path, appPage(app));

const files = (await readdir(join(SRC, "pages"))).filter((f) => f.endsWith(".html")).sort();
for (const file of files) {
  const page = staticPage(parsePage(await readFile(join(SRC, "pages", file), "utf8"), file));
  if (file === "404.html") await write("/404.html", page, { index: false });
  else await write(`/p/${file}`, page);
}

await redirect("/p/home.html", "/");
await redirect("/p/1.html", "/p/board-games.html");

await writeFile(
  join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${written
    .map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`)
    .join("\n")}\n</urlset>\n`,
);
await writeFile(join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log(`Built ${written.length + 1} pages (${apps.length} apps) into dist/`);
