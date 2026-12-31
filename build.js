// Bouwt de publiceerbare HTML-bestanden in de repo-root op uit de
// bronbestanden in /src en de gedeelde stukken in /partials.
//
// Gebruik:  node build.js            (bouwt alleen posts die al gepubliceerd
//                                      mogen zijn, zie hieronder)
//           node build.js --alles    (bouwt ook toekomstige posts, handig
//                                      om ze lokaal te kunnen bekijken)
//
// Werking: elk bestand in /src wordt gekopieerd naar dezelfde plek in de
// repo-root, waarbij elke marker <!-- INCLUDE:naam --> wordt vervangen door
// de inhoud van /partials/naam.html. In een partial wordt {{root}} vervangen
// door het juiste padvoorvoegsel ("" in de root, "../" in posts/), zodat
// links als {{root}}index.html overal kloppen. Daarnaast wordt {{deel-url}}
// vervangen door het URL-gecodeerde webadres van de pagina zelf, en
// {{deel-tekst}} door titel plus webadres (voor de WhatsApp-deelknop in de
// footer, als reserve zonder JavaScript).
//
// Voorbereide posts: een post in src/posts kan in de <head> een regel
// <meta name="publicatiedatum" content="JJJJ-MM-DD"> krijgen. Staat die
// datum in de toekomst, dan bestaat de post gewoon in de repo maar bouwt
// dit script 'm (nog) niet: geen pagina in /posts, geen kaart op de
// homepage, geen regel in sitemap.xml, geen pin in places.json. Zodra de
// datum is aangebroken, neemt de eerstvolgende build de post vanzelf mee.
// Geen publicatiedatum-regel? Dan wordt de post gewoon meteen gebouwd,
// zoals voorheen.
//
// Het kopieersjabloon src/posts/_template.html wordt nooit gebouwd: het is
// alleen het startpunt voor een nieuwe post en hoort niet op de live site.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const bronmap = path.join(__dirname, "src");
const partialsmap = path.join(__dirname, "partials");
const alles = process.argv.includes("--alles");

// Vanaf hoeveel live korte tips de rij Soort (Alles / Verhalen / Tips)
// verschijnt op de homepage en de kaartpagina. Met minder tips voegt dat
// filter weinig toe en neemt het vooral ruimte in boven de verhalen. Onder
// deze drempel is het label "Even langs" op een tippagina ook gewone tekst
// in plaats van een link naar /?formaat=tip. De dagelijkse build zet de rij
// vanzelf aan zodra de zoveelste tip live staat; daar is geen commit voor
// nodig.
const SOORT_VANAF_TIPS = 5;

// Leest een tekstbestand en zet Windows-regeleinden (CRLF) meteen om naar
// gewone regeleinden (LF). Alle zoekpatronen in dit script rekenen op LF;
// zonder deze stap vonden ze in een bestand met CRLF stilletjes niets, en
// verdwenen bijvoorbeeld het broodkruimelpad, de Leestips en de og-tags
// (zie AUDIT.md, B1). Zo maakt het niet uit hoe een bestand op schijf staat.
function leesTekst(bestand) {
  return fs.readFileSync(bestand, "utf8").replace(/\r\n/g, "\n");
}

// Schrijft een gebouwd bestand weg, gegarandeerd met LF-regeleinden: de build
// schrijft zelf nooit CRLF, ook niet als er ergens toch een doorheen glipt.
function schrijfTekst(bestand, inhoud) {
  fs.writeFileSync(bestand, inhoud.replace(/\r\n/g, "\n"));
}

// "Vandaag" in Nederlandse tijd, als JJJJ-MM-DD — zodat de vergelijking
// klopt ongeacht in welke tijdzone dit script draait (bijv. GitHub Actions
// draait in UTC). Het gaat hier om publicatiedagen, niet -tijdstippen.
function vandaagISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date());
}
const vandaag = vandaagISO();

// De volledige huisstijl wordt in elke pagina geplakt (in plaats van een
// los te downloaden css-bestand): dat scheelt een blokkerende download
// vóór de eerste weergave. assets/style.css blijft de enige bron — na een
// wijziging daarin dus wel opnieuw builden.
const stijl = leesTekst(path.join(__dirname, "assets", "style.css")).trimEnd();
const stijlLink = /<link rel="stylesheet" href="(?:\.\.\/)*assets\/style\.css">/;

// Lees alle partials één keer in; haal witruimte aan het einde weg zodat de
// marker (die op zijn eigen regel staat) netjes vervangen wordt.
const partials = {};
for (const bestand of fs.readdirSync(partialsmap)) {
  if (bestand.endsWith(".html")) {
    const naam = bestand.slice(0, -".html".length);
    partials[naam] = leesTekst(path.join(partialsmap, bestand)).trimEnd();
  }
}

// Verzamel alle HTML-bestanden in /src (ook in submappen zoals src/posts).
function verzamelHtml(map) {
  let lijst = [];
  for (const item of fs.readdirSync(map, { withFileTypes: true })) {
    const volledig = path.join(map, item.name);
    if (item.isDirectory()) {
      lijst = lijst.concat(verzamelHtml(volledig));
    } else if (item.name.endsWith(".html")) {
      lijst.push(volledig);
    }
  }
  return lijst;
}

const SITE = "https://rotterdambyferry.nl/";

// Eerste ronde: welke posts hebben een publicatiedatum in de toekomst?
// Die basenamen (zonder .html, bv. "pleinbios") komen in verborgenPosts en
// worden verderop overal geweerd: eigen pagina, homepagekaart, sitemap en
// places.json.
const verborgenPosts = new Set();
// Publicatiedatums van de afleveringen van Mijn Rotterdam, per bronbestand
// (gevuld door leesAfleveringen, gebruikt door laatsteWijziging).
const mrPublicatiedatums = new Map();
const publicatiedatums = {};
// De publicatiedatums van korte tips (src/tips/*.md) staan apart, zodat een
// tip en een voorbereid verhaal met dezelfde naam elkaars datum niet
// overschrijven. Gevuld door leesTips() verderop.
const tipPublicatiedatums = {};
for (const bronbestand of verzamelHtml(bronmap)) {
  const relatief = path.relative(bronmap, bronbestand);
  const delen = relatief.split(path.sep);
  if (delen[0] !== "posts" || delen[1] === "_template.html") continue;
  const naam = delen[1].slice(0, -".html".length);
  const inhoud = leesTekst(bronbestand);
  const match = inhoud.match(/<meta name="publicatiedatum" content="(\d{4}-\d{2}-\d{2})">/);
  if (!match) continue;
  publicatiedatums[naam] = match[1];
  if (!alles && match[1] > vandaag) {
    verborgenPosts.add(naam);
  }
}

// Herkent of een stuk tekst (een kaartje op de homepage, een <url>-blok in
// de sitemap) bij een verborgen post hoort, puur op bestandsnaam — zo maakt
// het niet uit of een link met een schuine streep of backslash geschreven is.
function hoortBijVerborgenPost(stuk) {
  for (const naam of verborgenPosts) {
    if (stuk.includes(`${naam}.html`)) return true;
  }
  return false;
}

// Commits die de hele site tegelijk raakten zonder dat de inhoud van een
// pagina echt veranderde (opmaak, techniek, audit-sweeps). Die staan in
// .lastmod-negeer (één commit-hash per regel, # = toelichting) en tellen
// niet mee voor <lastmod> en dateModified: Google wil daar alleen de datum
// van een echte inhoudswijziging zien. Vergelijkbaar met git's eigen
// .git-blame-ignore-revs. Korte en lange hashes werken allebei.
const negeerCommits = (() => {
  const bestand = path.join(__dirname, ".lastmod-negeer");
  if (!fs.existsSync(bestand)) return [];
  return leesTekst(bestand)
    .split("\n")
    .map((regel) => regel.replace(/#.*/, "").trim().toLowerCase())
    .filter(Boolean);
})();
function isNegeerCommit(hash) {
  return negeerCommits.some((n) => hash.startsWith(n) || n.startsWith(hash));
}

// Datum van de laatste git-commit die dit bronbestand echt inhoudelijk
// raakte (voor <lastmod> in de sitemap en dateModified in de JSON-LD):
// commits uit .lastmod-negeer worden overgeslagen. Raakten alleen zulke
// commits het bestand, dan telt de oudste commit (het ontstaan van het
// bestand). --follow zodat ook commits van vóór een verhuizing (zoals naar
// src/) meetellen. Valt terug op vandaag als het bestand nog niet gecommit
// is, of als git om wat voor reden dan ook niet beschikbaar is. Regels
// splitsen op \r?\n, zodat een Windows-regeleinde (\r) nooit aan een datum
// blijft plakken. Gememoized zodat git per bestand maar één keer draait.
const laatsteWijzigingCache = new Map();
function laatsteGitWijziging(bronbestand) {
  if (laatsteWijzigingCache.has(bronbestand)) return laatsteWijzigingCache.get(bronbestand);
  let datum = vandaag;
  try {
    const regels = execFileSync(
      "git",
      ["log", "--follow", "--date=format:%Y-%m-%d", "--format=%H %cd", "--", bronbestand],
      { cwd: __dirname, encoding: "utf8" }
    )
      .split(/\r?\n/)
      .map((regel) => regel.trim())
      .filter(Boolean)
      .map((regel) => {
        const [hash, dag] = regel.split(" ");
        return { hash, dag };
      });
    if (regels.length) {
      const echt = regels.find(({ hash }) => !isNegeerCommit(hash));
      datum = (echt || regels[regels.length - 1]).dag;
    }
  } catch {
    datum = vandaag;
  }
  laatsteWijzigingCache.set(bronbestand, datum);
  return datum;
}

// Wijzigingsdatum van een pagina: de laatste echte git-wijziging, maar nooit
// eerder dan de publicatiedatum (de eigen publicatiedatum-meta, of anders
// de datum waarop de post aan git is toegevoegd). Een voorbereide post die
// op 1 oktober is gecommit en op 10 oktober verschijnt, krijgt dus 10
// oktober en niet een datum van vóór zijn eigen verschijning.
function laatsteWijziging(bronbestand) {
  const gitDatum = laatsteGitWijziging(bronbestand);
  const bronsoort = path.relative(bronmap, bronbestand).split(path.sep)[0];
  // Mijn Rotterdam: een vooraf klaargezette aflevering krijgt, net als een
  // verhaal, nooit een datum van voor haar publicatiedatum.
  if (bronsoort === "mijn-rotterdam") {
    const publicatie = mrPublicatiedatums.get(bronbestand);
    return publicatie && publicatie > gitDatum ? publicatie : gitDatum;
  }
  if (!["posts", "tips"].includes(bronsoort)) return gitDatum;
  const publicatie = publicatiedatum(bronbestand);
  return publicatie > gitDatum ? publicatie : gitDatum;
}

// Publicatiedatum van een post: de eigen publicatiedatum-meta, of anders de
// vroegste git-commit (eersteWijziging hieronder). Zelfde regel als
// datePublished in de JSON-LD en de volgorde van de Leestips.
function publicatiedatum(bronbestand) {
  const naam = path.basename(bronbestand).replace(/\.(html|md)$/, "");
  const lijst = bronbestand.endsWith(".md") ? tipPublicatiedatums : publicatiedatums;
  return lijst[naam] || eersteWijziging(bronbestand);
}

// Datum waarop dit bronbestand voor het eerst aan git is toegevoegd: voor
// datePublished in de JSON-LD, de Leestips-volgorde en de lastmod van de
// homepage, als de post zelf geen publicatiedatum-meta heeft. Gememoized,
// zelfde principe als laatsteWijziging hierboven. git log geeft nieuw naar
// oud, dus de laatste regel is de oudste.
const eersteWijzigingCache = new Map();
function eersteWijziging(bronbestand) {
  if (eersteWijzigingCache.has(bronbestand)) return eersteWijzigingCache.get(bronbestand);
  let datum;
  try {
    // Niet met --follow: dat zoekt ook naar kopieën, en ziet een nieuwe post
    // (een kopie van _template.html of van een andere post) dan als
    // voortzetting van dat bestand, met diens oude datum. In plaats daarvan:
    // de commits die het bestand toevoegden (--diff-filter=A), zowel op de
    // plek in src/ als op de oude plek in de repo-root (van vóór de
    // verhuizing naar src/ in juli 2026), en daarvan de oudste.
    // Met schuine strepen, ook op Windows, zodat git het pad zeker herkent.
    const relatief = path.relative(bronmap, bronbestand).split(path.sep).join("/");
    const regels = execFileSync(
      "git",
      [
        "log",
        "--diff-filter=A",
        "--format=%cd",
        "--date=format:%Y-%m-%d",
        "--",
        "src/" + relatief,
        relatief,
      ],
      { cwd: __dirname, encoding: "utf8" }
    ).trim();
    const lijst = regels ? regels.split(/\r?\n/).map((regel) => regel.trim()) : [];
    datum = lijst.length ? lijst[lijst.length - 1] : vandaag;
  } catch {
    datum = vandaag;
  }
  eersteWijzigingCache.set(bronbestand, datum);
  return datum;
}

// Alle plekken uit src/places.json, één keer ingelezen als echte JSON. De
// opmaak van het bestand (spaties, tabs, alles op één regel) maakt dus niet
// uit. Is het bestand kapot, dan stopt de build met een duidelijke melding in
// plaats van een halve of lege kaart te publiceren.
function leesPlekken() {
  let data;
  try {
    data = JSON.parse(leesTekst(path.join(bronmap, "places.json")));
  } catch (fout) {
    throw new Error(
      `src/places.json is geen geldige JSON (${fout.message}). Controleer komma's, aanhalingstekens en haakjes.`
    );
  }
  if (!Array.isArray(data)) {
    throw new Error("src/places.json moet een lijst van plekken zijn: beginnen met [ en eindigen met ].");
  }
  return data;
}
const allePlekken = leesPlekken();

// Plekken die al gepubliceerd mogen worden (dezelfde verborgen-postscheck als
// hierboven), voor de "Misschien vind je dit ook leuk"-sectie onderaan elke
// post en voor de gepubliceerde places.json. Op postpad ("posts/naam.html")
// omdat dat exact overeenkomt met het al berekende relatiefUrl van elke post.
const livePlekken = allePlekken.filter((plek) => !(plek.post && hoortBijVerborgenPost(plek.post)));
const plekPerPost = new Map(livePlekken.filter((plek) => plek.post).map((plek) => [plek.post, plek]));

// "Misschien vind je dit ook leuk": welke posts onder welke post komen. Dit
// wordt één keer voor alle posts samen berekend, zodat de links eerlijk over
// alle posts verdeeld worden, in plaats van dat elke post los van de rest
// dezelfde paar favorieten kiest. Werking:
//  - Relevantie per paar: +2 zelfde gebied, +1 gedeelde categorie, +0,5
//    aangrenzend gebied (zie BUURGEBIEDEN).
//  - In AANTAL_VERWANT rondes kiest elke post (op alfabet van bestandsnaam)
//    er telkens één bij. Voorkeur, in deze volgorde: posts die het plafond
//    nog niet bereikt hebben, dan de hoogste relevantie, dan de minste
//    inkomende links tot nu toe, dan alfabetisch.
//  - Het plafond is het eerlijke aandeel: het totale aantal links gedeeld
//    door het aantal posts. Omdat elke post er evenveel geeft, komt dat op
//    AANTAL_VERWANT uit (alleen bij minder dan vier posts lager), ook bij
//    15 of 20 posts.
//  - Geen datums of git: dezelfde posts geven altijd dezelfde uitkomst, ook
//    als de volgorde in places.json verandert.
const AANTAL_VERWANT = 3;
const BUURGEBIEDEN = {
  centrum: ["noord", "oost", "zuid", "west"],
  noord: ["centrum", "oost", "west"],
  oost: ["centrum", "noord", "zuid"],
  zuid: ["centrum", "oost", "west", "maasvlakte"],
  west: ["centrum", "noord", "zuid", "maasvlakte"],
  maasvlakte: ["zuid", "west"],
};

function relevantie(bron, doel) {
  const zelfdeGebied = doel.gebied === bron.gebied;
  const buurgebied = !zelfdeGebied && (BUURGEBIEDEN[bron.gebied] || []).includes(doel.gebied);
  const gedeeldeCategorie = doel.categorie.some((c) => bron.categorie.includes(c));
  return (zelfdeGebied ? 2 : 0) + (gedeeldeCategorie ? 1 : 0) + (buurgebied ? 0.5 : 0);
}

// Gewone tekenvolgorde in plaats van localeCompare, zodat de uitkomst niet
// afhangt van de taalinstellingen van de computer (lokaal vs. GitHub).
const alfabetisch = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function verdeelVerwantePosts() {
  const posts = [...plekPerPost.values()].sort((a, b) => alfabetisch(a.post, b.post));
  const keuzes = new Map(posts.map((plek) => [plek.post, []]));
  if (posts.length < 2) return keuzes;

  const perPost = Math.min(AANTAL_VERWANT, posts.length - 1);
  const plafond = Math.ceil((posts.length * perPost) / posts.length);
  const inkomend = new Map(posts.map((plek) => [plek.post, 0]));

  for (let ronde = 0; ronde < perPost; ronde++) {
    for (const bron of posts) {
      const gekozen = keuzes.get(bron.post);
      const [beste] = posts
        .filter((doel) => doel !== bron && !gekozen.includes(doel))
        .map((doel) => ({
          doel,
          vol: inkomend.get(doel.post) >= plafond ? 1 : 0,
          score: relevantie(bron, doel),
          inkomend: inkomend.get(doel.post),
        }))
        .sort(
          (a, b) =>
            a.vol - b.vol || b.score - a.score || a.inkomend - b.inkomend || alfabetisch(a.doel.post, b.doel.post)
        );
      gekozen.push(beste.doel);
      inkomend.set(beste.doel.post, inkomend.get(beste.doel.post) + 1);
    }
  }
  return keuzes;
}
const verwantePerPost = verdeelVerwantePosts();

// Smalle post-foto's herkennen: op desktop wordt een post-foto begrensd tot
// 75vh hoogte (zie ".post-foto img" in style.css), waardoor een staande of
// vierkante foto smaller uitvalt dan de leeskolom (640px, dezelfde breedte
// als het "sizes"-attribuut van elke foto). Zonder extra opmaak oogt die
// overgebleven witruimte als een gat. MAX_HOOGTE is een vaste inschatting
// van 75vh op een gebruikelijk bureaubladscherm (~800px hoog); dat hoeft niet
// exact te kloppen met elk beeldscherm, het is alleen om vooraf te bepalen
// welke foto's de "smal"-klasse (met een rustig kadertje) verdienen.
const MAX_HOOGTE = 600;
const KOLOM_BREEDTE = 640;
function markeerSmallePostFotos(inhoud) {
  return inhoud.replace(/<figure class="post-foto">\s*<img\b[^>]*>/g, (heel) => {
    const breedteMatch = heel.match(/\bwidth="(\d+)"/);
    const hoogteMatch = heel.match(/\bheight="(\d+)"/);
    if (!breedteMatch || !hoogteMatch) return heel;
    const voorspeldeBreedte = (Number(breedteMatch[1]) / Number(hoogteMatch[1])) * MAX_HOOGTE;
    if (voorspeldeBreedte >= KOLOM_BREEDTE) return heel;
    return heel.replace('<figure class="post-foto">', '<figure class="post-foto smal">');
  });
}

// Zoekt binnen `inhoud` de eerste <img> die matcht op `containerRegex` (bijv.
// de hero-foto of de bovenste artikelfoto) en geeft de src/srcset/sizes-
// attributen terug zoals ze daar al staan — die paden zijn al relatief aan
// dezelfde pagina, dus hoeven niet aangepast te worden voor de preload-link
// die verderop in dezelfde <head> komt. Geeft null als er geen match is.
function eersteAfbeelding(inhoud, containerRegex) {
  const match = inhoud.match(containerRegex);
  if (!match) return null;
  const attrs = match[1];
  const src = (attrs.match(/\bsrc="([^"]+)"/) || [])[1];
  if (!src) return null;
  const srcset = (attrs.match(/\bsrcset="([^"]+)"/) || [])[1];
  const sizes = (attrs.match(/\bsizes="([^"]+)"/) || [])[1];
  return { src, srcset, sizes };
}

// Bouwt de preload-hints voor de <head>: de twee kritieke lettertypen (op
// elke pagina, ze worden overal gebruikt voor tekst boven de vouw) en de
// bovenste/grootste afbeelding van de pagina (LCP-kandidaat: de hero-foto op
// de homepage, de hoofdfoto bij een post). Zonder preload ontdekt de browser
// deze bronnen pas nadat hij door het hele inline stijlblok heen is — met
// preload al meteen bij het parsen van de <head>. Geen afbeelding-preload op
// pagina's zonder duidelijke hero-foto (over.html, kaart.html).
// De foto-preload krijgt fetchpriority="high": anders start de browser deze
// download met normale prioriteit, nog vóór hij bij de <img> (die zelf wél
// fetchpriority="high" heeft) aankomt. Bij een post telt de eerste foto,
// of die nu class="foto" heeft of (zoals bij DÂK en Station Bergweg)
// class="post-foto".
function preloadHtml(root, relatief, inhoud) {
  const regels = [
    `  <link rel="preload" as="font" type="font/woff2" href="${root}assets/fonts/archivo-latin.woff2" crossorigin>`,
    `  <link rel="preload" as="font" type="font/woff2" href="${root}assets/fonts/source-serif-4-latin.woff2" crossorigin>`,
  ];

  let afbeelding = null;
  if (relatief === "index.html") {
    afbeelding = eersteAfbeelding(inhoud, /<img class="hero-foto"[^>]*\bid="hero-foto"([^>]*)>/);
  } else if (relatief.startsWith("posts" + path.sep)) {
    afbeelding = eersteAfbeelding(inhoud, /<figure class="(?:foto|post-foto|tip-foto tip-foto-1)">\s*<img\b([^>]*)>/);
  } else if (relatief.startsWith("mijn-rotterdam" + path.sep)) {
    // Aflevering: het portret. Rubriekpagina: het portret van de nieuwste.
    afbeelding = eersteAfbeelding(inhoud, /<(?:figure class="mr-portret">\s*<picture>(?:\s*<source\b[^>]*>)?|a class="mr-nieuwste-foto"[^>]*>)\s*<img\b([^>]*)>/);
    // Aflevering met een liggende foto voor de computer: twee preloads met
    // elk hun eigen breedte, anders haalt een computer ook het portret op.
    const bron = inhoud.match(/<figure class="mr-portret">\s*<picture>\s*<source\b([^>]*)>/);
    if (afbeelding && bron) {
      const media = (bron[1].match(/\bmedia="([^"]+)"/) || [])[1];
      const srcset = (bron[1].match(/\bsrcset="([^"]+)"/) || [])[1];
      const sizes = (bron[1].match(/\bsizes="([^"]+)"/) || [])[1];
      if (media && srcset) {
        regels.push(
          `  <link rel="preload" as="image" media="${media}" imagesrcset="${srcset}"${sizes ? ` imagesizes="${sizes}"` : ""} fetchpriority="high">`,
          `  <link rel="preload" as="image" media="not all and ${media}" href="${afbeelding.src}"${afbeelding.srcset ? ` imagesrcset="${afbeelding.srcset}"` : ""}${afbeelding.sizes ? ` imagesizes="${afbeelding.sizes}"` : ""} fetchpriority="high">`
        );
        afbeelding = null;
      }
    }
  }
  if (afbeelding) {
    const srcsetAttr = afbeelding.srcset ? ` imagesrcset="${afbeelding.srcset}"` : "";
    const sizesAttr = afbeelding.sizes ? ` imagesizes="${afbeelding.sizes}"` : "";
    regels.push(
      `  <link rel="preload" as="image" href="${afbeelding.src}"${srcsetAttr}${sizesAttr} fetchpriority="high">`
    );
  }

  return regels.join("\n");
}

// Bouwt het HTML-blok met de gerelateerde posts voor de post op
// `relatiefUrl` (gekozen door verdeelVerwantePosts hierboven), of "" als er
// geen eigen plek of geen kandidaten zijn.
function verwanteHtml(relatiefUrl, root) {
  const gekozen = verwantePerPost.get(relatiefUrl) || [];
  if (gekozen.length === 0) return "";

  const items = gekozen
    .map((plek) => {
      const thumb = plek.image
        ? `\n        <span class="thumb"><img src="${root}${plek.image}" alt="" loading="lazy"></span>`
        : "";
      return `      <a class="verwant-item" href="${root}${plek.post}">${thumb}
        <span class="titel">${plek.naam}</span>
        <span class="teaser">${plek.teaser}</span>
      </a>\n`;
    })
    .join("");

  return `\n  <section class="verwant">
    <h2 class="kop">Misschien vind je dit ook leuk</h2>
    <div class="verwant-grid">
${items}    </div>
  </section>\n`;
}

// Bouwt het HTML-blok met de 3 meest recente gepubliceerde posts, voor de
// "Leestips"-sectie op over.html (dezelfde .verwant-component als hierboven,
// dus geen aparte styling nodig). Sorteert op publicatiedatum (de eigen
// publicatiedatum-meta, of anders de vroegste git-commit als een post die
// niet heeft) en respecteert daarmee vanzelf verborgenPosts/livePlekken: een
// post met een datum in de toekomst staat er nooit tussen. Geeft "" terug
// als er (nog) geen enkele post is.
function leestipsHtml(root) {
  const kandidaten = livePlekken
    .filter((plek) => plek.post)
    .map((plek) => {
      const naam = path.basename(plek.post, ".html");
      const datum = publicatiedatum(path.join(bronmap, plek.post));
      return { plek, datum };
    })
    .sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0))
    .slice(0, 3);
  if (kandidaten.length === 0) return "";

  const items = kandidaten
    .map(({ plek }) => {
      const thumb = plek.image
        ? `\n        <span class="thumb"><img src="${root}${plek.image}" alt="" loading="lazy"></span>`
        : "";
      return `      <a class="verwant-item" href="${root}${plek.post}">${thumb}
        <span class="titel">${plek.naam}</span>
        <span class="teaser">${plek.teaser}</span>
      </a>\n`;
    })
    .join("");

  return `  <section class="verwant">
    <h2 class="kop">Leestips</h2>
    <div class="verwant-grid">
${items}    </div>
  </section>\n\n`;
}

// "Alle plekken op een rij" onder de kaart op kaart.html: elke plek met een
// echte post als gewone link, gegroepeerd per gebied. Staat gewoon in de
// HTML, dus ook zichtbaar zonder JavaScript en vindbaar voor Google (de pins
// en popups op de kaart zelf ontstaan pas via JavaScript). Gebieden zonder
// plekken worden overgeslagen; binnen een gebied op alfabet. Respecteert via
// livePlekken vanzelf de publicatiedatum, en een plek waarvan het
// postbestand niet bestaat (tikfout in "post") komt er niet in.
const CATEGORIE_LABELS = {
  restaurant: "Restaurant",
  lunchplek: "Lunchplek",
  "bruine-kroeg": "Bruine kroeg",
  kidsproof: "Kidsproof",
  delicatessen: "Delicatessen",
  foodhal: "Foodhal",
  borrelplek: "Borrelplek",
  "dagje-uit": "Dagje uit",
};
const GEBIED_VOLGORDE = ["centrum", "noord", "oost", "zuid", "west", "maasvlakte"];

// De labels boven een post (categorie en gebied) als link naar de homepage,
// alvast gefilterd: "Kidsproof" gaat naar /?categorie=kidsproof en het
// groene gebiedlabel naar /?gebied=maasvlakte (net als het broodkruimelpad).
// In src/ blijven het gewone <span class="tag">-labels; de build maakt er
// links van, zodat oude en nieuwe posts vanzelf meedoen. Een label dat niet
// als categorie of gebied bestaat (tikfout) blijft een gewoon label, met een
// waarschuwing; een niet-ingevulde [invulplek] uit het sjabloon wordt
// stilzwijgend overgeslagen.
const CATEGORIE_SLUGS = Object.fromEntries(
  Object.entries(CATEGORIE_LABELS).map(([slug, label]) => [label.toLowerCase(), slug])
);

function klikbareLabels(inhoud, relatief) {
  return inhoud.replace(/<div class="tags">[\s\S]*?<\/div>/, (blok) =>
    blok.replace(/<span class="tag( gebied)?">([^<]+)<\/span>/g, (label, isGebied, tekst) => {
      const sleutel = tekst.trim().toLowerCase();
      if (sleutel.startsWith("[")) return label;
      const soort = isGebied ? "gebied" : "categorie";
      const waarde = isGebied ? (GEBIED_VOLGORDE.includes(sleutel) ? sleutel : null) : CATEGORIE_SLUGS[sleutel];
      if (!waarde) {
        console.warn(`⚠ ${relatief}: label "${tekst.trim()}" is geen bekende ${soort}, blijft een gewoon label`);
        return label;
      }
      return `<a class="tag${isGebied || ""}" href="/?${soort}=${waarde}">${tekst}<span class="visueel-verborgen">, meer verhalen</span></a>`;
    })
  );
}

// Tekst veilig in HTML zetten: een & of aanhalingsteken in een plaatsnaam
// kan zo de pagina niet breken.
function htmlTekst(tekst) {
  return String(tekst).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Ook de live korte tips staan in de lijst, als gewone link tussen de
// verhalen, met "Even langs" achter de categorieën in de grijze regel.
function plekkenlijstHtml(root) {
  const plekken = [
    ...livePlekken.filter((plek) => plek.post && fs.existsSync(path.join(bronmap, plek.post))),
    ...liveTips.map((tip) => tipPlekPerPost.get(tip.post)),
  ];
  if (plekken.length === 0) return "";

  // Onbekende gebieden (nog niet in GEBIED_VOLGORDE) komen achteraan, zodat
  // een nieuwe plek nooit stilletjes uit de lijst valt.
  const gebiedVan = (plek) => plek.gebied || "overig";
  const extra = [...new Set(plekken.map(gebiedVan))].filter((g) => !GEBIED_VOLGORDE.includes(g)).sort(alfabetisch);
  const label = (categorie) => CATEGORIE_LABELS[categorie] || gebiedLabel(categorie.replace(/-/g, " "));

  const groepen = [...GEBIED_VOLGORDE, ...extra]
    .map((gebied) => {
      const inGebied = plekken
        .filter((plek) => gebiedVan(plek) === gebied)
        .sort((a, b) => a.naam.localeCompare(b.naam, "nl", { sensitivity: "base" }) || alfabetisch(a.post, b.post));
      if (inGebied.length === 0) return "";
      const items = inGebied
        .map(
          (plek) =>
            `          <li><a href="${root}${plek.post}"><span class="naam">${htmlTekst(plek.naam)}</span> <span class="soort">${[...plek.categorie.map(label), ...(plek.formaat === "tip" ? ["Even langs"] : [])].join(" &middot; ")}</span></a></li>\n`
        )
        .join("");
      return `      <div class="plekkenlijst-groep">
        <h3>${gebiedLabel(gebied)}</h3>
        <ul>
${items}        </ul>
      </div>\n`;
    })
    .join("");

  return `  <section class="plekkenlijst" aria-labelledby="plekkenlijst-kop">
    <h2 class="kop" id="plekkenlijst-kop">Alle plekken op een rij</h2>
    <div class="plekkenlijst-groepen">
${groepen}    </div>
  </section>\n`;
}

// ---------- Korte tips: "Even langs" (src/tips/*.md) ----------
// Naast de verhalen (src/posts/*.html) kent de site korte tips: een plek die
// het noemen waard is, maar geen volledig verhaal krijgt. Eén tip is één
// tekstbestand in src/tips/, met bovenaan vaste velden tussen twee regels
// "---" en daaronder de tekst (alinea's gescheiden door een lege regel).
// Kopieer src/tips/_sjabloon.md om te beginnen. Bestanden die met "_"
// beginnen worden nooit gebouwd.
//
// Uit dat ene bestand maakt de build: de tippagina op /posts/<naam>.html
// (zelfde adres als een verhaal, zodat een tip later op dezelfde URL kan
// uitgroeien tot een verhaal), de regel in sitemap.xml, de og-tags, het
// JSON-LD (met adres en coördinaten), het broodkruimelpad, het blok
// "Misschien vind je dit ook leuk" en de pin in places.json (met
// formaat "tip"). Er hoeft dus niets met de hand in src/places.json.
//
// Titel voor Google: het optionele veld "seotitel" (sinds november 2026).
// Ingevuld wordt dat de <title>, zonder het achtervoegsel " | Rotterdam by
// Ferry" (net als bij Little Italy: anders kapt Google de titel af), en
// daarmee ook og:title, twitter:title, de JSON-LD headline en de
// WhatsApp-deeltekst. De H1, de tipkaart op de homepage, de pin en popup op
// de kaart, de plekkenlijst, places.json en het broodkruimelpad (zichtbaar
// en in het BreadcrumbList-schema) houden de korte "titel". Leeg: de
// <title> blijft "titel | Rotterdam by Ferry", zoals altijd.
//
// Bestaat er ook een verhaal met dezelfde naam (src/posts/<naam>.html) dat
// al live is, dan wint het verhaal en wordt de tip overgeslagen, met een
// waarschuwing. Heeft dat verhaal nog een publicatiedatum in de toekomst,
// dan blijft de tip tot die dag gewoon online (ook met een waarschuwing);
// vanaf die dag neemt het verhaal de plek op hetzelfde adres over.
//
// Foutmeldingen die de build stoppen (anders komt er een kapotte pagina
// online): ontbrekende of ongeldige titel, gebied, categorie, bezocht,
// lat/lon, foto's of alt-teksten, een foto die niet in assets/img staat, een
// ongeldige publicatiedatum, een bezoekmaand in de toekomst. Waarschuwingen
// (de build gaat door): meer dan TIP_MAX_WOORDEN woorden, een
// gedachtestreepje, geen straat, geen seotitel, een <title> langer dan
// TIP_MAX_TITEL tekens, een seotitel die zelf op " | Rotterdam by Ferry"
// eindigt (dat stuk haalt de build weg), een seotitel, omschrijving of teaser
// tussen aanhalingstekens, een teaser langer dan TIP_MAX_TEASER tekens, en
// een automatische omschrijving korter dan TIP_MIN_OMSCHRIJVING tekens. Een
// teaser met < of > stopt de build.
const tipsmap = path.join(bronmap, "tips");
const TIP_MAX_WOORDEN = 150;
// Ongeveer zoveel tekens toont Google van een titel; daarna wordt hij
// afgekapt.
const TIP_MAX_TITEL = 60;
// Korter dan dit is een automatische omschrijving te mager voor Google (zo
// had De Kleine Kapitein eerst maar één korte zin).
const TIP_MIN_OMSCHRIJVING = 100;
// Zoveel tekens past er netjes in de popup op de kaart (de zin onder de naam
// van de plek). Geldt voor de eerste zin van de tekst én voor het veld teaser.
const TIP_MAX_TEASER = 110;
const ACHTERVOEGSEL = " | Rotterdam by Ferry";
// Een waarde die met een aanhalingsteken begint én eindigt ('...' of "..."),
// ook de typografische van een telefoon.
const TUSSEN_AANHALINGSTEKENS = /^["'“”‘’„‚].*["'“”‘’]$/;
const MAANDEN = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];
const GEDACHTESTREEPJE = /[\u2013\u2014]|&[mn]dash;/;
const TIP_VELDEN = [
  "titel", "seotitel", "omschrijving", "teaser", "gebied", "categorie", "bezocht", "straat", "postcode", "lat", "lon",
  "foto1", "alt1", "foto2", "alt2", "deelfoto", "publicatiedatum", "website", "openingstijden", "instagram_url", "noindex",
];
// Een link in de tekst: [linktekst](https://...). Het adres mag zelf één
// paar haakjes bevatten (bv. Wikipedia-links).
const TIP_LINK = /\[([^\]]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/;
const TIP_LINK_ALLE = new RegExp(TIP_LINK.source, "g");

// Leest de velden en de tekst uit een tipbestand. Geeft { velden, tekst }.
function leesTipBestand(bestand, bekendeVelden = TIP_VELDEN, sjabloon = "src/tips/_sjabloon.md") {
  const inhoud = leesTekst(bestand);
  // Ruim: een lege regel bovenaan of spaties achter "---" (gebeurt snel in
  // Kladblok) mogen. Het BOM-teken (\uFEFF) dat sommige editors vooraan
  // zetten, wordt overgeslagen.
  const match = inhoud.match(/^\uFEFF?\s*---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/);
  if (!match) {
    throw new Error(
      `${path.relative(__dirname, bestand)}: bovenaan ontbreken de velden tussen twee regels "---". Kopieer ${sjabloon} en vul dat in.`
    );
  }
  const velden = {};
  const dubbel = new Set();
  for (const regel of match[1].split("\n")) {
    if (!regel.trim() || regel.trim().startsWith("#")) continue;
    const dubbelepunt = regel.indexOf(":");
    if (dubbelepunt === -1) continue;
    const sleutel = regel.slice(0, dubbelepunt).trim().toLowerCase();
    const waarde = regel.slice(dubbelepunt + 1).trim();
    if (waarde === "") continue;
    if (sleutel in velden) dubbel.add(sleutel);
    velden[sleutel] = waarde;
  }
  // Een veld dat twee keer ingevuld is, wordt niet stilletjes overschreven:
  // de onderste ingevulde waarde telt, met een melding. (Lege regels zoals
  // "omschrijving:" uit het sjabloon tellen niet mee.)
  for (const sleutel of dubbel) {
    console.warn(
      `⚠ ${path.relative(__dirname, bestand).split(path.sep).join("/")}: het veld "${sleutel}" is twee keer ingevuld; de onderste ingevulde waarde telt.`
    );
  }
  for (const sleutel of Object.keys(velden)) {
    if (!bekendeVelden.includes(sleutel)) {
      const bedoeld = bekendeVelden.find((v) => v === sleutel.replace(/[- ]/g, "_"));
      console.warn(
        `⚠ ${path.relative(__dirname, bestand).split(path.sep).join("/")}: onbekend veld "${sleutel}" wordt genegeerd${bedoeld ? ` (bedoel je "${bedoeld}"?)` : ""}.`
      );
    }
  }
  return { velden, tekst: match[2].trim() };
}

// Tekst van een tip naar HTML-alinea's. Ondersteunt alleen links in de vorm
// [linktekst](https://...), die (zoals alle links in lopende tekst op deze
// site) in een nieuw tabblad openen. Verder wordt alles veilig als tekst
// neergezet.
function tipAlineas(tekst) {
  return tekst
    .split(/\n\s*\n/)
    .map((alinea) => alinea.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .map((alinea) => {
      const delen = [];
      let rest = alinea;
      let m;
      while ((m = rest.match(TIP_LINK))) {
        delen.push(htmlTekst(rest.slice(0, m.index)));
        delen.push(`<a href="${htmlTekst(m[2])}" target="_blank" rel="noopener">${htmlTekst(m[1])}</a>`);
        rest = rest.slice(m.index + m[0].length);
      }
      delen.push(htmlTekst(rest));
      return delen.join("");
    });
}

// Gewone tekst zonder links (voor het tellen van woorden en de teaser).
function tipPlatteTekst(tekst) {
  return tekst.replace(TIP_LINK_ALLE, "$1").replace(/\s+/g, " ").trim();
}

// Afkortingen waarna een zin niet ophoudt ("Neem bv. de pannenkoek." is één
// zin). Kleine letters; hoofdletters in de tekst maken niet uit.
const AFKORTINGEN = [
  "bv.", "bijv.", "o.a.", "ca.", "m.n.", "d.w.z.", "enz.", "incl.", "excl.",
  "nr.", "vs.", "st.", "dhr.", "mevr.", "t.o.v.",
  // Ook in Rotterdamse straatnamen: Mr. Visserplein, Dr. Molewaterplein,
  // Ds. Jan Scharpstraat.
  "mr.", "dr.", "ds.", "prof.", "a.s.", "i.p.v.", "z.s.m.", "o.b.v.", "max.", "min.", "ong.",
];
// Afkortingen die in de praktijk nooit een zin afsluiten: titels (die staan
// altijd vóór een naam) en woorden als o.a., bv. en t.o.v., waar vaak een
// naam op volgt ("o.a. Kaapse Brouwers", "t.o.v. De Kuip"). Daarna loopt de
// zin altijd door. De overige afkortingen uit AFKORTINGEN (enz., a.s.,
// z.s.m., min., max.) kunnen wel een zin afsluiten; daarna loopt de zin alleen
// door als het volgende stuk met een kleine letter, een cijfer of een euroteken
// begint ("max. 4 personen", "max. €10").
const ALTIJD_DOOR = [
  "st.", "dhr.", "mevr.", "nr.", "mr.", "dr.", "ds.", "prof.",
  "bv.", "bijv.", "o.a.", "m.n.", "d.w.z.", "t.o.v.", "i.p.v.", "o.b.v.", "vs.", "ca.", "ong.", "incl.", "excl.",
];
// Tekens die vóór een woord kunnen staan: haakje en aanhalingstekens, ook
// de typografische van een telefoon („ ‚ “ ‘ ’).
const AANLOOP = "(\"'\u201c\u2018\u2019\u201e\u201a";

// Tekst in zinnen knippen. Alleen een punt, uitroepteken of vraagteken met
// witruimte erachter sluit een zin af, dus tijden als "11.45 tot 12.00" en
// afkortingen als "o.a." blijven heel. Eindigt een stuk op een afkorting uit
// ALTIJD_DOOR, dan hoort het volgende stuk er altijd bij ("Je vindt er o.a.
// Kaapse Brouwers"). Eindigt het op een andere afkorting uit AFKORTINGEN,
// dan alleen als het volgende stuk met een kleine letter, een cijfer of een
// euroteken begint: "Poffertjes, wafels enz. Daarna naar huis" is twee zinnen.
function tipZinnen(tekst) {
  const zinnen = [];
  for (const stuk of tekst.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)) {
    const vorige = zinnen[zinnen.length - 1];
    const laatsteWoord = vorige ? vorige.split(/\s+/).pop().toLowerCase().replace(new RegExp(`^[${AANLOOP}]+`), "") : "";
    const looptDoor =
      ALTIJD_DOOR.includes(laatsteWoord) ||
      (AFKORTINGEN.includes(laatsteWoord) && new RegExp(`^[${AANLOOP}]*[a-z\u00e0-\u00ff0-9\u20ac]`).test(stuk));
    if (vorige && looptDoor) zinnen[zinnen.length - 1] = `${vorige} ${stuk}`;
    else zinnen.push(stuk);
  }
  return zinnen;
}

// Automatische omschrijving of teaser: zoveel hele zinnen (hooguit
// `aantalZinnen`) als er binnen `max` tekens passen. Past zelfs de eerste
// zin niet, dan wordt die op een heel woord afgekapt met "…". Een
// gedachtestreepje wordt een komma (geen streepjes in zichtbare tekst).
function tipSamenvatting(platteTekst, aantalZinnen, max) {
  const schoon = platteTekst.replace(/\s*[\u2013\u2014]\s*/g, ", ");
  const zinnen = tipZinnen(schoon);
  if (zinnen.length === 0) return "";
  for (let aantal = Math.min(aantalZinnen, zinnen.length); aantal >= 1; aantal--) {
    const tekst = zinnen.slice(0, aantal).join(" ");
    if (tekst.length <= max) return tekst;
  }
  return zinnen[0].slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

// Een foto-veld (bv. "de-kleine-kapitein-gevel.jpg") controleren en de
// afmetingen erbij zoeken. Stopt de build als het bestand of een van de
// gevraagde varianten (-mobiel, -kaart) ontbreekt.
function tipFoto(bestandsnaam, bron, veld, varianten) {
  const naam = bestandsnaam.replace(/^assets\/img\//, "");
  if (!/^[a-z0-9_-]+\.jpg$/.test(naam)) {
    throw new Error(`${bron}: ${veld} "${bestandsnaam}" moet een .jpg in assets/img zijn, met alleen kleine letters, cijfers, streepjes en liggende streepjes.`);
  }
  const basis = naam.slice(0, -".jpg".length);
  const groot = path.join(__dirname, "assets", "img", naam);
  const afmeting = jpegAfmetingen(groot);
  if (!afmeting) throw new Error(`${bron}: ${veld}: assets/img/${naam} bestaat niet (of is geen JPEG).`);
  for (const variant of varianten) {
    if (!fs.existsSync(path.join(__dirname, "assets", "img", `${basis}-${variant}.jpg`))) {
      throw new Error(`${bron}: ${veld}: assets/img/${basis}-${variant}.jpg ontbreekt. Maak de verkleinde varianten eerst (zie NIEUWE-POST.md, "Een korte tip").`);
    }
  }
  return { naam, basis, ...afmeting };
}

// Een categorie of gebied mag als slug ("dagje-uit") of als label
// ("Dagje uit") ingevuld worden; hoofdletters maken niet uit.
function tipCategorie(waarde) {
  const sleutel = waarde.trim().toLowerCase();
  if (CATEGORIE_LABELS[sleutel]) return sleutel;
  return CATEGORIE_SLUGS[sleutel] || null;
}

// Alle tips inlezen en controleren. Geeft een lijst tips, inclusief de
// (nog) niet gepubliceerde, met per tip een vlag `verborgen`.
function leesTips() {
  if (!fs.existsSync(tipsmap)) return [];
  const tips = [];
  for (const bestandsnaam of fs.readdirSync(tipsmap).sort(alfabetisch)) {
    if (!bestandsnaam.endsWith(".md") || bestandsnaam.startsWith("_")) continue;
    const bestand = path.join(tipsmap, bestandsnaam);
    const bron = `src/tips/${bestandsnaam}`;
    const naam = bestandsnaam.slice(0, -".md".length);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(naam)) {
      throw new Error(`${bron}: de bestandsnaam wordt het webadres, gebruik alleen kleine letters, cijfers en streepjes (bv. de-kleine-kapitein.md).`);
    }
    // Een verhaal met dezelfde naam dat nog klaarstaat (publicatiedatum in
    // de toekomst): de melding daarover volgt verderop, alleen als de tip
    // zelf al live is.
    let voorbereidVerhaal = null;
    if (fs.existsSync(path.join(bronmap, "posts", `${naam}.html`))) {
      if (!verborgenPosts.has(naam)) {
        console.warn(`⚠ ${bron}: er bestaat ook een verhaal src/posts/${naam}.html. Het verhaal wint, de tip wordt overgeslagen.`);
        continue;
      }
      voorbereidVerhaal = publicatiedatums[naam];
    }
    const { velden, tekst } = leesTipBestand(bestand);
    const verplicht = (veld, uitleg) => {
      if (!velden[veld]) throw new Error(`${bron}: het veld "${veld}" ontbreekt of is leeg (${uitleg}).`);
      return velden[veld];
    };

    const titel = verplicht("titel", "de naam van de plek, bv. De Kleine Kapitein");
    const bezocht = verplicht("bezocht", "maand van je bezoek als JJJJ-MM, bv. 2026-11; alleen plekken waar je zelf bent geweest");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bezocht)) {
      throw new Error(`${bron}: bezocht "${bezocht}" moet de vorm JJJJ-MM hebben, bv. 2026-11.`);
    }
    // Alleen plekken waar Ferry al is geweest: een bezoekmaand in de toekomst
    // kan niet. (Een publicatiedatum in de toekomst mag wel.)
    if (bezocht > vandaag.slice(0, 7)) {
      throw new Error(`${bron}: bezocht ${bezocht} ligt in de toekomst. Vul de maand in waarin je er echt was (deze maand of eerder).`);
    }

    const gebied = verplicht("gebied", `één van: ${GEBIED_VOLGORDE.join(", ")}`).toLowerCase();
    if (!GEBIED_VOLGORDE.includes(gebied)) {
      throw new Error(`${bron}: gebied "${velden.gebied}" bestaat niet. Kies uit: ${GEBIED_VOLGORDE.join(", ")}.`);
    }
    const categorie = verplicht("categorie", "bv. kidsproof, of meerdere met een komma: lunchplek, kidsproof")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => {
        const slug = tipCategorie(c);
        if (!slug) {
          throw new Error(`${bron}: categorie "${c}" bestaat niet. Kies uit: ${Object.keys(CATEGORIE_LABELS).join(", ")}.`);
        }
        return slug;
      });

    const lat = Number(verplicht("lat", "breedtegraad, bv. 51.922104"));
    const lon = Number(verplicht("lon", "lengtegraad, bv. 4.487699"));
    // Ruim rond Rotterdam, inclusief de Maasvlakte: vangt omgedraaide of
    // verkeerd geplakte coördinaten op.
    if (!(lat > 51.8 && lat < 52.05 && lon > 3.9 && lon < 4.7)) {
      throw new Error(`${bron}: lat ${velden.lat} / lon ${velden.lon} liggen niet in Rotterdam. Controleer of ze niet omgedraaid zijn.`);
    }

    const foto1 = tipFoto(verplicht("foto1", "eerste foto, bv. naam-gevel.jpg"), bron, "foto1", ["mobiel", "kaart"]);
    const foto2 = tipFoto(verplicht("foto2", "tweede foto"), bron, "foto2", ["mobiel"]);
    const alt1 = verplicht("alt1", "wat er op foto 1 te zien is, in één zin");
    const alt2 = verplicht("alt2", "wat er op foto 2 te zien is, in één zin");
    const deelfoto = velden.deelfoto ? tipFoto(velden.deelfoto, bron, "deelfoto", []) : null;

    const publicatie = velden.publicatiedatum || null;
    if (publicatie && !/^\d{4}-\d{2}-\d{2}$/.test(publicatie)) {
      throw new Error(`${bron}: publicatiedatum "${publicatie}" moet de vorm JJJJ-MM-DD hebben.`);
    }

    if (!tekst) throw new Error(`${bron}: onder de velden staat nog geen tekst.`);
    if (/\]\(/.test(tekst.replace(TIP_LINK_ALLE, ""))) {
      console.warn(`⚠ ${bron}: een link in de tekst is niet herkend en staat er nu als gewone tekst. Schrijf hem als [linktekst](https://...).`);
    }
    const platteTekst = tipPlatteTekst(tekst);
    const woorden = platteTekst.split(/\s+/).filter(Boolean).length;
    if (woorden > TIP_MAX_WOORDEN) {
      console.warn(`⚠ ${bron}: ${woorden} woorden, een tip is maximaal ${TIP_MAX_WOORDEN}. Misschien wordt dit een verhaal?`);
    }

    // Titel voor Google (zie het commentaar bovenaan dit blok). Typt Ferry er
    // zelf " | Rotterdam by Ferry" achter, dan gaat dat eraf: een seotitel
    // staat juist zonder achtervoegsel in Google.
    let seoTitel = velden.seotitel || null;
    const achtervoegselEraf = /\s*\|\s*Rotterdam by Ferry\s*$/i;
    // Eén melding per situatie: stond er alleen het achtervoegsel, dan niet
    // daarna ook nog "geen seotitel ingevuld" (er stond wel iets).
    if (seoTitel && achtervoegselEraf.test(seoTitel)) {
      seoTitel = seoTitel.replace(achtervoegselEraf, "").trim() || null;
      console.warn(
        seoTitel
          ? `⚠ ${bron}: seotitel eindigt op "| Rotterdam by Ferry"; dat stuk is weggehaald, want een seotitel staat zonder achtervoegsel in Google.`
          : `⚠ ${bron}: seotitel bevat alleen "| Rotterdam by Ferry"; dat is weggehaald, dus er is nu geen seotitel. Zet er de naam plus waar het over gaat neer (zie het sjabloon).`
      );
    } else if (!seoTitel) {
      console.warn(`⚠ ${bron}: geen seotitel ingevuld; in Google staat dan alleen "${titel}${ACHTERVOEGSEL}". Zet bij seotitel de naam plus waar het over gaat (zie het sjabloon).`);
    }
    const paginaTitel = seoTitel || `${titel}${ACHTERVOEGSEL}`;
    if (paginaTitel.length > TIP_MAX_TITEL) {
      // Zonder seotitel is de titel "naam | Rotterdam by Ferry": dan helpt
      // een seotitel (die staat zonder achtervoegsel in Google).
      const advies = seoTitel
        ? "Maak de seotitel korter."
        : `Vul een seotitel in van maximaal ${TIP_MAX_TITEL} tekens; die staat zonder "| Rotterdam by Ferry" in Google.`;
      console.warn(`⚠ ${bron}: de titel voor Google is ${paginaTitel.length} tekens ("${paginaTitel}"); Google toont er ongeveer ${TIP_MAX_TITEL}. ${advies}`);
    }
    for (const [veld, waarde] of [["seotitel", seoTitel || ""], ["omschrijving", velden.omschrijving || ""]]) {
      if (TUSSEN_AANHALINGSTEKENS.test(waarde)) {
        console.warn(`⚠ ${bron}: ${veld} staat tussen aanhalingstekens; die komen dan letterlijk in Google. Haal ze weg.`);
      }
    }
    const omschrijving = velden.omschrijving || tipSamenvatting(platteTekst, 2, 155);
    if (!velden.omschrijving && omschrijving.length < TIP_MIN_OMSCHRIJVING) {
      console.warn(`⚠ ${bron}: de automatische omschrijving voor Google is maar ${omschrijving.length} tekens ("${omschrijving}"). Vul het veld omschrijving in, ongeveer 120 tot 155 tekens.`);
    }

    // De zin in de popup op de kaart (en als "teaser" in places.json): het
    // veld teaser, of anders de eerste zin van de tekst. Het veld is er voor
    // een tip die met iets anders dan de plek zelf begint (Café De Schans
    // begon met bierfestival Hop, en dat stond dan in de popup).
    const eigenTeaser = velden.teaser || "";
    if (/[<>]/.test(eigenTeaser)) {
      throw new Error(`${bron}: teaser mag geen < of > bevatten; het is gewone tekst, één zin over de plek.`);
    }
    if (TUSSEN_AANHALINGSTEKENS.test(eigenTeaser)) {
      console.warn(`⚠ ${bron}: teaser staat tussen aanhalingstekens; die komen dan letterlijk op de kaart. Haal ze weg.`);
    }
    if (eigenTeaser.length > TIP_MAX_TEASER) {
      console.warn(`⚠ ${bron}: teaser is ${eigenTeaser.length} tekens; in de popup op de kaart past ongeveer ${TIP_MAX_TEASER}. Maak hem korter.`);
    }
    const teaser = eigenTeaser || tipSamenvatting(platteTekst, 1, TIP_MAX_TEASER);

    for (const [veld, waarde] of [["titel", titel], ["seotitel", seoTitel || ""], ["omschrijving", velden.omschrijving || ""], ["teaser", eigenTeaser], ["tekst", tekst], ["openingstijden", velden.openingstijden || ""], ["alt1", alt1], ["alt2", alt2]]) {
      if (GEDACHTESTREEPJE.test(waarde)) console.warn(`⚠ ${bron}: gedachtestreepje in ${veld}. Gebruik een komma, dubbele punt of nieuwe zin.`);
    }
    if (!velden.straat) console.warn(`⚠ ${bron}: geen straat ingevuld; het adres ontbreekt dan op de pagina en in Google.`);
    if (velden.instagram_url && !velden.instagram_url.startsWith("https://www.instagram.com/")) {
      throw new Error(`${bron}: instagram_url moet beginnen met https://www.instagram.com/`);
    }
    if (velden.website && !/^https?:\/\//.test(velden.website)) {
      throw new Error(`${bron}: website moet beginnen met https:// (of http://).`);
    }

    const verborgen = Boolean(publicatie && !alles && publicatie > vandaag);
    if (voorbereidVerhaal && !verborgen) {
      console.warn(
        `⚠ ${bron}: er staat ook een verhaal src/posts/${naam}.html klaar (publicatiedatum ${voorbereidVerhaal}). Tot die dag staat de tip online, daarna neemt het verhaal zijn plek over.`
      );
    }
    if (publicatie) tipPublicatiedatums[naam] = publicatie;
    const [jaar, maand] = bezocht.split("-");
    tips.push({
      naam,
      bestand,
      bron,
      post: `posts/${naam}.html`,
      titel,
      // De <title>: de seotitel, of anders "titel | Rotterdam by Ferry".
      paginaTitel,
      omschrijving,
      gebied,
      categorie,
      bezochtTekst: `${MAANDEN[Number(maand) - 1]} ${jaar}`,
      straat: velden.straat || null,
      postcode: velden.postcode || null,
      lat,
      lon,
      foto1,
      foto2,
      alt1,
      alt2,
      deelfoto,
      website: velden.website || null,
      openingstijden: velden.openingstijden || null,
      instagramUrl: velden.instagram_url || null,
      noindex: /^(ja|true|1)$/i.test(velden.noindex || ""),
      alineas: tipAlineas(tekst),
      teaser,
      kaartTekst: tipSamenvatting(platteTekst, 3, 260),
      publicatie,
      verborgen,
    });
  }
  return tips;
}
// Een fout in een tipbestand stopt de build met alleen de melding zelf (geen
// lange technische foutregels), zodat direct duidelijk is wat er moet gebeuren.
const alleTips = (() => {
  try {
    return leesTips();
  } catch (fout) {
    console.error(`✗ ${fout.message}`);
    console.error("De build is gestopt; er is niets gepubliceerd. Pas het tipbestand aan en bouw opnieuw.");
    process.exit(1);
  }
})();
const liveTips = alleTips.filter((tip) => !tip.verborgen);
// Staat de rij Soort aan? (zie SOORT_VANAF_TIPS bovenin)
const metSoort = liveTips.length >= SOORT_VANAF_TIPS;

// De pin van een tip, zoals hij in places.json komt (en in de lookups voor
// broodkruimel en JSON-LD). image = de 16:10-kaartvariant van foto 1.
function tipPlek(tip) {
  return {
    naam: tip.titel,
    formaat: "tip",
    lat: tip.lat,
    lon: tip.lon,
    categorie: tip.categorie,
    gebied: tip.gebied,
    post: tip.post,
    image: `assets/img/${tip.foto1.basis}-kaart.jpg`,
    alt: tip.alt1,
    teaser: tip.teaser,
    ...(tip.straat ? { straat: tip.straat } : {}),
    ...(tip.postcode ? { postcode: tip.postcode } : {}),
  };
}
const tipPlekPerPost = new Map(liveTips.map((tip) => [tip.post, tipPlek(tip)]));

// De plek bij een pagina: eerst de verhalen (src/places.json), dan de tips.
function plekVoorPagina(relatiefUrl) {
  return plekPerPost.get(relatiefUrl) || tipPlekPerPost.get(relatiefUrl);
}

// "Misschien vind je dit ook leuk" onder een tip: 3 verhalen. Tips geven
// wel links, maar krijgen er zelf geen in dit blok, zodat de eerlijke
// verdeling onder de verhalen (verdeelVerwantePosts) niet verschuift.
// Volgorde: hoogste relevantie, dan het verhaal met de minste links tot nu
// toe (verhaalblokken plus eerdere tips), dan alfabetisch. Vast resultaat,
// geen datums.
{
  const verhalen = [...plekPerPost.values()].sort((a, b) => alfabetisch(a.post, b.post));
  const inkomend = new Map(verhalen.map((plek) => [plek.post, 0]));
  for (const keuzes of verwantePerPost.values()) {
    for (const plek of keuzes) inkomend.set(plek.post, (inkomend.get(plek.post) || 0) + 1);
  }
  for (const tip of liveTips) {
    const bron = tipPlekPerPost.get(tip.post);
    const gekozen = verhalen
      .map((doel) => ({ doel, score: relevantie(bron, doel) }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          inkomend.get(a.doel.post) - inkomend.get(b.doel.post) ||
          alfabetisch(a.doel.post, b.doel.post)
      )
      .slice(0, AANTAL_VERWANT)
      .map(({ doel }) => doel);
    for (const doel of gekozen) inkomend.set(doel.post, inkomend.get(doel.post) + 1);
    verwantePerPost.set(tip.post, gekozen);
  }
}

// Bouwt de bron-HTML van een tippagina. Daarna gaat die door precies
// dezelfde stappen als een verhaal (header/footer, og-tags, JSON-LD,
// broodkruimel, klikbare labels, inline stijl), zie de hoofdlus hieronder.
// De kop van de pagina volgt src/posts/_template.html.
function tipHtml(tip) {
  const labels = [
    // Een link naar alle tips alleen als de rij Soort er is; anders zou
    // /?formaat=tip niets doen en is het label gewone tekst (zelfde opmaak).
    metSoort
      ? `    <a class="tag formaat-tip" href="/?formaat=tip">Even langs<span class="visueel-verborgen">, meer tips</span></a>`
      : `    <span class="tag formaat-tip">Even langs</span>`,
    ...tip.categorie.map((c) => `    <span class="tag">${CATEGORIE_LABELS[c]}</span>`),
    `    <span class="tag gebied">${gebiedLabel(tip.gebied)}</span>`,
  ].join("\n");
  // Beide foto's liggend: op de computer naast elkaar in 4:3; anders 3:4.
  const liggend = tip.foto1.breedte > tip.foto1.hoogte && tip.foto2.breedte > tip.foto2.hoogte;
  const foto = (f, alt, nummer, eerste) =>
    `  <figure class="tip-foto tip-foto-${nummer}">
    <img src="../assets/img/${f.naam}" srcset="../assets/img/${f.basis}-mobiel.jpg 800w, ../assets/img/${f.naam} ${f.breedte}w" sizes="(max-width: 640px) 100vw, 312px" alt="${htmlTekst(alt)}" width="${f.breedte}" height="${f.hoogte}" loading="eager"${eerste ? ' fetchpriority="high"' : ""}>
  </figure>`;
  const adres = [
    tip.straat ? `${htmlTekst(tip.straat)}, Rotterdam` : null,
    `<a href="../kaart.html?plek=${tip.naam}">Bekijk op de kaart</a>`,
    tip.website ? `<a href="${htmlTekst(tip.website)}" target="_blank" rel="noopener">Website</a>` : null,
  ]
    .filter(Boolean)
    .join(" &middot; ");
  // Optioneel, op een eigen regel boven het adres (zie het sjabloon).
  const open = tip.openingstijden
    ? `<span class="tip-open">Open: ${htmlTekst(tip.openingstijden)}</span> `
    : "";
  return `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${htmlTekst(tip.paginaTitel)}</title>
  <meta name="description" content="${htmlTekst(tip.omschrijving)}">${tip.instagramUrl ? `\n  <meta name="instagram_url" content="${htmlTekst(tip.instagramUrl)}">` : ""}
  <link rel="icon" href="../assets/img/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="../assets/img/favicon-16x16.png">
  <link rel="icon" type="image/png" sizes="192x192" href="../assets/img/favicon-192x192.png">
  <link rel="apple-touch-icon" href="../assets/img/apple-touch-icon.png">
  <link rel="stylesheet" href="../assets/style.css">
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-ZQS8RQWBE9"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-ZQS8RQWBE9');
  </script>
</head>
<body>

<!-- INCLUDE:header -->

<main class="artikel">
  <div class="tags">
${labels}
  </div>

  <h1>${htmlTekst(tip.titel)}</h1>
  <p class="meta">Door Ferry &middot; Bezocht in ${tip.bezochtTekst}</p>

  <div class="tip-inhoud${liggend ? " liggend" : ""}">
${foto(tip.foto1, tip.alt1, 1, true)}
  <div class="tip-tekst">
${tip.alineas.map((a) => `    <p>${a}</p>`).join("\n")}
  </div>
${foto(tip.foto2, tip.alt2, 2, false)}
  <p class="tip-adres">${open}${adres}</p>
  </div>
</main>

<!-- INCLUDE:footer -->

<script src="../assets/header.js" defer></script>

</body>
</html>
`;
}

// ---------- Tipstrook "Even langs" op de homepage ----------
// Alle live tips staan samen in één strook over de volle breedte van het
// raster (opmaak: .tipstrook en .kaart-tip in style.css), met een kopje en
// een regel eronder. De verhaalkaarten blijven met de hand in src/index.html
// staan, in hun eigen volgorde. De strook komt in de bron direct na het
// eerste verhaal te staan: dat is precies de volgorde op een telefoon (één
// kolom). Op een tablet (2 kolommen) en computer (3 kolommen) zet CSS hem
// met `order` visueel na de eerste rij; zodra de pagina geladen is
// verplaatst het filterscript in src/index.html hem ook echt in de HTML
// (plaatsStrook), zodat de tabvolgorde klopt met wat je ziet. Tips
// onderling: nieuwste eerst, dan op naam. Alles wat uit het tipbestand
// komt, gaat door htmlTekst. De tipkaart in de strook heeft een h3 (het
// kopje "Even langs" is de h2) en niet het zwarte label "Even langs": dat
// staat al in het kopje.
function tipKaartHtml(tip) {
  const foto = `assets/img/${tip.foto1.basis}-kaart.jpg`;
  const maat = jpegAfmetingen(path.join(__dirname, foto)) || { breedte: 800, hoogte: 500 };
  const labels = [
    ...tip.categorie.map((c) => `          <span class="tag">${CATEGORIE_LABELS[c]}</span>`),
    `          <span class="tag gebied">${gebiedLabel(tip.gebied)}</span>`,
  ].join("\n");
  return `      <article class="kaart kaart-tip" data-formaat="tip" data-categorie="${tip.categorie.join(" ")}" data-gebied="${tip.gebied}">
        <a class="thumb" href="${tip.post}" aria-hidden="true" tabindex="-1">
          <img src="${foto}" alt="${htmlTekst(tip.alt1)}" width="${maat.breedte}" height="${maat.hoogte}" loading="lazy">
        </a>
        <h3><a href="${tip.post}">${htmlTekst(tip.titel)}</a></h3>
        <div class="tags">
${labels}
        </div>
        <p>${htmlTekst(tip.kaartTekst)}</p>
        <a class="lees" href="${tip.post}">Lees de tip &rarr;</a>
      </article>
`;
}

// Aantal kolommen voor de tips op de computer bij n zichtbare tips: tot 3
// naast elkaar, maar 4 tips als 2 plus 2 (3 plus 1 geeft een onrustig
// uitgerekt vierde kaartje). Het filterscript houdt dit bij met het aantal
// zichtbare tips (tipKolommen in src/index.html); houd beide gelijk.
function tipKolommen(n) {
  return n === 4 ? 2 : Math.min(n, 3);
}

function tipStrookHtml(tips) {
  const kaarten = tips.map(tipKaartHtml).join("");
  return `  <section class="tipstrook" aria-labelledby="tipstrook-kop" data-zichtbaar="${tips.length}" style="--kol-breed: ${tipKolommen(tips.length)}">
    <div class="tipstrook-kop-blok">
      <h2 class="tipstrook-kop" id="tipstrook-kop">Even langs</h2>
      <p class="tipstrook-intro">Korte tips van plekken waar ik zelf ben geweest</p>
    </div>
    <div class="tipstrook-lijst">
${kaarten}    </div>
  </section>

`;
}

function metTipkaarten(html) {
  const datumVan = (tip) => publicatiedatum(tip.bestand);
  const tips = [...liveTips].sort((a, b) => {
    const da = datumVan(a);
    const db = datumVan(b);
    return da < db ? 1 : da > db ? -1 : alfabetisch(a.naam, b.naam);
  });
  const strook = tipStrookHtml(tips);
  // Direct na het eerste verhaal (zie hierboven). [ \t]*: na het wegfilteren
  // van de kaart van een voorbereid verhaal kan de volgende kaart dieper
  // ingesprongen staan. Een kaart "binnenkort" telt mee als eerste kaart:
  // plaatsStrook in src/index.html telt ook elke .kaart, zo blijven build en
  // script gelijk. Geen kaart? Dan achteraan, voor de melding "Nog niets in
  // deze combinatie".
  const eerste = html.match(/^[ \t]*<article class="kaart(?: binnenkort)?"[^>]*>[\s\S]*?<\/article>\n/m);
  if (eerste) {
    const plek = eerste.index + eerste[0].length;
    return html.slice(0, plek) + "\n" + strook + html.slice(plek);
  }
  const eind = html.search(/^  <p class="leeg"/m);
  const achteraan = eind === -1 ? html.indexOf("</main>") : eind;
  return html.slice(0, achteraan) + strook + html.slice(achteraan);
}

// Leest de echte pixelafmetingen van een JPEG-bestand, puur door de
// SOF-marker in de header op te zoeken (geen npm-package nodig). Geeft
// null terug als het bestand ontbreekt of niet als JPEG te lezen is.
function jpegAfmetingen(bestand) {
  try {
    const buf = fs.readFileSync(bestand);
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const lengte = buf.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return { hoogte: buf.readUInt16BE(i + 5), breedte: buf.readUInt16BE(i + 7) };
      }
      i += 2 + lengte;
    }
  } catch {
    // bestand ontbreekt of is geen leesbare JPEG
  }
  return null;
}

const standaardOgAfbeelding = SITE + "assets/img/hero-skyline-euromast.jpg";

// Camera-icoontje voor de Instagram-knoppen (zowel de post-specifieke
// "Reageer op Instagram" hieronder als de vaste "Volg op Instagram" die al
// hardcoded in partials/footer.html staat) — hier als constante zodat beide
// plekken exact hetzelfde icoon gebruiken.
const instagramSvg =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 2 7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9Zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/></svg>';

// Zet de HTML-entities om die in deze repo weleens in een <title> gebruikt
// worden (de meeste posts typen speciale tekens al gewoon letterlijk, maar
// niet allemaal) naar het echte teken, zodat og:title/twitter:title er
// hetzelfde uitzien als de rest van de pagina in plaats van met &mdash;
// erin. Puur cosmetisch: entities decoderen ook prima in een meta-attribuut.
const entiteiten = {
  mdash: "—", ndash: "–", eacute: "é", egrave: "è", ecirc: "ê",
  euml: "ë", uuml: "ü", ouml: "ö", iuml: "ï", agrave: "à", ccedil: "ç",
  rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
  hellip: "…", amp: "&", nbsp: " ",
  quot: '"', lt: "<", gt: ">",
};
function ontleedEntiteiten(tekst) {
  return tekst.replace(/&([a-z]+);/g, (heel, naam) => entiteiten[naam] ?? heel);
}

// Voor tekst in een HTML-attribuut (content="...") en in het broodkruimelpad:
// een aanhalingsteken of < > mag daar niet letterlijk staan, anders breekt de
// tag (bv. een tip met de titel Bram & Co "De Zaak"). Een & blijft bewust
// zoals hij is: zo blijven de bestaande pagina's precies gelijk.
function attribuutTekst(tekst) {
  return tekst.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Alt-tekst voor de kaart-popup (kaart.html) hergebruiken uit de eigen
// hero-foto van de post zelf — dat is precies dezelfde foto als het
// image-veld in places.json (de -mobiel-variant), dus hier hoeft niets
// extra's voor bijgehouden te worden. Geeft null als de post niet bestaat
// of geen foto met alt-tekst heeft; kaart.html valt dan terug op de naam.
function popupAltTekst(postPad) {
  try {
    const inhoud = leesTekst(path.join(bronmap, postPad));
    const match = inhoud.match(/<figure class="(?:foto|post-foto)">\s*<img[^>]*\salt="([^"]+)"/);
    return match ? ontleedEntiteiten(match[1]) : null;
  } catch {
    return null;
  }
}

// Bouwt het og/twitter/canonical-blok voor één pagina, op basis van de
// <title> en <meta name="description"> die toch al met de hand op elke
// pagina staan — daar hoeft dus niets nieuws voor bijgehouden te worden.
function metaBlok({ inhoud, paginaUrl, ogType, vasteOgAfbeelding }) {
  const titelMatch = inhoud.match(/<title>([\s\S]*?)<\/title>/);
  const titel = ontleedEntiteiten(titelMatch ? titelMatch[1] : "");
  const ogTitel = titel.replace(/ \| Rotterdam by Ferry$/, "");

  const beschrijvingMatch = inhoud.match(/<meta name="description" content="([^"]*)">/);
  const beschrijving = ontleedEntiteiten(beschrijvingMatch ? beschrijvingMatch[1] : "");

  // Bij een post: de eerste artikelfoto proberen als og:image (zowel de
  // bovenste hero-foto met class="foto" als een post-foto verderop in
  // oudere posts die daarmee beginnen), maar alleen als die ook echt groot
  // genoeg is: minimaal 1000 pixels breed en 630 hoog — anders terugvallen
  // op de site-brede standaardfoto. (Tot november 2026 was de grens 1200
  // breed, het advies van Facebook/LinkedIn. Daardoor deelden DÂK (1080
  // breed) en Simit and Cheese (1050 breed) met de algemene skylinefoto in
  // plaats van hun eigen foto, terwijl WhatsApp en Facebook zulke foto's
  // prima groot tonen.)
  // Een tip geeft zijn og-afbeelding zelf mee (vasteOgAfbeelding, zie de
  // hoofdlus): de eigen liggende deelfoto, of anders foto 1.
  let ogAfbeelding = standaardOgAfbeelding;
  const fotoMatch = vasteOgAfbeelding ? null : inhoud.match(/<figure class="(?:foto|post-foto)">\s*<img[^>]*\ssrc="([^"]+)"/);
  if (vasteOgAfbeelding) ogAfbeelding = vasteOgAfbeelding;
  if (fotoMatch) {
    const relatiefPad = fotoMatch[1].replace(/^(\.\.\/)+/, "");
    const afmeting = jpegAfmetingen(path.join(__dirname, relatiefPad));
    if (afmeting && afmeting.breedte >= 1000 && afmeting.hoogte >= 630) {
      ogAfbeelding = SITE + relatiefPad.replace(/\\/g, "/");
    }
  }

  const blok = `  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="Rotterdam by Ferry">
  <meta property="og:title" content="${attribuutTekst(ogTitel)}">
  <meta property="og:description" content="${attribuutTekst(beschrijving)}">
  <meta property="og:url" content="${paginaUrl}">
  <meta property="og:image" content="${ogAfbeelding}">
  <meta property="og:locale" content="nl_NL">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${attribuutTekst(ogTitel)}">
  <meta name="twitter:description" content="${attribuutTekst(beschrijving)}">
  <meta name="twitter:image" content="${ogAfbeelding}">
  <link rel="canonical" href="${paginaUrl}">`;

  return { blok, ogTitel, beschrijving, ogAfbeelding };
}

// Herkent het (eventueel al aanwezige) og/twitter/canonical-blok in een
// pagina, zodat het vervangen kan worden in plaats van verdubbeld.
const bestaandMetaBlok = /  <meta property="og:type"[\s\S]*?<link rel="canonical" href="[^"]*">/;

const standaardLogo = SITE + "assets/img/favicon-192x192.png";

// "centrum" -> "Centrum". Alle gebieden zijn nu één woord, dus een simpele
// hoofdletter volstaat (voor het broodkruimelpad en het BreadcrumbList-schema).
function gebiedLabel(gebied) {
  return gebied.charAt(0).toUpperCase() + gebied.slice(1);
}

// Zet een schema-object om naar een <script>-tag, met "<" geëscaped zodat
// een toevallige "</script>"-achtige tekenreeks de tag niet kan afbreken.
function jsonLdScript(schema) {
  const json = JSON.stringify(schema, null, 2).replace(/\n/g, "\n  ").replace(/</g, "\\u003c");
  return `  <script type="application/ld+json">\n  ${json}\n  </script>`;
}

// Bouwt het JSON-LD (BlogPosting + BreadcrumbList) voor één post, met de
// og-waarden die metaBlok() toch al berekent (geen dubbel werk) en de
// publicatie-/wijzigingsdatum uit git-geschiedenis. Heeft de post een eigen
// plek in places.json, dan wordt die zowel als contentLocation (de
// schema.org-manier om een artikel aan een locatie te koppelen) als als
// tussenliggende kruimel in het BreadcrumbList meegenomen. De laatste
// kruimel heet kruimelTitel: bij een verhaal gelijk aan ogTitel, bij een tip
// de korte naam (ook als de tip een eigen seotitel heeft), net als in het
// zichtbare broodkruimelpad.
function jsonLdBlok({ bronbestand, naam, relatiefUrl, paginaUrl, ogTitel, kruimelTitel, beschrijving, ogAfbeelding }) {
  const plek = plekVoorPagina(relatiefUrl);

  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    mainEntityOfPage: { "@type": "WebPage", "@id": paginaUrl },
    headline: ogTitel,
    description: beschrijving,
    image: [ogAfbeelding],
    datePublished: publicatiedatum(bronbestand),
    dateModified: laatsteWijziging(bronbestand),
    author: { "@type": "Person", name: "Ferry", url: SITE + "over.html" },
    publisher: {
      "@type": "Organization",
      name: "Rotterdam by Ferry",
      logo: { "@type": "ImageObject", url: standaardLogo },
    },
  };

  if (plek) {
    schema.contentLocation = {
      "@type": "Place",
      name: plek.naam,
      geo: { "@type": "GeoCoordinates", latitude: plek.lat, longitude: plek.lon },
      address: {
        "@type": "PostalAddress",
        ...(plek.straat ? { streetAddress: plek.straat } : {}),
        ...(plek.postcode ? { postalCode: plek.postcode } : {}),
        addressLocality: "Rotterdam",
        addressCountry: "NL",
      },
    };
  }

  const kruimels = [{ "@type": "ListItem", position: 1, name: "Home", item: SITE }];
  if (plek) {
    kruimels.push({
      "@type": "ListItem",
      position: 2,
      name: gebiedLabel(plek.gebied),
      item: `${SITE}?gebied=${plek.gebied}`,
    });
  }
  kruimels.push({ "@type": "ListItem", position: kruimels.length + 1, name: kruimelTitel, item: paginaUrl });
  const broodkruimelSchema = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: kruimels };

  return jsonLdScript(schema) + "\n" + jsonLdScript(broodkruimelSchema);
}

// Bouwt het zichtbare broodkruimelpad boven een artikel: Home, eventueel het
// gebied (als de post een eigen plek in places.json heeft — anders gewoon
// overgeslagen), en de huidige paginatitel (kruimelTitel: bij een tip de
// korte naam, zie jsonLdBlok). Het gebied linkt naar de homepage, alvast
// gefilterd via ?gebied=... (zie het filterscript in src/index.html).
function broodkruimelHtml(relatiefUrl, kruimelTitel) {
  const plek = plekVoorPagina(relatiefUrl);
  const kruimels = ['<a href="/">Home</a>'];
  if (plek) {
    kruimels.push(`<a href="/?gebied=${plek.gebied}">${gebiedLabel(plek.gebied)}</a>`);
  }
  kruimels.push(`<span aria-current="page">${attribuutTekst(kruimelTitel)}</span>`);
  return `  <nav class="broodkruimel" aria-label="Kruimelpad">
    ${kruimels.join(' <span aria-hidden="true">&rsaquo;</span> ')}
  </nav>\n`;
}

// ---------- Snapshots uit 010 (instagram.html) ----------
// De pagina toont de laatste Instagram-posts. Die haalt haal-instagram.js
// vóór de build op (in de publicatie op GitHub) en zet ze in instagram.json
// in de repo-root, met een eigen kopie van elke foto in
// assets/img/instagram/. Beide worden niet gecommit (.gitignore): ze worden
// bij elke publicatie opnieuw gemaakt. Ontbreekt instagram.json (lokaal, of
// als Instagram niet reageerde), dan toont de pagina alleen de intro en de
// knoppen, met noindex en zonder regel in de sitemap.
//
// src/instagram-uitzonderingen.json: per post (de code uit de Instagram-
// link, bv. "DeLpySNuRcr") een eigen "onderschrift", "verbergen": true, of
// een "verhaal" (pad naar een post) als de koppeling niet vanzelf lukt.
const SNAPSHOTS_AANTAL = 6;

const instagramData = (() => {
  const bestand = path.join(__dirname, "instagram.json");
  if (!fs.existsSync(bestand)) return null;
  try {
    return JSON.parse(leesTekst(bestand));
  } catch (fout) {
    console.warn(`⚠ instagram.json is geen geldige JSON (${fout.message}): snapshots overgeslagen`);
    return null;
  }
})();

const instagramUitzonderingen = (() => {
  const bestand = path.join(bronmap, "instagram-uitzonderingen.json");
  if (!fs.existsSync(bestand)) return {};
  try {
    return JSON.parse(leesTekst(bestand));
  } catch (fout) {
    throw new Error(`src/instagram-uitzonderingen.json is geen geldige JSON: ${fout.message}`);
  }
})();

// De code van een Instagram-post uit een link: .../p/DeLpySNuRcr/ of
// .../reel/DeLpySNuRcr/ (met of zonder accountnaam ervoor).
function instagramCode(link) {
  const match = String(link || "").match(/\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

// Welke live post hoort bij welke Instagram-post? Via de
// <meta name="instagram_url"> die posts al hebben (voor de knop "Reageer op
// Instagram"). Posts met een publicatiedatum in de toekomst tellen niet mee.
const postPerInstagramCode = new Map();
for (const bestand of fs.readdirSync(path.join(bronmap, "posts"))) {
  if (!bestand.endsWith(".html") || bestand === "_template.html") continue;
  const naam = bestand.slice(0, -".html".length);
  if (verborgenPosts.has(naam)) continue;
  const match = leesTekst(path.join(bronmap, "posts", bestand)).match(/<meta name="instagram_url" content="([^"]*)">/);
  const code = match && instagramCode(match[1]);
  if (code) postPerInstagramCode.set(code, `posts/${bestand}`);
}

// Kort onderschrift uit een Instagram-caption: de eerste regel, daarvan de
// eerste zin, zonder de hashtags aan het eind (een hashtag midden in een
// zin blijft als gewoon woord staan), maximaal ± 130 tekens. Gedachtestreepjes
// worden komma's (huisstijl: geen streepjes in zichtbare tekst).
function snapshotOnderschrift(caption) {
  let tekst = String(caption || "")
    .split(/\r?\n/)
    .map((regel) =>
      regel
        .replace(/(?:\s*#[\p{L}\p{N}_]+)+\s*$/u, "") // rij hashtags aan het eind: weg
        .replace(/#([^\s#]+)/g, "$1") // hashtag midden in een zin: woord blijft, # weg
        .replace(/\s+/g, " ")
        .trim()
    )
    .find((regel) => regel.replace(/[^\p{L}\p{N}]/gu, "").length > 0) || "";
  tekst = tekst.replace(/\s*[—–]\s*/g, ", ");
  const zin = tekst.match(/^.+?[.!?](?=\s|$)/);
  if (zin && zin[0].length >= 20) tekst = zin[0];
  if (tekst.length > 130) tekst = tekst.slice(0, 130).replace(/\s+\S*$/, "") + "…";
  return tekst || "Snapshot uit 010";
}

// Datum van een post in Nederlandse tijd: als tekst ("10 november 2026")
// en als JJJJ-MM-DD (voor <time datetime> en de lastmod). Zonder geldige
// tijd: leeg, dus geen datum op de tegel.
function snapshotDatum(iso) {
  const datum = iso ? new Date(iso) : null;
  if (!datum || isNaN(datum)) return "";
  return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" }).format(datum);
}
function snapshotDag(iso) {
  const datum = iso ? new Date(iso) : null;
  if (!datum || isNaN(datum)) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(datum);
}

// Een "verhaal" uit de uitzonderingen alleen gebruiken als die post bestaat
// en al gepubliceerd is; anders een melding in plaats van een dode link.
function geldigVerhaal(verhaal, code) {
  if (!verhaal) return null;
  const pad = String(verhaal).replace(/^\/+/, "");
  const naam = path.basename(pad, ".html");
  if (!/^posts\/[^/]+\.html$/.test(pad) || !fs.existsSync(path.join(bronmap, pad)) || verborgenPosts.has(naam)) {
    console.warn(`⚠ instagram-uitzonderingen.json: verhaal ${verhaal} bij ${code} bestaat (nog) niet: genegeerd`);
    return null;
  }
  return pad;
}

// De snapshots die echt getoond worden: verborgen posts eruit, foto moet
// bestaan, maximaal SNAPSHOTS_AANTAL.
const snapshots = (() => {
  if (!instagramData || !Array.isArray(instagramData.posts)) return [];
  return instagramData.posts
    .map((post) => ({ ...post, code: post.code || instagramCode(post.permalink) }))
    .filter((post) => /^https:\/\/www\.instagram\.com\//.test(String(post.permalink || "")))
    .filter((post) => post.code && !(instagramUitzonderingen[post.code] || {}).verbergen)
    .filter((post) => post.afbeelding && fs.existsSync(path.join(__dirname, post.afbeelding)))
    .slice(0, SNAPSHOTS_AANTAL)
    .map((post) => {
      const uitzondering = instagramUitzonderingen[post.code] || {};
      return {
        ...post,
        onderschrift: uitzondering.onderschrift || snapshotOnderschrift(post.caption),
        verhaal: geldigVerhaal(uitzondering.verhaal, post.code) || postPerInstagramCode.get(post.code) || null,
      };
    });
})();
// Alleen echte Instagram-gegevens maken de pagina vindbaar (sitemap, geen
// noindex). Voorbeeldgegevens (node haal-instagram.js --voorbeeld) zijn
// puur om lokaal te bekijken.
const snapshotsEcht = snapshots.length > 0 && instagramData && instagramData.bron === "instagram";
const nieuwsteSnapshotDatum = snapshotsEcht
  ? snapshots.map((post) => snapshotDag(post.datum)).filter(Boolean).sort().pop()
  : null;

function snapshotsHtml(root) {
  if (snapshots.length === 0) {
    return `<p class="snapshots-leeg">De nieuwste foto's staan hier binnenkort. Tot die tijd vind je ze direct op Instagram.</p>\n\n`;
  }
  const items = snapshots
    .map((post) => {
      const tekst = htmlTekst(post.onderschrift);
      const datum = snapshotDatum(post.datum);
      const verhaal = post.verhaal
        ? `\n      <a class="snapshot-verhaal" href="${root}${post.verhaal}">Lees het verhaal &rarr;</a>`
        : "";
      return `  <li class="snapshot">
    <a class="snapshot-foto" href="${htmlTekst(post.permalink)}" target="_blank" rel="noopener noreferrer">
      <img src="${root}${post.afbeelding}" alt="${tekst}" width="1080" height="1350" loading="lazy">
    </a>
    <div class="snapshot-tekst">${datum ? `\n      <time datetime="${snapshotDag(post.datum)}">${datum}</time>` : ""}
      <p>${tekst}</p>${verhaal}
    </div>
  </li>
`;
    })
    .join("");
  return `<p class="snapshots-uitleg">Hieronder alvast een kijkje op mijn Instagram: dit zijn de laatste ${snapshots.length} foto's uit Rotterdam.</p>\n<ul class="snapshots">\n${items}</ul>\n\n`;
}

// ---------- Mijn Rotterdam (src/mijn-rotterdam/*.md) ----------
//
// De rubriek Mijn Rotterdam: elke aflevering vertelt een Rotterdammer over
// zijn of haar stad, in de vorm van Mijn Amsterdam van Het Parool: één kop
// met de quote erin, een portret, een intro en daarna alleen kopje plus
// antwoord. Eén aflevering is één tekstbestand src/mijn-rotterdam/<naam>.md
// met velden tussen twee regels "---" en daaronder de antwoorden:
//
//   ## Kopje
//   Het antwoord (links als [tekst](https://...)).
//   foto: bestand.jpg | alt-tekst | bijschrift | link naar eigen verhaal | uitsnede
//
// De build maakt daarvan:
//   - de aflevering op /mijn-rotterdam/<naam>.html;
//   - de rubriekpagina /mijn-rotterdam/ (nieuwste groot, de rest als raster);
//   - het menu-item Mijn Rotterdam en het blok op de homepage (marker
//     MIJN-ROTTERDAM in src/index.html), allebei pas zodra er een aflevering
//     echt live staat. Het blok verdwijnt vanzelf weer als de nieuwste
//     aflevering ouder is dan MR_HOME_DAGEN; het menu-item blijft.
//
// Conceptstand ("concept: ja"): de testlink. De aflevering wordt gebouwd en
// is op haar eigen adres te bekijken, maar krijgt noindex, staat niet in de
// sitemap, niet in het menu en niet op de homepage. Staan er alleen
// conceptafleveringen, dan geldt hetzelfde voor de rubriekpagina. Op de
// conceptpagina's zelf staat het menu-item wel, zodat het te beoordelen is.
// Sjabloon: src/mijn-rotterdam/_sjabloon.md. Uitleg: CLAUDE.md.
const MR_MAP = path.join(bronmap, "mijn-rotterdam");
const MR_VELDEN = [
  "naam", "leeftijd", "wat", "quote", "intro", "portret", "portret_alt", "deelfoto",
  "door", "seotitel", "omschrijving", "publicatiedatum", "concept",
];
// Gasten kiezen minimaal 12 vragen (besluit van Ferry, december 2026).
const MR_MIN_ANTWOORDEN = 12;
// Langer dan dit en de tekst hangt op een computer ruim onder de liggende
// foto ernaast (bij 90 en 300 tekens ongeveer 170px op 1280 breed), en op
// een telefoon duurt het lang voor het eerste antwoord komt.
const MR_MAX_QUOTE = 90;
const MR_MAX_INTRO = 300;
const MR_INSTAGRAM = "https://www.instagram.com/rotterdambyferry/";
// Vangnet (besluit van Ferry, 30 december 2026): het blok op de homepage
// toont de nieuwste aflevering tot en met zoveel dagen na de publicatiedatum
// (zes weken). Slaat de rubriek een maand over, dan staat er dus nooit
// maandenlang een oude aflevering bovenaan. De dagelijkse build haalt het
// blok vanzelf weg en zet het terug zodra er een nieuwe aflevering is.
const MR_HOME_DAGEN = 42;

// "## Kopje" plus alinea's en fotoregels naar een lijst blokken.
function mrBlokken(tekst, bron) {
  // Per regel ingelezen, niet per alinea: een vergeten lege regel (onder een
  // kopje, boven een kopje of boven een fotoregel) gaf anders zonder melding
  // foute tekst op de pagina. Een kopje en een fotoregel staan altijd op een
  // eigen regel; gewone regels achter elkaar vormen samen één alinea, en een
  // lege regel begint een nieuwe alinea.
  const blokken = [];
  let huidig = null;
  let alinea = [];
  const zonderKopje = (regel) =>
    new Error(`${bron}: de tekst moet beginnen met een kopje ("## Mijn wijk"). Nu staat er eerst: "${regel.slice(0, 40)}..."`);
  const sluitAlinea = () => {
    const regel = alinea.join(" ").replace(/\s+/g, " ").trim();
    alinea = [];
    if (!regel) return;
    if (!huidig) throw zonderKopje(regel);
    if (GEDACHTESTREEPJE.test(regel)) {
      console.warn(`⚠ ${bron}: gedachtestreepje in het antwoord onder "${huidig.kop}". Maak er een komma of een nieuwe zin van.`);
    }
    huidig.alineas.push(...tipAlineas(regel));
  };
  for (const ruw of tekst.split(/\r?\n/)) {
    const regel = ruw.trim();
    if (!regel) {
      sluitAlinea();
      continue;
    }
    const kop = regel.match(/^##\s+(.+)$/);
    if (kop) {
      sluitAlinea();
      huidig = { kop: kop[1].trim(), alineas: [], fotos: [] };
      blokken.push(huidig);
      continue;
    }
    if (regel.startsWith("#")) {
      throw new Error(`${bron}: de regel "${regel.slice(0, 40)}" begint met een hekje, maar is geen kopje. Een kopje is twee hekjes, een spatie en dan de tekst: "## Mijn wijk".`);
    }
    // Een fotoregel is "foto:" met een bestandsnaam en rechte strepen tussen
    // de stukken. Staat er direct na "foto:" een bestandsnaam, of zit er een
    // rechte streep in de regel, dan is het een fotoregel (en stopt de build
    // als er iets aan ontbreekt). Een gewone zin die met "Foto:" begint
    // ("Foto: die maakte ik zelf") blijft tekst, met een melding.
    const naFoto = /^foto\s*:/i.test(regel) ? regel.replace(/^foto\s*:/i, "").trim() : null;
    const isFotoregel = naFoto !== null && (naFoto === "" || naFoto.includes("|") || /^\S+\.(jpe?g|png|webp|gif|heic|avif)\b/i.test(naFoto));
    if (naFoto !== null && !isFotoregel) {
      console.warn(`⚠ ${bron}: de regel "${regel.slice(0, 40)}" begint met "Foto:" maar is geen fotoregel (geen bestandsnaam met | erachter). Hij staat nu als gewone tekst op de pagina.`);
    }
    if (isFotoregel) {
      sluitAlinea();
      if (!huidig) throw zonderKopje(regel);
      const [bestand, alt, bijschrift, link, positie] = naFoto.split("|").map((deel) => deel.trim());
      if (!bestand || !alt) {
        throw new Error(`${bron}: een fotoregel onder "${huidig.kop}" mist de bestandsnaam of de alt-tekst. Zo hoort het: foto: bestand.jpg | alt-tekst | bijschrift`);
      }
      if (link && !/^https:\/\/rotterdambyferry\.nl\/posts\/[a-z0-9-]+\.html$/.test(link)) {
        throw new Error(`${bron}: de link bij de foto onder "${huidig.kop}" moet naar een eigen verhaal gaan, zoals https://rotterdambyferry.nl/posts/vijgeboom.html.`);
      }
      if (link) mrControleerEigenLink(link, bron, `bij de foto onder "${huidig.kop}"`);
      if (positie && !/^\d{1,3}% \d{1,3}%$/.test(positie)) {
        throw new Error(`${bron}: de uitsnede bij de foto onder "${huidig.kop}" moet eruitzien als 50% 75%.`);
      }
      huidig.fotos.push({ ...tipFoto(bestand, bron, `foto onder "${huidig.kop}"`, ["mobiel"]), alt, bijschrift: bijschrift || "", link: link || "", positie: positie || "" });
      continue;
    }
    alinea.push(regel);
  }
  sluitAlinea();
  return blokken;
}

// Een link naar een eigen verhaal dat (nog) niet online staat: geen stop,
// wel een melding, want de lezer komt dan op de foutpagina uit.
function mrControleerEigenLink(adres, bron, waar) {
  const eigen = adres.match(/^https:\/\/rotterdambyferry\.nl\/posts\/([a-z0-9-]+)\.html$/);
  if (!eigen) return;
  const naam = eigen[1];
  const verhaal = fs.existsSync(path.join(bronmap, "posts", `${naam}.html`));
  const tip = fs.existsSync(path.join(bronmap, "tips", `${naam}.md`));
  // Online is: een verhaal zonder publicatiedatum in de toekomst, of een tip
  // die al live staat (een tip blijft online tot een verhaal met dezelfde
  // naam het adres overneemt).
  const verhaalOnline = verhaal && !verborgenPosts.has(naam);
  const tipOnline = liveTips.some((t) => t.naam === naam);
  if (!verhaal && !tip) {
    console.warn(`⚠ ${bron}: de link ${waar} gaat naar posts/${naam}.html, maar dat verhaal bestaat niet. Controleer de naam.`);
  } else if (!verhaalOnline && !tipOnline) {
    console.warn(`⚠ ${bron}: de link ${waar} gaat naar posts/${naam}.html, maar ${verhaal ? "dat verhaal" : "die tip"} staat nog niet online (publicatiedatum in de toekomst).`);
  }
}

// Een link naar een eigen verhaal krijgt de groene stijl en een pad binnen
// de site (werkt dan ook in de lokale preview); een andere link het pijltje.
function mrLinks(html) {
  return html.replace(/<a href="([^"]+)" target="_blank" rel="noopener">/g, (heel, adres) =>
    adres.startsWith(SITE)
      ? `<a class="mr-eigen" href="../${adres.slice(SITE.length)}" target="_blank" rel="noopener">`
      : `<a class="mr-extern" href="${adres}" target="_blank" rel="noopener">`
  );
}

function leesAfleveringen() {
  if (!fs.existsSync(MR_MAP)) return [];
  const afleveringen = [];
  for (const bestandsnaam of fs.readdirSync(MR_MAP).sort(alfabetisch)) {
    if (!bestandsnaam.endsWith(".md") || bestandsnaam.startsWith("_")) continue;
    const bestand = path.join(MR_MAP, bestandsnaam);
    const bron = `src/mijn-rotterdam/${bestandsnaam}`;
    const naam = bestandsnaam.slice(0, -".md".length);
    if (!/^[a-z0-9-]+$/.test(naam) || naam === "index") {
      throw new Error(`${bron}: de bestandsnaam mag alleen kleine letters, cijfers en streepjes bevatten (en niet "index" heten).`);
    }
    const { velden, tekst } = leesTipBestand(bestand, MR_VELDEN, "src/mijn-rotterdam/_sjabloon.md");
    for (const verplicht of ["naam", "quote", "intro", "portret", "portret_alt", "omschrijving"]) {
      if (!velden[verplicht]) throw new Error(`${bron}: het veld "${verplicht}" is niet ingevuld.`);
    }
    if (velden.leeftijd && !/^\d{1,3}$/.test(velden.leeftijd)) {
      throw new Error(`${bron}: leeftijd "${velden.leeftijd}" moet een getal zijn.`);
    }
    const publicatie = velden.publicatiedatum || "";
    if (publicatie && !/^\d{4}-\d{2}-\d{2}$/.test(publicatie)) {
      throw new Error(`${bron}: publicatiedatum "${publicatie}" moet eruitzien als JJJJ-MM-DD.`);
    }
    if (publicatie) {
      // Een datum die niet bestaat (31 februari) zou anders gewoon meedoen.
      const [jaar, maand, dag] = publicatie.split("-").map(Number);
      const echt = new Date(Date.UTC(jaar, maand - 1, dag));
      if (echt.getUTCFullYear() !== jaar || echt.getUTCMonth() !== maand - 1 || echt.getUTCDate() !== dag) {
        throw new Error(`${bron}: publicatiedatum "${publicatie}" bestaat niet. Controleer de dag en de maand.`);
      }
    }
    // Alleen een duidelijke waarde telt. Een tikfout of extra woord (zoals
    // "ja, testlink") zou de aflevering anders stilletjes live zetten.
    const conceptWaarde = (velden.concept || "").trim().toLowerCase();
    if (!["", "ja", "true", "1", "nee", "false", "0"].includes(conceptWaarde)) {
      throw new Error(`${bron}: concept "${velden.concept}" is niet duidelijk. Vul "ja" in (testlink) of "nee" (live), of laat het veld leeg voor live.`);
    }
    const concept = ["ja", "true", "1"].includes(conceptWaarde);
    if (!concept && !publicatie) {
      throw new Error(`${bron}: zonder "concept: ja" is een publicatiedatum verplicht (JJJJ-MM-DD).`);
    }
    const blokken = mrBlokken(tekst, bron);
    for (const [, adres] of tekst.matchAll(/\]\((https:\/\/rotterdambyferry\.nl\/posts\/[^)\s]+)\)/g)) {
      mrControleerEigenLink(adres, bron, "in de tekst");
    }
    if (blokken.some((blok) => blok.alineas.length === 0)) {
      const leeg = blokken.find((blok) => blok.alineas.length === 0);
      throw new Error(`${bron}: onder het kopje "${leeg.kop}" staat geen antwoord.`);
    }
    if (blokken.length < MR_MIN_ANTWOORDEN) {
      console.warn(`⚠ ${bron}: ${blokken.length} antwoorden; de afspraak is minimaal ${MR_MIN_ANTWOORDEN}.`);
    }
    for (const veld of ["quote", "intro", "omschrijving", "seotitel"]) {
      if (velden[veld] && GEDACHTESTREEPJE.test(velden[veld])) {
        console.warn(`⚠ ${bron}: gedachtestreepje in het veld "${veld}".`);
      }
    }
    if (velden.quote.length > MR_MAX_QUOTE) {
      console.warn(`⚠ ${bron}: de quote is ${velden.quote.length} tekens; boven de ${MR_MAX_QUOTE} wordt de kop erg lang. Kies een kortere zin.`);
    }
    if (velden.intro.length > MR_MAX_INTRO) {
      console.warn(`⚠ ${bron}: de intro is ${velden.intro.length} tekens; houd hem op twee zinnen, tot ongeveer ${MR_MAX_INTRO} tekens.`);
    }
    // De liggende foto: voor het delen (og:image) en voor de rubriekpagina,
    // waar elke aflevering een liggende foto krijgt. Zonder liggende foto
    // snijdt de rubriekpagina het portret bij.
    let deelfoto = null;
    if (velden.deelfoto) {
      deelfoto = tipFoto(velden.deelfoto, bron, "deelfoto", []);
      deelfoto.mobiel = fs.existsSync(path.join(__dirname, "assets", "img", `${deelfoto.basis}-mobiel.jpg`));
      if (!deelfoto.mobiel) {
        console.warn(`⚠ ${bron}: assets/img/${deelfoto.basis}-mobiel.jpg ontbreekt; de rubriekpagina laadt nu de grote foto. Maak de mobiele variant.`);
      }
    } else {
      console.warn(`⚠ ${bron}: geen liggende foto (veld "deelfoto"); op de rubriekpagina wordt het portret bijgesneden en bovenaan de aflevering staat op een computer het staande portret.`);
    }
    // Het portret, met een kleine variant (-klein, 280 breed) voor het blok
    // op de homepage: daar is de foto maar 84 tot 92 pixels breed. Zonder
    // die variant laadt de homepage de foto van 800 breed.
    const portret = tipFoto(velden.portret, bron, "portret", ["mobiel"]);
    portret.klein = jpegAfmetingen(path.join(__dirname, "assets", "img", `${portret.basis}-klein.jpg`));
    if (!portret.klein) {
      console.warn(`⚠ ${bron}: assets/img/${portret.basis}-klein.jpg ontbreekt (het portret op 280 breed); het blok op de homepage laadt nu de foto van 800 breed.`);
    }
    const quote = velden.quote.replace(/^["'“”‘’„‚]+|["'“”‘’.]+$/g, "");
    const kop = `Het Rotterdam van ${velden.wat ? velden.wat + " " : ""}${velden.naam}${velden.leeftijd ? ` (${velden.leeftijd})` : ""}`;
    const [jaar, maand] = publicatie ? publicatie.split("-") : [];
    afleveringen.push({
      naam,
      bestand,
      bron,
      gast: velden.naam,
      kop,
      quote,
      // De titel zonder opmaak: voor de <title> (als er geen seotitel is) en
      // voor de kaartjes op de rubriekpagina.
      titel: `${kop}: ‘${quote}’`,
      paginaTitel: (velden.seotitel || `${kop}: ‘${quote}’`).replace(/ \| Rotterdam by Ferry$/, ""),
      intro: velden.intro,
      omschrijving: velden.omschrijving,
      portret,
      portretAlt: velden.portret_alt,
      deelfoto,
      door: velden.door || "Door Ferry",
      publicatie,
      maandTekst: publicatie ? `${MAANDEN[Number(maand) - 1]} ${jaar}` : "",
      concept,
      // Niet in concept en een datum in de toekomst: nog niet bouwen, net als
      // een voorbereid verhaal ("node build.js --alles" bouwt hem wel).
      verborgen: Boolean(!concept && publicatie && !alles && publicatie > vandaag),
      blokken,
    });
  }
  for (const afl of afleveringen) {
    if (afl.publicatie) mrPublicatiedatums.set(afl.bestand, afl.publicatie);
  }
  return afleveringen;
}
const alleAfleveringen = (() => {
  try {
    return leesAfleveringen();
  } catch (fout) {
    console.error(`✗ ${fout.message}`);
    console.error("De build is gestopt; er is niets gepubliceerd. Pas het bestand van de aflevering aan en bouw opnieuw.");
    process.exit(1);
  }
})();
// Nieuwste eerst; bij gelijke datum op naam.
const nieuwsteEerst = (a, b) => (a.publicatie === b.publicatie ? alfabetisch(a.naam, b.naam) : a.publicatie > b.publicatie ? -1 : 1);
const liveAfleveringen = alleAfleveringen.filter((afl) => !afl.concept && !afl.verborgen).sort(nieuwsteEerst);
const conceptAfleveringen = alleAfleveringen.filter((afl) => afl.concept).sort(nieuwsteEerst);
// De rubriekpagina toont de live afleveringen. Zijn die er nog niet, dan is
// het een testpagina met de conceptafleveringen (noindex, niet in de sitemap).
const rubriekAfleveringen = liveAfleveringen.length ? liveAfleveringen : conceptAfleveringen;
const rubriekIsConcept = liveAfleveringen.length === 0;
// Het menu-item en het blok op de homepage: pas als er een aflevering live is.
const metMijnRotterdam = liveAfleveringen.length > 0;
// Het aantal dagen tussen twee datums (JJJJ-MM-DD), zonder tijdzones.
function dagenTussen(van, tot) {
  const dag = (datum) => {
    const [jaar, maand, d] = datum.split("-").map(Number);
    return Date.UTC(jaar, maand - 1, d);
  };
  return Math.round((dag(tot) - dag(van)) / 86400000);
}
// Het blok op de homepage: alleen zolang de nieuwste aflevering vers is.
const mrOpHome = metMijnRotterdam && dagenTussen(liveAfleveringen[0].publicatie, vandaag) <= MR_HOME_DAGEN;
if (metMijnRotterdam && !mrOpHome) {
  console.log(`○ Mijn Rotterdam: geen blok op de homepage, de nieuwste aflevering (${liveAfleveringen[0].publicatie}) is ouder dan ${MR_HOME_DAGEN} dagen.`);
}

// De kop van een aflevering als HTML: de quote in groen cursief.
function mrKopHtml(afl) {
  return `${htmlTekst(afl.kop)}: <span class="mr-quote">&lsquo;${htmlTekst(afl.quote)}&rsquo;</span>`;
}

function mrOgAfbeelding(afl) {
  if (afl.deelfoto) return `${SITE}assets/img/${afl.deelfoto.naam}`;
  return afl.portret.breedte >= 1000 && afl.portret.hoogte >= 630 ? `${SITE}assets/img/${afl.portret.naam}` : standaardOgAfbeelding;
}

function mrHoofd(titel, omschrijving) {
  return `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${htmlTekst(titel)}</title>
  <meta name="description" content="${htmlTekst(omschrijving)}">
  <link rel="icon" href="../assets/img/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="../assets/img/favicon-16x16.png">
  <link rel="icon" type="image/png" sizes="192x192" href="../assets/img/favicon-192x192.png">
  <link rel="apple-touch-icon" href="../assets/img/apple-touch-icon.png">
  <link rel="stylesheet" href="../assets/style.css">
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-ZQS8RQWBE9"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-ZQS8RQWBE9');
  </script>
</head>
<body>

<!-- INCLUDE:header -->
`;
}

const MR_VOET = `
<!-- INCLUDE:footer -->

<script src="../assets/header.js" defer></script>

</body>
</html>
`;

// Het blok onderaan: wie wil meedoen, stuurt een berichtje op Instagram.
// Bewust geen invulknop: de invulpagina is verborgen en Ferry stuurt de
// link zelf (besluit van 29 december 2026).
function mrWerfHtml() {
  return `  <aside class="mr-werf">
    <h2>Jouw Rotterdam in deze rubriek?</h2>
    <p>Elke maand vertelt een Rotterdammer over zijn of haar stad. Wil je meedoen, of ken je iemand die dit moet doen? Stuur me een berichtje op Instagram.</p>
    <a class="deelknop mr-knop" href="${MR_INSTAGRAM}" target="_blank" rel="noopener noreferrer">Stuur een berichtje op Instagram</a>
  </aside>`;
}

// Vanaf deze breedte staat bovenaan een aflevering de kop links en de foto
// rechts. Houd gelijk aan de media query bij .mr-kopblok in style.css.
const MR_BREED = "(min-width: 900px)";

function mrFotoHtml(foto) {
  const stijl = foto.positie ? ` style="object-position: ${foto.positie}"` : "";
  const img = `<img src="../assets/img/${foto.naam}" srcset="../assets/img/${foto.basis}-mobiel.jpg 800w, ../assets/img/${foto.naam} ${foto.breedte}w" sizes="(max-width: 720px) 100vw, 640px" alt="${htmlTekst(foto.alt)}" width="${foto.breedte}" height="${foto.hoogte}" loading="lazy"${stijl}>`;
  const pad = foto.link ? "../" + foto.link.slice(SITE.length) : "";
  // In een nieuw tabblad, net als de links in de tekst: de lezer blijft in
  // de aflevering.
  const beeld = pad ? `<a href="${pad}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">${img}</a>` : img;
  const bijschrift = [
    foto.bijschrift ? htmlTekst(foto.bijschrift) + (pad && !/[.!?]$/.test(foto.bijschrift) ? "." : "") : "",
    pad ? `<a class="mr-eigen" href="${pad}" target="_blank" rel="noopener">Lees het verhaal<span class="visueel-verborgen"> over ${htmlTekst(foto.bijschrift || foto.alt)}</span></a>` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `  <figure class="mr-foto">
    ${beeld}${bijschrift ? `\n    <figcaption>${bijschrift}</figcaption>` : ""}
  </figure>`;
}

function afleveringHtml(afl) {
  const antwoorden = afl.blokken
    .map((blok) =>
      [
        `  <section class="mr-antwoord">\n    <h2>${htmlTekst(blok.kop)}</h2>\n${blok.alineas.map((a) => `    <p>${mrLinks(a)}</p>`).join("\n")}\n  </section>`,
        ...blok.fotos.map(mrFotoHtml),
      ].join("\n")
    )
    .join("\n\n");
  const meta = [htmlTekst(afl.door), afl.maandTekst].filter(Boolean).join(" &middot; ");
  // Op een computer (vanaf 900px) staat de kop links en de foto breed
  // rechts, zoals bij Mijn Amsterdam. Is er een liggende foto (deelfoto),
  // dan toont de browser daar die in plaats van het staande portret; op
  // een telefoon en tablet blijft het het portret.
  const liggend = afl.deelfoto;
  const liggendBron = liggend
    ? `\n        <source media="${MR_BREED}" srcset="${
        liggend.mobiel ? `../assets/img/${liggend.basis}-mobiel.jpg 800w, ` : ""
      }../assets/img/${liggend.naam} ${liggend.breedte}w" sizes="(min-width: 1080px) 616px, 58vw" width="${liggend.breedte}" height="${liggend.hoogte}">`
    : "";
  return `${mrHoofd(afl.paginaTitel, afl.omschrijving)}
<main class="artikel mr-aflevering">
  <header class="mr-kopblok${liggend ? " mr-kopblok-liggend" : ""}">
    <p class="mr-label"><a class="tag mr-tag" href="./">Mijn Rotterdam</a></p>
    <h1>${mrKopHtml(afl)}</h1>
    <figure class="mr-portret">
      <picture>${liggendBron}
        <img src="../assets/img/${afl.portret.naam}" srcset="../assets/img/${afl.portret.basis}-mobiel.jpg 800w, ../assets/img/${afl.portret.naam} ${afl.portret.breedte}w" sizes="(max-width: 520px) 100vw, 440px" alt="${htmlTekst(afl.portretAlt)}" width="${afl.portret.breedte}" height="${afl.portret.hoogte}" loading="eager" fetchpriority="high">
      </picture>
    </figure>
    <p class="mr-intro">${htmlTekst(afl.intro)}</p>
    <p class="meta">${meta}</p>
  </header>

${antwoorden}

${mrWerfHtml()}${
    // Pas als er meer dan één aflevering is om naartoe te gaan.
    rubriekAfleveringen.length > 1 ? `\n  <p class="mr-alle"><a href="./">Alle afleveringen van Mijn Rotterdam</a></p>` : ""
  }
</main>
${MR_VOET}`;
}

// De liggende foto van een aflevering op de rubriekpagina: de deelfoto, of
// anders het portret (dat de opmaak dan bijsnijdt, klasse mr-bijgesneden).
// "klein" is de variant van 800 breed, voor de kaartjes.
function mrLiggend(afl) {
  const foto = afl.deelfoto || afl.portret;
  const metMobiel = afl.deelfoto ? afl.deelfoto.mobiel : true;
  const hoogteKlein = Math.round((800 * foto.hoogte) / foto.breedte);
  return {
    foto,
    klasse: afl.deelfoto ? "" : ' class="mr-bijgesneden"',
    klein: metMobiel
      ? { bestand: `${foto.basis}-mobiel.jpg`, breedte: 800, hoogte: hoogteKlein }
      : { bestand: foto.naam, breedte: foto.breedte, hoogte: foto.hoogte },
    srcset: metMobiel ? ` srcset="../assets/img/${foto.basis}-mobiel.jpg 800w, ../assets/img/${foto.naam} ${foto.breedte}w"` : "",
  };
}

// Een eerdere aflevering in het raster: liggende foto met de kop eronder.
// Op een telefoon wordt dat een lijst met een klein vierkant fotootje links.
function mrKaartHtml(afl) {
  const { klein, klasse } = mrLiggend(afl);
  return `      <article class="mr-kaart">
        <a class="mr-kaart-foto" href="${afl.naam}.html" tabindex="-1" aria-hidden="true"><img${klasse} src="../assets/img/${klein.bestand}" alt="" width="${klein.breedte}" height="${klein.hoogte}" loading="lazy"></a>
        <h3><a href="${afl.naam}.html">${mrKopHtml(afl)}</a></h3>
      </article>`;
}

// De rubriekpagina, opgebouwd zoals het overzicht van Mijn Amsterdam: de
// nieuwste aflevering groot (kop links, liggende foto rechts), daaronder
// de eerdere afleveringen als raster van vier naast elkaar. Geen knoppen:
// de kop en de foto zijn de link.
function rubriekHtml() {
  const [nieuwste, ...eerdere] = rubriekAfleveringen;
  const groot = mrLiggend(nieuwste);
  const raster = eerdere.length
    ? `
  <section class="mr-eerdere" aria-labelledby="mr-eerdere-kop">
    <h2 class="visueel-verborgen" id="mr-eerdere-kop">Eerdere afleveringen</h2>
    <div class="mr-raster">
${eerdere.map(mrKaartHtml).join("\n")}
    </div>
  </section>
`
    : "";
  return `${mrHoofd(
    "Mijn Rotterdam: Rotterdammers over hun favoriete plekken",
    "Elke maand vertelt een Rotterdammer over zijn of haar stad: het lekkerste broodje, de stamkroeg, het mooiste uitzicht en de plekken die je nog niet kent."
  )}
<main class="mr-rubriek">
  <header class="mr-rubriek-kop">
    <h1>Mijn Rotterdam</h1>
    <p>Elke maand vertelt een bekende of minder bekende Rotterdammer over zijn of haar favoriete plekken in de stad.</p>
  </header>

  <section class="mr-nieuwste" aria-labelledby="mr-nieuwste-kop">
    <div class="mr-nieuwste-tekst">
      <h2 id="mr-nieuwste-kop"><a href="${nieuwste.naam}.html">${mrKopHtml(nieuwste)}</a></h2>
      <p>${htmlTekst(nieuwste.intro)}</p>
    </div>
    <a class="mr-nieuwste-foto" href="${nieuwste.naam}.html" tabindex="-1" aria-hidden="true"><img${groot.klasse} src="../assets/img/${groot.foto.naam}"${groot.srcset} sizes="(max-width: 799px) 100vw, 660px" alt="" width="${groot.foto.breedte}" height="${groot.foto.hoogte}" loading="eager" fetchpriority="high"></a>
  </section>
${raster}
${mrWerfHtml()}
</main>
${MR_VOET}`;
}

// Het blok op de homepage met de nieuwste aflevering. Bewust compact (klein
// portret, label, kop, knop), zodat de verhalen in het eerste scherm blijven
// staan; de intro staat er daarom niet in. Marker
// MIJN-ROTTERDAM in src/index.html). Paden zonder "../": de homepage staat
// in de hoofdmap.
function mrHomeBlokHtml() {
  const afl = liveAfleveringen[0];
  // "Nieuwste aflevering" en "Alle afleveringen" pas als er meer dan één is.
  const meer = liveAfleveringen.length > 1;
  // De kleine variant van het portret als die er is. Zonder loading="lazy":
  // het blok staat in het eerste scherm en de foto is klein (ongeveer 30 KB).
  const foto = afl.portret.klein
    ? `<img src="assets/img/${afl.portret.basis}-klein.jpg" alt="" width="${afl.portret.klein.breedte}" height="${afl.portret.klein.hoogte}">`
    : `<img src="assets/img/${afl.portret.basis}-mobiel.jpg" alt="" width="800" height="${Math.round((800 * afl.portret.hoogte) / afl.portret.breedte)}" loading="lazy">`;
  return `<section class="mr-home" aria-labelledby="mr-home-kop">
  <div class="inner">
    <a class="mr-home-foto" href="mijn-rotterdam/${afl.naam}.html" tabindex="-1" aria-hidden="true">${foto}</a>
    <div class="mr-home-tekst">
      <span class="tag mr-tag">Mijn Rotterdam${meer ? '<span class="mr-home-nieuw"> &middot; nieuwste aflevering</span>' : ""}</span>
      <h2 id="mr-home-kop"><a href="mijn-rotterdam/${afl.naam}.html">${mrKopHtml(afl)}</a></h2>
      <p class="mr-home-links${meer ? "" : " mr-home-alleen"}"><a class="deelknop mr-knop" href="mijn-rotterdam/${afl.naam}.html">Lees het verhaal<span class="visueel-verborgen"> van ${htmlTekst(afl.gast)}</span></a>${meer ? ' <a class="mr-home-alle" href="mijn-rotterdam/">Alle afleveringen</a>' : ""}</p>
    </div>
  </div>
</section>

`;
}

// JSON-LD voor een aflevering: een gewoon artikel, met een kruimelpad
// Home > Mijn Rotterdam > naam.
function mrJsonLd(afl, { paginaUrl, ogTitel, beschrijving, ogAfbeelding }) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: { "@type": "WebPage", "@id": paginaUrl },
    headline: ogTitel,
    description: beschrijving,
    image: [ogAfbeelding],
    datePublished: afl.publicatie || eersteWijziging(afl.bestand),
    dateModified: laatsteWijziging(afl.bestand),
    author: { "@type": "Person", name: "Ferry", url: SITE + "over.html" },
    publisher: { "@type": "Organization", name: "Rotterdam by Ferry", logo: { "@type": "ImageObject", url: standaardLogo } },
  };
  const kruimels = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE },
      { "@type": "ListItem", position: 2, name: "Mijn Rotterdam", item: SITE + "mijn-rotterdam/" },
      { "@type": "ListItem", position: 3, name: afl.kop, item: paginaUrl },
    ],
  };
  return jsonLdScript(schema) + "\n" + jsonLdScript(kruimels);
}

// Gestructureerde gegevens voor de homepage en de pagina Over Ferry (sinds
// 31 december 2026). Verhalen, tips en afleveringen hadden al een schema;
// deze twee pagina's vertelden zoekmachines nog niet wat de site is en van
// wie. De homepage krijgt WebSite (de naam van de site, ook voor de regel
// boven een zoekresultaat), Over Ferry krijgt ProfilePage met de persoon.
// Bewust alleen wat ook zichtbaar op de site staat: de voornaam en de link
// naar Instagram. Helpt ook tegen de verwarring met de veerboot ("ferry").
const FERRY_PERSOON = {
  "@type": "Person",
  "@id": SITE + "over.html#ferry",
  name: "Ferry",
  url: SITE + "over.html",
  sameAs: ["https://www.instagram.com/rotterdambyferry/"],
};
function siteJsonLd(beschrijving) {
  return jsonLdScript({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": SITE + "#website",
    url: SITE,
    name: "Rotterdam by Ferry",
    alternateName: "rotterdambyferry.nl",
    description: beschrijving,
    inLanguage: "nl-NL",
    publisher: FERRY_PERSOON,
  });
}
function overJsonLd(beschrijving) {
  return jsonLdScript({
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: SITE + "over.html",
    inLanguage: "nl-NL",
    isPartOf: { "@id": SITE + "#website" },
    mainEntity: { ...FERRY_PERSOON, description: beschrijving, homeLocation: { "@type": "City", name: "Rotterdam" } },
  });
}

// Verzamelt de pagina's die in sitemap.xml moeten komen: alle echt gebouwde
// pagina's (het kopieersjabloon wordt niet gebouwd, zie hieronder).
const sitemapPaginas = [];

// De pagina's die gebouwd worden: alle HTML in /src, plus een pagina per
// korte tip (src/tips/*.md). Een tip heeft geen HTML-bronbestand: tipHtml()
// maakt de bron-HTML, en bronbestand is dan het .md-bestand (voor de
// git-datums). Tips komen achteraan, zodat de volgorde van al het andere
// (en dus van sitemap.xml) gelijk blijft.
const bronnen = verzamelHtml(bronmap).map((bronbestand) => ({ bronbestand, relatief: path.relative(bronmap, bronbestand) }));
for (const tip of alleTips) {
  bronnen.push({ bronbestand: tip.bestand, relatief: path.join("posts", `${tip.naam}.html`), tip });
}
// Mijn Rotterdam: een pagina per aflevering, plus de rubriekpagina (met als
// bronbestand de nieuwste aflevering, voor de datum in de sitemap).
for (const aflevering of alleAfleveringen) {
  bronnen.push({ bronbestand: aflevering.bestand, relatief: path.join("mijn-rotterdam", `${aflevering.naam}.html`), aflevering });
}
if (rubriekAfleveringen.length) {
  bronnen.push({ bronbestand: rubriekAfleveringen[0].bestand, relatief: path.join("mijn-rotterdam", "index.html"), rubriek: true });
}

let aantal = 0;
for (const { bronbestand, relatief, tip, aflevering, rubriek } of bronnen) {
  const delen = relatief.split(path.sep);
  const doel = path.join(__dirname, relatief);

  // Korte tip met een publicatiedatum in de toekomst: net als bij een
  // verhaal geen pagina bouwen, en een eventuele oude versie opruimen.
  if (tip && tip.verborgen) {
    if (fs.existsSync(doel)) fs.unlinkSync(doel);
    console.log(`○ ${relatief}  (tip, nog niet gepubliceerd: ${tip.publicatie})`);
    continue;
  }

  // Aflevering van Mijn Rotterdam met een publicatiedatum in de toekomst
  // (en niet in concept): nog geen pagina bouwen.
  if (aflevering && aflevering.verborgen) {
    if (fs.existsSync(doel)) fs.unlinkSync(doel);
    console.log(`○ ${relatief}  (aflevering, nog niet gepubliceerd: ${aflevering.publicatie})`);
    continue;
  }

  // Het kopieersjabloon (src/posts/_template.html) is alleen het startpunt
  // voor een nieuwe post en hoort niet op de live site. Stond er van een
  // eerdere build nog een gebouwde versie in posts/, ruim die dan op.
  if (relatief === path.join("posts", "_template.html")) {
    if (fs.existsSync(doel)) fs.unlinkSync(doel);
    console.log(`○ ${relatief}  (sjabloon, wordt niet gepubliceerd)`);
    continue;
  }

  // Voorbereide post met een datum in de toekomst: geen pagina bouwen. Stond
  // er van een eerdere build nog een (bijvoorbeeld na het per ongeluk
  // vervroegen van de datum), ruim die dan op. Geldt alleen voor verhalen:
  // een tip met dezelfde naam wordt wel gebouwd (zie leesTips). Die tip
  // gebruikt hetzelfde adres in posts/, dus dan wordt die pagina niet
  // opgeruimd, ongeacht of de tip in deze lus vóór of na het verhaal komt.
  if (!tip && delen[0] === "posts") {
    const naam = delen[1].slice(0, -".html".length);
    if (verborgenPosts.has(naam)) {
      const tipOpZelfdeAdres = liveTips.some((t) => t.naam === naam);
      if (!tipOpZelfdeAdres && fs.existsSync(doel)) fs.unlinkSync(doel);
      console.log(`○ ${relatief}  (nog niet gepubliceerd: ${publicatiedatums[naam]})`);
      continue;
    }
  }

  // Hoe dieper het bestand zit, hoe meer "../" er in de links moet.
  // Uitzondering: 404.html. Die pagina toont GitHub Pages bij elk adres dat
  // niet bestaat, dus ook bij /posts/bestaat-niet.html of nog dieper. Een
  // relatief pad klopt daar niet; daarom beginnen alle paden op die pagina
  // met "/" (vanaf de hoofdmap van de site).
  const is404 = relatief === "404.html";
  const diepte = delen.length - 1;
  const root = is404 ? "/" : "../".repeat(diepte);

  // Het echte webadres van deze pagina (de homepage is gewoon de site-root).
  const relatiefUrl = delen.join("/");
  const paginaUrl = SITE + (relatiefUrl === "index.html" ? "" : rubriek ? "mijn-rotterdam/" : relatiefUrl);

  // Conceptpagina van Mijn Rotterdam (de testlink): wel gebouwd, maar niet
  // in Google, niet in de sitemap en nergens gelinkt.
  const mrConcept = Boolean((aflevering && aflevering.concept) || (rubriek && rubriekIsConcept));

  const inhoud = tip
    ? tipHtml(tip)
    : aflevering
      ? afleveringHtml(aflevering)
      : rubriek
        ? rubriekHtml()
        : leesTekst(bronbestand);

  // Waarschuwing (geen stop) voor foto's zonder alt-tekst in de bron: een
  // homepagekaart, postfoto of videoplaatje met alt="" of zonder alt. Zo
  // valt het meteen op in de terminal als een kopieerblokje niet is
  // ingevuld (zo ontstonden de lege alts bij Warung Melatie en Simit and
  // Cheese). De fotootjes van "Misschien vind je dit ook leuk" en de
  // Leestips maakt de build zelf pas verderop, met een bewust lege alt (de
  // naam staat er als linktekst naast): die vallen hier dus buiten.
  // Ook een niet-ingevulde invulplek telt als lege alt: tekst tussen
  // [blokhaken] (zoals in _template.html) of drie of meer woorden in
  // hoofdletters achter elkaar (zoals in de blokjes uit NIEUWE-POST.md).
  // De rubriekpagina van Mijn Rotterdam maakt de build zelf: de portretten
  // daar hebben bewust een lege alt, want de naam staat ernaast als linktekst.
  for (const img of rubriek ? [] : inhoud.match(/<img\b[^>]*>/g) || []) {
    const alt = img.match(/\balt="([^"]*)"/);
    const tekst = alt ? alt[1].trim() : "";
    const invulplek = /\[|\b[A-Z]{2,}(?:[ ,]+[A-Z]{2,}){2,}/.test(tekst);
    if (!tekst || invulplek) {
      const bron = (img.match(/\bsrc="([^"]*)"/) || [, "(onbekend)"])[1];
      const wat = invulplek ? "alt-tekst nog niet ingevuld" : "foto zonder alt-tekst";
      console.warn(`⚠ ${relatief}: ${wat}: ${bron}`);
    }
  }

  // og/twitter/canonical genereren uit de eigen <title>/meta description en
  // vervangen (of, bij een post zonder eigen og-blok in de bron, voor het
  // eerst invoegen na de meta-description-regel).
  const { blok: nieuwMetaBlok, ogTitel, beschrijving, ogAfbeelding } = metaBlok({
    inhoud,
    paginaUrl,
    ogType: delen[0] === "posts" || aflevering ? "article" : "website",
    // Tip: de eigen deelfoto, of foto 1 als die groot genoeg is (minimaal
    // 1000x630), anders de standaardfoto.
    vasteOgAfbeelding: tip
      ? tip.deelfoto
        ? `${SITE}assets/img/${tip.deelfoto.naam}`
        : tip.foto1.breedte >= 1000 && tip.foto1.hoogte >= 630
          ? `${SITE}assets/img/${tip.foto1.naam}`
          : standaardOgAfbeelding
      : aflevering
        ? mrOgAfbeelding(aflevering)
        : rubriek
          ? mrOgAfbeelding(rubriekAfleveringen[0])
          : undefined,
  });
  //
  // Let op bij alle vervangingen hieronder: tekst die (deels) uit een post,
  // tip of places.json komt, gaat altijd via een functie als tweede argument
  // van replace(), nooit als gewone tekst. In gewone vervangtekst hebben $1,
  // $&, $` en $' een speciale betekenis: een titel als "Lunch voor $1" plakte
  // dan een stuk van de pagina in de og-tags en de JSON-LD (gevonden in de
  // review van 30 november 2026). Met een functie komt de tekst er letterlijk
  // in te staan.
  let resultaat = bestaandMetaBlok.test(inhoud)
    ? inhoud.replace(bestaandMetaBlok, () => nieuwMetaBlok)
    : inhoud.replace(/(<meta name="description" content="[^"]*">\n)/, (regel) => `${regel}${nieuwMetaBlok}\n`);

  // Preload-hints (fonts + eventueel de hero-/hoofdfoto) meteen na de
  // viewport-meta plakken — dus vóór de andere og/twitter-meta's en vóór de
  // (verderop pas ingevoegde) volledige inline <style>. Stonden deze vlak
  // voor </head>, dan ontdekt de browser ze pas nadat hij toch al door de
  // hele stylesheet heen moest parsen, en verliezen ze hun hele nut (heeft
  // op 26 augustus 2026 de LCP juist trager gemaakt i.p.v. sneller).
  resultaat = resultaat.replace(
    /(<meta name="viewport" content="[^"]*">\r?\n)/,
    (regel) => `${regel}${preloadHtml(root, relatief, inhoud)}\n`
  );

  // Instagram-knop in de knoppenrij van het deelblok: alleen aanwezig als
  // deze post een eigen <meta name="instagram_url"> heeft (zie
  // NIEUWE-POST.md/_template.html). Geen comments-sectie op de site zelf,
  // dus dit kanaliseert reacties naar de bijbehorende Instagram-post.
  // Ontbreekt de meta, dan wordt de {{instagram-knop}}-marker in de
  // footer-partial gewoon leeg vervangen — geen extra knop, geen lege ruimte.
  // Zelfde .deelknop.instagram-stijl en icoon als de vaste "Volg op
  // Instagram"-knop onderaan de footer.
  const instagramMatch = inhoud.match(/<meta name="instagram_url" content="([^"]*)">/);
  const instagramKnop = instagramMatch
    ? `\n      <a class="deelknop instagram" href="${instagramMatch[1]}" target="_blank" rel="noopener">${instagramSvg}Reageer op Instagram</a>`
    : "";

  resultaat = resultaat.replace(/<!-- INCLUDE:([a-z-]+) -->/g, (marker, naam) => {
    if (!(naam in partials)) {
      throw new Error(`Onbekende partial "${naam}" in ${relatief} — bestaat partials/${naam}.html wel?`);
    }
    return partials[naam]
      .replace(/\{\{root\}\}/g, () => root)
      .replace(/\{\{deel-url\}\}/g, () => encodeURIComponent(paginaUrl))
      // Zelfde bericht als assets/deel.js maakt (titel, nieuwe regel, URL),
      // zodat de WhatsApp-knop ook zonder JavaScript de titel meestuurt.
      .replace(/\{\{deel-tekst\}\}/g, () => encodeURIComponent(ogTitel + "\n" + paginaUrl))
      .replace(/\{\{instagram-knop\}\}/g, () => instagramKnop)
      // Het menu-item Mijn Rotterdam: pas als er een aflevering live staat,
      // en op de conceptpagina's zelf (zodat het daar te beoordelen is).
      .replace(/\{\{menu-mijn-rotterdam\}\}/g, () =>
        metMijnRotterdam || mrConcept ? `\n      <a href="${root}mijn-rotterdam/">Mijn Rotterdam</a>` : ""
      );
  });

  // Vervang de stylesheet-link door de volledige stijl, inline in de pagina.
  resultaat = resultaat.replace(stijlLink, () => "<style>\n" + stijl + "\n  </style>");

  // Post-foto's die smaller uitvallen dan de leeskolom een "smal"-klasse
  // geven (zie markeerSmallePostFotos hierboven) — geen effect op pagina's
  // zonder post-foto's.
  resultaat = markeerSmallePostFotos(resultaat);

  // Op elke post: BlogPosting-schema (JSON-LD) vlak voor </head>.
  if (delen[0] === "posts") {
    const postNaam = delen[1].slice(0, -".html".length);
    // Laatste kruimel: bij een verhaal de titel zoals in de <title>, bij een
    // tip altijd de korte naam, ook als de <title> een seotitel is. (Zonder
    // seotitel is dat precies dezelfde tekst als ogTitel.)
    const kruimelTitel = tip ? tip.titel : ogTitel;
    const jsonLd = jsonLdBlok({
      bronbestand,
      naam: postNaam,
      relatiefUrl,
      paginaUrl,
      ogTitel,
      kruimelTitel,
      beschrijving,
      ogAfbeelding,
    });
    resultaat = resultaat.replace("</head>", () => jsonLd + "\n</head>");

    // Broodkruimelpad vlak na de openende <main class="artikel">, boven de
    // labels. (De losse "← Alle verhalen"-link die hier vroeger stond, is in
    // september 2026 weggehaald: het broodkruimelpad en de footer doen hetzelfde.)
    const broodkruimel = broodkruimelHtml(relatiefUrl, kruimelTitel);
    resultaat = resultaat.replace('<main class="artikel">\n', () => `<main class="artikel">\n${broodkruimel}`);

    // Labels boven het artikel klikbaar maken (zie klikbareLabels hierboven).
    resultaat = klikbareLabels(resultaat, relatief);
  }

  // Op een aflevering van Mijn Rotterdam: Article-schema vlak voor </head>.
  if (aflevering) {
    const jsonLd = mrJsonLd(aflevering, { paginaUrl, ogTitel, beschrijving, ogAfbeelding });
    resultaat = resultaat.replace("</head>", () => jsonLd + "\n</head>");
  }

  // Op de homepage en op Over Ferry: wat de site is en van wie (zie
  // siteJsonLd en overJsonLd hierboven).
  if (relatiefUrl === "index.html") {
    resultaat = resultaat.replace("</head>", () => siteJsonLd(beschrijving) + "\n</head>");
  } else if (relatiefUrl === "over.html") {
    resultaat = resultaat.replace("</head>", () => overJsonLd(beschrijving) + "\n</head>");
  }

  // Op de homepage: het blok met de nieuwste aflevering van Mijn Rotterdam,
  // of niets zolang er geen aflevering live staat.
  if (resultaat.includes("<!-- MIJN-ROTTERDAM -->")) {
    resultaat = resultaat.replace(/[ \t]*<!-- MIJN-ROTTERDAM -->\n\n?/, () => (mrOpHome ? mrHomeBlokHtml() : ""));
  }

  // Op de homepage: kaartjes van nog niet gepubliceerde posts eruit filteren.
  if (relatief === "index.html" && verborgenPosts.size > 0) {
    resultaat = resultaat.replace(/<article class="kaart"[\s\S]*?<\/article>\n*/g, (blok) =>
      hoortBijVerborgenPost(blok) ? "" : blok
    );
  }

  // Op de homepage: de tipstrook na het eerste verhaal zetten. Pas ná het
  // wegfilteren hierboven, zodat een tip met dezelfde naam als een nog
  // verborgen verhaal niet mee weggefilterd wordt.
  if (relatief === "index.html" && liveTips.length > 0) {
    resultaat = metTipkaarten(resultaat);
  }

  // De rij Soort (Alles / Verhalen / Tips) op de homepage en de kaartpagina
  // staat in de bron verborgen; pas vanaf SOORT_VANAF_TIPS live tips komt hij
  // tevoorschijn. Zo staat er geen filter boven de verhalen dat bijna niets
  // oplevert. De tipstrook zelf staat er wel altijd.
  if (metSoort) {
    resultaat = resultaat.replace('<div class="groep groep-formaat" hidden>', '<div class="groep groep-formaat">');
  }

  // Op de homepage: de foto van de eerste kaart meteen laden in plaats van
  // "lui". Sinds de lagere hero op telefoons (audit M2) staat die kaart daar
  // direct in beeld en is die foto het grootste beeld (LCP); lui laden liet
  // hem onnodig wachten. Sinds de tipstrook (november 2026) is de eerste
  // kaart altijd een verhaal: de strook staat erna. De tak voor een tip als
  // eerste kaart (dan ook de foto van het eerste verhaal) is daarmee een
  // reserve die normaal niet meer voorkomt; hij kan blijven staan. Bewust
  // zonder fetchpriority="high" (de herofoto gaat voor). Hier in de build
  // (ná het wegfilteren en het invoegen van de strook), zodat het vanzelf
  // klopt als er een nieuwe kaart bovenaan komt. De andere foto's blijven
  // gewoon lui laden.
  if (relatief === "index.html") {
    const fotos = [
      ...resultaat.matchAll(/<article class="kaart[^"]*"[^>]*>\s*<a class="thumb"[^>]*>\s*<img\b[^>]*? loading="lazy"/g),
    ].map((m) => ({ einde: m.index + m[0].length, tip: m[0].includes('data-formaat="tip"') }));
    const eager = fotos.slice(0, 1);
    if (eager.length && eager[0].tip) {
      const verhaal = fotos.find((f) => !f.tip);
      if (verhaal) eager.push(verhaal);
    }
    for (const { einde } of eager.sort((a, b) => b.einde - a.einde)) {
      resultaat = resultaat.slice(0, einde - 'loading="lazy"'.length) + 'loading="eager"' + resultaat.slice(einde);
    }
  }

  // Op elke post: "Misschien vind je dit ook leuk" vlak voor </main> plakken.
  if (delen[0] === "posts") {
    const verwant = verwanteHtml(relatiefUrl, root);
    if (verwant) {
      resultaat = resultaat.replace(/<\/main>/, () => verwant + "</main>");
    }
  }

  // Op over.html (of elke andere pagina met de marker): "Leestips" met de
  // 3 meest recente posts op de aangegeven plek plakken.
  if (resultaat.includes("<!-- LEESTIPS -->")) {
    resultaat = resultaat.replace(/[ \t]*<!-- LEESTIPS -->\n\n?/, () => leestipsHtml(root));
  }

  // Op kaart.html: "Alle plekken op een rij" onder de kaart. Vervangen via
  // een functie, zodat een $-teken in een plaatsnaam niet als speciaal teken
  // van replace() gelezen wordt.
  if (resultaat.includes("<!-- PLEKKENLIJST -->")) {
    resultaat = resultaat.replace(/[ \t]*<!-- PLEKKENLIJST -->\n\n?/, () => plekkenlijstHtml(root));
  }

  // Op instagram.html: de snapshots (laatste Instagram-posts). Zonder echte
  // Instagram-gegevens: noindex, en verderop ook geen regel in de sitemap.
  const isSnapshotsPagina = resultaat.includes("<!-- SNAPSHOTS -->");
  if (isSnapshotsPagina) {
    resultaat = resultaat.replace(/[ \t]*<!-- SNAPSHOTS -->\n\n?/, () => snapshotsHtml(root));
    if (!snapshotsEcht) {
      resultaat = resultaat.replace("</head>", '  <meta name="robots" content="noindex">\n</head>');
    }
  }

  // Een tip met "noindex: ja": niet in Google, en ook niet in de sitemap.
  if (tip && tip.noindex) {
    resultaat = resultaat.replace("</head>", '  <meta name="robots" content="noindex">\n</head>');
  }

  // Conceptpagina van Mijn Rotterdam: niet in Google, en verderop ook geen
  // regel in de sitemap.
  if (mrConcept) {
    resultaat = resultaat.replace("</head>", '  <meta name="robots" content="noindex">\n</head>');
  }

  // privacy.html (de privacyverklaring, sinds december 2026) hoort bewust
  // niet in Google: zelfde noindex-regel als hierboven, en verderop ook geen
  // regel in de sitemap. De pagina is er voor bezoekers (link in de footer)
  // en als vaste privacylink voor Google (de datamotor), niet om gevonden te
  // worden.
  const isPrivacy = relatief === "privacy.html";
  if (isPrivacy) {
    resultaat = resultaat.replace("</head>", '  <meta name="robots" content="noindex">\n</head>');
  }

  // 404.html hoort niet in Google: noindex, en verderop ook geen regel in
  // de sitemap.
  if (is404) {
    resultaat = resultaat.replace("</head>", '  <meta name="robots" content="noindex">\n</head>');
    // Geen canonical en geen og-/twitter-tags: deze pagina verschijnt op elk
    // niet-bestaand adres en heeft dus geen eigen "echt" webadres om naar te
    // verwijzen of te delen.
    resultaat = resultaat.replace(new RegExp(bestaandMetaBlok.source + "\\r?\\n"), "");
  }

  fs.mkdirSync(path.dirname(doel), { recursive: true });
  schrijfTekst(doel, resultaat);
  console.log(`✓ ${relatief}${tip ? "  (tip)" : ""}${mrConcept ? "  (concept, alleen via de testlink)" : ""}`);
  aantal++;

  if (!is404 && !isPrivacy && (!isSnapshotsPagina || snapshotsEcht) && !(tip && tip.noindex) && !mrConcept) {
    sitemapPaginas.push({ url: paginaUrl, bronbestand });
  }
}

// Opruimen: een pagina in mijn-rotterdam/ waar geen aflevering meer bij
// hoort (bestand verwijderd, hernoemd naar _naam.md of weer verborgen).
{
  const map = path.join(__dirname, "mijn-rotterdam");
  const verwacht = new Set(alleAfleveringen.filter((afl) => !afl.verborgen).map((afl) => `${afl.naam}.html`));
  if (rubriekAfleveringen.length) verwacht.add("index.html");
  for (const bestandsnaam of fs.existsSync(map) ? fs.readdirSync(map).sort(alfabetisch) : []) {
    if (!bestandsnaam.endsWith(".html") || verwacht.has(bestandsnaam)) continue;
    // Alleen pagina's die deze build zelf maakte (een aflevering of de
    // rubriekpagina), en nooit een pagina met een eigen bronbestand in
    // src/mijn-rotterdam/ (zoals straks de invulpagina voor gasten).
    if (fs.existsSync(path.join(MR_MAP, bestandsnaam))) continue;
    if (!/<main class="[^"]*\bmr-(aflevering|rubriek)\b/.test(fs.readFileSync(path.join(map, bestandsnaam), "utf8"))) continue;
    fs.unlinkSync(path.join(map, bestandsnaam));
    console.log(`○ mijn-rotterdam/${bestandsnaam}  (oude pagina opgeruimd: geen aflevering meer)`);
  }
}

// Opruimen: een gebouwde pagina in posts/ van een tip die niet meer bestaat
// (tipbestand verwijderd of hernoemd naar _naam.md) wordt weggehaald. Alleen
// pagina's die zelf als tippagina herkenbaar zijn (het blok "tip-inhoud") en
// waarvoor geen verhaal in src/posts en geen live tip meer is. Een verhaal
// wordt dus nooit verwijderd.
{
  const postsmap = path.join(__dirname, "posts");
  const liveTipNamen = new Set(liveTips.map((tip) => tip.naam));
  for (const bestandsnaam of fs.existsSync(postsmap) ? fs.readdirSync(postsmap).sort(alfabetisch) : []) {
    if (!bestandsnaam.endsWith(".html")) continue;
    const naam = bestandsnaam.slice(0, -".html".length);
    if (liveTipNamen.has(naam) || fs.existsSync(path.join(bronmap, "posts", bestandsnaam))) continue;
    const pad = path.join(postsmap, bestandsnaam);
    if (!leesTekst(pad).includes('<div class="tip-inhoud')) continue;
    fs.unlinkSync(pad);
    console.log(`○ posts/${bestandsnaam}  (oude tippagina opgeruimd: geen tipbestand meer)`);
  }
}

// sitemap.xml: automatisch opgebouwd uit de pagina's die hierboven écht
// gebouwd zijn (voorbereide posts met een toekomstige datum zijn dus al
// vanzelf geen onderdeel van sitemapPaginas). Geen handmatig bij te houden
// bestand meer.
//
// <lastmod> per pagina: posts, kaart.html en over.html krijgen
// laatsteWijziging() (laatste echte git-wijziging, nooit vóór de
// publicatiedatum). De homepage krijgt de publicatiedatum van de nieuwste
// live post: daar verandert de homepage inhoudelijk door (een nieuwe kaart
// bovenaan). Nooit de builddatum: de dagelijkse build zou dan elke dag alle
// datums verversen.
{
  const livePostBestanden = sitemapPaginas
    .map(({ bronbestand }) => bronbestand)
    .filter((bestand) => ["posts", "tips"].includes(path.relative(bronmap, bestand).split(path.sep)[0]));
  // Ook een nieuwe aflevering van Mijn Rotterdam verandert de homepage (het
  // blok met de nieuwste aflevering), zolang dat blok er staat.
  const nieuwstePostDatum = livePostBestanden
    .map((bestand) => publicatiedatum(bestand))
    .concat(mrOpHome ? [liveAfleveringen[0].publicatie] : [])
    .sort()
    .pop();

  // instagram.html: de nieuwste getoonde snapshot, of de eigen git-datum als
  // die later is (de pagina verandert inhoudelijk door een nieuwe foto).
  const lastmodVoor = (bronbestand) => {
    const relatief = path.relative(bronmap, bronbestand);
    if (relatief === "index.html" && nieuwstePostDatum) return nieuwstePostDatum;
    const gitDatum = laatsteWijziging(bronbestand);
    if (relatief === "instagram.html" && nieuwsteSnapshotDatum && nieuwsteSnapshotDatum > gitDatum) {
      return nieuwsteSnapshotDatum;
    }
    return gitDatum;
  };

  const urls = sitemapPaginas
    .map(
      ({ url, bronbestand }) =>
        `  <url>\n    <loc>${url}</loc>\n    <lastmod>${lastmodVoor(bronbestand)}</lastmod>\n  </url>\n`
    )
    .join("");
  const resultaat =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls +
    `</urlset>\n`;
  schrijfTekst(path.join(__dirname, "sitemap.xml"), resultaat);
  console.log(`✓ sitemap.xml`);
  aantal++;
}

// Geeft een plek terug met de alt-tekst van de eigen postfoto als extra
// "alt"-veld direct na "image" (voor de kaart-popup), als de plek een eigen
// post mét foto heeft. Hier hoeft dus niets voor bijgehouden te worden in
// src/places.json zelf.
function metPopupAlt(plek) {
  if (!plek.post || !plek.image) return plek;
  const alt = popupAltTekst(plek.post);
  if (!alt) return plek;
  const uit = {};
  for (const [sleutel, waarde] of Object.entries(plek)) {
    uit[sleutel] = waarde;
    if (sleutel === "image") uit.alt = alt;
  }
  return uit;
}

// places.json: de gepubliceerde versie bevat alleen de plekken van al
// gepubliceerde posts (livePlekken hierboven), aangevuld met de alt-teksten.
// Gelezen en geschreven als echte JSON, niet meer geknipt op spaties.
{
  // Onafhankelijke controle: tel apart (exact op bestandsnaam) hoeveel pins
  // bij nog niet gepubliceerde posts horen, en stop als het resultaat daar
  // niet mee klopt. Zo kan er nooit ongemerkt een lege of halve kaart online.
  const aantalVerborgen = allePlekken.filter(
    (plek) => plek.post && verborgenPosts.has(path.basename(plek.post, ".html"))
  ).length;
  const verwacht = allePlekken.length - aantalVerborgen;
  const uitvoer = livePlekken.map(metPopupAlt);
  if (uitvoer.length !== verwacht) {
    throw new Error(
      `places.json: de build zou ${uitvoer.length} pins publiceren, maar dat hadden er ${verwacht} moeten zijn ` +
        `(${allePlekken.length} in src/places.json, waarvan ${aantalVerborgen} bij nog niet gepubliceerde posts). ` +
        `De build is gestopt, zodat er geen onvolledige kaart online komt.`
    );
  }
  // Elke plek krijgt een formaat: "verhaal" voor de plekken uit
  // src/places.json, "tip" voor de korte tips (achteraan). De kaart kan zo
  // beide soorten uit elkaar houden.
  const metFormaat = (plek) => {
    const uit = {};
    for (const [sleutel, waarde] of Object.entries(plek)) {
      uit[sleutel] = waarde;
      if (sleutel === "naam") uit.formaat = "verhaal";
    }
    return uit;
  };
  const metTips = [...uitvoer.map(metFormaat), ...liveTips.map((tip) => tipPlekPerPost.get(tip.post))];
  schrijfTekst(path.join(__dirname, "places.json"), JSON.stringify(metTips, null, 2) + "\n");
  console.log(`✓ places.json`);
  aantal++;
}

console.log(`Klaar: ${aantal} bestanden opgebouwd.`);
