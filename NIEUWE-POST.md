# Nieuwe blogpost toevoegen: spiekbriefje

Een nieuwe post kost drie stappen: (1) post schrijven, (2) kaart op de
homepage zetten, (3) publiceren. Een foto erbij? Zie het kopje "Foto's"
onderaan.

> **Goed om te weten:** je werkt altijd in de map `src`. De html-bestanden
> daarbuiten (in de hoofdmap en in `posts`) worden automatisch opgebouwd:
> daar hoef (en mag) je niets in te veranderen.

## Stap 1: De post zelf

1. Ga naar de map `src\posts` en kopieer het bestand `_template.html`.
2. Geef de kopie een korte naam zonder spaties of hoofdletters,
   bijvoorbeeld `rif010.html` of `bruine-kroegen-delfshaven.html`.
3. Open het bestand en vervang alles wat tussen [BLOKHAKEN] staat door
   je eigen tekst. Voor een extra alinea kopieer je een regel die met
   `<p>` begint en eindigt op `</p>`.
   Gebruik geen gedachtestreepjes (— of –) in je titel, teksten of in
   `places.json`: kies een komma, dubbele punt, haakjes of een nieuwe
   zin. Tijden schrijf je als "11.45 tot 12.00". Koppeltekens binnen
   een woord (Rotterdam-West) mogen gewoon.
   Zet je een link in je tekst, ook naar een andere post op je eigen
   site? Geef hem dan `target="_blank" rel="noopener"` mee, zodat hij
   in een nieuw tabblad opent en de lezer in je artikel blijft.
4. Deelknoppen (WhatsApp + link kopiëren) hoef je niets meer aan te
   doen: die staan automatisch in de footer van elke pagina.
5. Moet de post pas later verschijnen (bijvoorbeeld een post die je nu
   alvast helemaal afmaakt voor over twee weken)? Haal dan bovenin het
   bestand de comment-tekens weg bij de regel met `publicatiedatum` en
   vul de datum in, bijvoorbeeld `2026-09-05`. Zolang die datum nog niet
   is aangebroken, bouwt de site deze post nergens mee: geen pagina,
   geen kaart op de homepage, geen pin op de kaartpagina. Je kunt de
   volgende stappen dus gewoon nu al afronden en later gewoon vergeten:
   op de publicatiedag verschijnt alles vanzelf.
6. Optioneel afsluitblok met Instagram-vraag. Voeg dit alleen toe als er
   een Instagram-post over deze plek bestaat (vraag Ferry om de URL,
   verzin hem nooit en gebruik geen profiellink) én als er een
   natuurlijke vraag bij past waar lezers echt een mening over hebben,
   zoals de beste saoto soep of de favoriete bruine kroeg. Past er geen
   vraag bij, laat het blok dan weg. Het blok bestaat uit een `<h2>` met
   een vraag die bij de plek past (geen vaste standaardtekst) en een
   korte alinea die lezers uitnodigt hun mening te delen onder de
   Instagram-post, met een link naar die post (`target="_blank"
   rel="noopener"`). Het komt direct vóór het Praktisch-blok. Voorbeeld:
   het slot van `src/posts/warung-melatie.html`. Staat een van beide
   voorwaarden niet vast, vraag het Ferry in plaats van te gokken.

## Stap 2: Kaart op de homepage

Open `src\index.html` en zoek de regel `<main class="grid" id="verhalen">`.
Plak daaronder dit blokje en vul het in:

```html
<article class="kaart" data-formaat="verhaal" data-categorie="CATEGORIE" data-gebied="GEBIED">
  <a class="thumb" href="posts/BESTANDSNAAM.html" aria-hidden="true" tabindex="-1">
    <img src="assets/img/BESTANDSNAAM-kaart.jpg" alt="WAT ER OP DE FOTO TE ZIEN IS, MET NAAM VAN DE ZAAK, STRAAT EN GEBIED" width="800" height="500" loading="lazy">
  </a>
  <div class="tags">
    <span class="tag">Categorie</span>
    <span class="tag gebied">Gebied</span>
  </div>
  <h2><a href="posts/BESTANDSNAAM.html">TITEL VAN JE POST</a></h2>
  <p>KORTE TEASER VAN TWEE ZINNEN.</p>
  <a class="lees" href="posts/BESTANDSNAAM.html">Lees het verhaal &rarr;</a>
</article>
```

Vul bij `alt` in wat er op de foto te zien is, met de naam van de zaak,
de straat en het gebied, zoals bij de andere kaarten (bijvoorbeeld "Terras
van Italiaans restaurant Due Tonino aan de Goudsesingel in Rotterdam").
Laat hem nooit leeg: de build geeft dan een ⚠-melding.

Geen foto voor deze post? Laat dan het hele blokje met
`<a class="thumb" ...>` tot en met `</a>` gewoon weg: de kaart werkt
ook prima zonder.

`data-formaat="verhaal"` laat je gewoon staan: zo weet het filter
Alles / Verhalen / Tips dat dit een verhaal is. (De kaartjes van korte
tips maakt de build zelf, daar hoef je niets voor te doen.)

Let op bij `data-categorie` en `data-gebied`: gebruik kleine letters en
een streepje in plaats van een spatie. De keuzes die de filters kennen:

- Categorie: `restaurant`, `lunchplek`, `bruine-kroeg`, `kidsproof`, `delicatessen`,
  `foodhal`, `borrelplek`, `dagje-uit`
  (meerdere mag, met een spatie ertussen: `"lunchplek delicatessen"`)
- Gebied: `centrum`, `noord`, `oost`, `zuid`, `west`, `maasvlakte`

Twijfel je welk gebied het is? In CLAUDE.md staat onder "Wijkindeling"
precies welke wijk bij welk gebied hoort (Delfshaven is bijvoorbeeld
West, en Katendrecht en Kop van Zuid tellen als Centrum).

De zichtbare labels in `<span class="tag">` mogen wél gewoon met
hoofdletter en spatie: "Bruine kroeg", "West".

Stond je post al als "binnenkort"-kaart op de homepage? Verwijder dan
uit dat blokje de regel `<span class="status">Binnenkort</span>` en het
woord ` binnenkort` uit `class="kaart binnenkort"`, en voeg de
titel-link en "Lees het verhaal"-regel toe zoals hierboven.

### De plek op de kaartpagina

De site heeft ook een kaart van Rotterdam (`kaart.html`) met een pin
voor elke plek. Die pins staan in het bestand `src/places.json` (net
als `src/index.html` is dit een bronbestand: de gepubliceerde versie
in de hoofdmap wordt door de build gemaakt). Vraag Claude Code gewoon:
"Zet deze plek ook op de kaart": de coördinaten worden dan opgezocht
en toegevoegd. (Publiceer je via stap 3 hieronder, dan gebeurt dit
automatisch mee. Heb je bij deze post een publicatiedatum in de
toekomst gezet, dan verschijnt de pin pas als die datum is
aangebroken.)

Onder de kaart staat ook een lijst "Alle plekken op een rij", per
gebied. Die maakt de build zelf uit `src/places.json`: staat je plek
daarin, dan komt hij vanzelf ook in die lijst, met de naam precies
zoals hij in `places.json` staat. Je hoeft er dus niets voor te doen.

`sitemap.xml` hoef je nergens handmatig bij te werken: die bouwt
`build.js` telkens zelf op uit de pagina's die er (dan) echt zijn.

## Stap 3: Publiceren

Open Claude Code in deze map en zeg simpelweg:

> "Ik heb een nieuwe post geschreven, controleer 'm even en publiceer."

Claude controleert dan of alles klopt en zet het online. (Voor wie het
zelf wil: eerst `npm run build`: dat plakt de header en footer in je
nieuwe post en zet hem klaar in de map `posts`. Dan `git add -A`, dan
`git commit -m "Nieuwe post: titel"`, dan `git push`. Na een minuutje
staat het live.)

Heb je bij stap 1 een publicatiedatum ingevuld, dan hoef je op die dag
zelf niets te doen: een paar keer per dag controleert de site vanzelf of er een
post is waarvan de datum is aangebroken, en zet die dan automatisch
online. Dat is in de loop van die dag, niet op een vast uur.

## Een korte tip ("Even langs")

Een plek die het noemen waard is, maar geen heel verhaal krijgt: ongeveer
4 zinnen, maximaal 150 woorden, 2 foto's, in de ik-vorm. Alleen plekken waar
je zelf bent geweest. Een tip is één tekstbestand; de site maakt de rest
(pagina, pin op de kaart, sitemap, Google-gegevens) zelf.

1. Ga naar `src\tips`, kopieer `_sjabloon.md` en geef de kopie de naam van
   de plek, alleen kleine letters en streepjes: `de-kleine-kapitein.md`.
   Dat wordt ook het webadres: `/posts/de-kleine-kapitein.html`.
2. Vul de velden bovenaan in (titel, seotitel, omschrijving, gebied,
   categorie, bezocht, straat, postcode, lat/lon, foto1/alt1, foto2/alt2,
   website), zonder aanhalingstekens eromheen, en zet je tekst onder de
   tweede regel `---`. De website van de zaak zet je er altijd bij, ook
   bij een kleine tip: zo steunen we de lokale ondernemer. Het wordt een
   link "Website" onder de tekst. Uitleg staat in het sjabloon zelf.
   Staan de openingstijden op de website van de zaak zelf, zet ze dan op één
   regel bij `openingstijden`. Ze komen boven het adres te staan. Staan ze er
   niet, laat het veld dan leeg.
   Begint je tekst met iets anders dan de plek zelf (een festival, een
   herinnering)? Zet dan bij `teaser` één zin over de plek, maximaal 110
   tekens. Die staat op de kaart in het ballonnetje. Leeg laten kan: dan
   staat daar de eerste zin van je tekst.
   Voor Google:
   - `titel` is de korte naam (De Kleine Kapitein). Die staat als kop op de
     pagina, op de homepage en op de kaart.
   - `seotitel` is de titel in Google en in het tabblad: de naam plus waar
     het over gaat, maximaal 60 tekens, zonder "| Rotterdam by Ferry"
     erachter. Bijvoorbeeld `Panzerò Rotterdam: Italiaanse streetfood uit
     Puglia`. Leeg laten kan, maar dan ziet Google alleen de naam.
   - `omschrijving` is de tekst onder die titel in Google: één of twee
     zinnen, ongeveer 120 tot 155 tekens. Vul hem in; leeg laten kan, maar
     de eerste zinnen van je tekst zijn vaak te kort.

   Vergeet je de seotitel, of laat je de omschrijving leeg en zijn de
   eerste zinnen van je tekst samen korter dan 100 tekens, dan zegt de
   build het met een ⚠-melding. Is de omschrijving die de site zelf maakt
   lang genoeg, dan komt er geen melding: kijk dus zelf even of je hem
   goed vindt.
3. Foto's: zet ze in `assets\img` met dezelfde namen als in foto1 en foto2,
   met voor allebei een `-mobiel.jpg` en voor foto1 ook een `-kaart.jpg`
   (16:10). Wil je een mooie foto bij het delen op WhatsApp, maak dan een
   liggende van 1200 bij 630 en zet die bij `deelfoto`.
4. Bouw en bekijk zoals altijd (`start-preview.bat`). Klopt er iets niet,
   dan zegt de build precies welk veld en wat er mis is.

Groeit een tip later uit tot een verhaal, dan maak je gewoon een post met
dezelfde naam in `src\posts`: die wint dan van de tip, op hetzelfde webadres.
Haal daarna het tipbestand weg.

## Foto's

Elke post kan een grote foto bovenaan hebben, en de kaart op de
homepage een kleine versie. Zo werkt het:

1. Zet je originele foto in de projectmap (naam zonder spaties).
2. Vraag Claude Code: "Verklein deze foto voor de post BESTANDSNAAM."
   Er komen dan twee verkleinde versies in `assets/img`:
   `naam.jpg` (groot, voor het artikel) en `naam-kaart.jpg`
   (klein, voor de homepagekaart). Originelen worden niet mee
   gepubliceerd: die blijven alleen op je eigen computer.
3. Draai daarna in PowerShell (in de projectmap):
   `.\maak-mobiele-fotos.ps1`: dat maakt van elke grote foto ook een
   lichte `naam-mobiel.jpg` van 800 pixels breed. Telefoons laden die
   kleine versie, zodat de site op mobiel snel blijft. (Vraag je Claude
   Code om de foto's te verkleinen, dan gebeurt dit automatisch mee.)
4. In je post: haal in het foto-blok uit het template de
   commentaarregels weg en vul de bestandsnaam, afmetingen en alt-tekst
   in (de alt-tekst beschrijft in één zin wat er op de foto staat:
   voor bezoekers die slecht zien en voor Google).
4. Op de homepagekaart: gebruik het blokje met `class="thumb"` uit
   stap 2 hierboven.

## Video's

### Een video van YouTube of TikTok

Een video van iemand anders zet je niet rechtstreeks in je post. Er
staat eerst een stilstaand plaatje met een groene knop "Speel af", en
pas als een lezer daarop tikt, wordt de video van YouTube of TikTok
geladen. Zo blijft je pagina snel (één TikTok-video is al gauw 7 MB) en
komen er pas cookies van YouTube of TikTok mee als de lezer zelf kiest
om te kijken.

1. Het plaatje: vraag Claude Code "Maak een voorbeeldplaatje voor deze
   video: LINK". Claude vraagt dan toestemming om het officiële
   voorbeeldplaatje van de video te downloaden, verkleint het en zet het
   in `assets/img`. (Een eigen foto mag ook.)
2. Plak dit blok in je post, op de plek waar de video moet komen:

   ```html
   <figure class="post-video">
     <div class="video-frame">
       <a class="video-facade" href="LINK NAAR DE VIDEO" data-titel="KORTE OMSCHRIJVING VAN DE VIDEO">
         <img src="../assets/img/PLAATJE.jpg" alt="Video: KORTE OMSCHRIJVING VAN DE VIDEO" width="BREEDTE" height="HOOGTE" loading="lazy">
         <span class="video-facade-knop">Speel af</span>
       </a>
     </div>
     <figcaption>ONDERSCHRIFT. Video van <a href="LINK NAAR HET KANAAL" target="_blank" rel="noopener">NAAM</a>.</figcaption>
   </figure>
   ```

   - **LINK NAAR DE VIDEO**: gewoon de link zoals je hem in je browser
     ziet, bijvoorbeeld `https://www.youtube.com/watch?v=...`,
     `https://youtu.be/...` of `https://www.tiktok.com/@naam/video/...`.
     Het script herkent zelf of het YouTube of TikTok is.
   - **data-titel**: een paar woorden over de video, bijvoorbeeld
     "Broodjestester bij Station Bergweg". Die wordt voorgelezen aan
     bezoekers die een screenreader gebruiken.
   - **alt** van het plaatje: zet daar `Video: ` met dezelfde paar
     woorden achter, bijvoorbeeld "Video: de Broodjestester bij Station
     Bergweg". Laat hem nooit leeg: anders heet de knop voor een
     screenreader alleen "Speel af". Een lege alt geeft bij de build een
     ⚠-melding.
   - Een **staande video** (zoals bijna elke TikTok)? Schrijf dan
     `class="post-video staand"` in plaats van `class="post-video"`.
3. Zet onderaan de post, direct onder de regel met `header.js`:
   `<script src="../assets/video.js" defer></script>`

Voorbeelden: `src/posts/station-bergweg.html` (YouTube) en
`src/posts/simit-and-cheese.html` (TikTok). Goed om te weten: YouTube
begint na de tik meteen te spelen. TikTok toont op een telefoon eerst
nog zijn eigen afspeelknop (en bij nieuwe bezoekers een cookievraag van
TikTok zelf), daar is dus één tik extra nodig.

### Een eigen filmpje

Een eigen filmpje, zoals het roeren door de soep bij Warung Melatie?
Vraag Claude Code om het in te bouwen. Het wordt pas geladen als de
lezer ernaartoe scrolt, speelt dan zonder geluid in een lus, en krijgt
vanzelf een knop "Pauzeer" (dat is een toegankelijkheidsregel:
bewegend beeld moet je kunnen stilzetten). Ook hiervoor is de regel
met `video.js` onderaan de post nodig.

## Snapshots uit 010 (je Instagram op de site)

De pagina `instagram.html` laat steeds je laatste 6 Instagram-posts zien.
Daar hoef je niets voor te doen: bij elke publicatie (en een paar keer per dag)
worden ze vanzelf opgehaald. Wil je toch iets aanpassen, dan doe je dat
in `src\instagram-uitzonderingen.json`, per post met de code uit de
Instagram-link (bij `instagram.com/p/DeLpySNuRcr/` is dat `DeLpySNuRcr`):

```json
"DeLpySNuRcr": { "onderschrift": "Nog één keer naar buiten voor de laatste zon" },
"DfrK2LCuyD6": { "verbergen": true },
"DcA_yGauElb": { "verhaal": "posts/vijgeboom.html" }
```

- **onderschrift**: een eigen zinnetje in plaats van de eerste zin van je
  caption. Gebruik dit ook als je caption met een songtekst of gedicht
  begint: die mag niet zomaar op de site.
- **verbergen**: de post niet tonen; de volgende schuift erbij.
- **verhaal**: het blogverhaal dat bij de post hoort. Meestal hoeft dit
  niet: heeft de post in `<head>` een `instagram_url`-regel met de link
  naar deze Instagram-post, dan staat "Lees het verhaal →" er vanzelf
  onder.

Let op de komma's tussen de regels (behalve na de laatste). Daarna gewoon
publiceren zoals altijd. Lokaal bekijken met voorbeeldfoto's: vraag het
Claude Code.

De foto's komen via Behold (behold.so), waar @rotterdambyferry aan
gekoppeld is. Staan er ineens geen foto's meer op de pagina, kijk dan op
GitHub op het tabblad Actions: daar staat dan een gele melding "Snapshots
uit 010". Meestal is de koppeling in Behold verbroken (in Behold onder
Sources staat dan "Disconnected"): koppel Instagram daar opnieuw, of vraag
Claude om te helpen.

## Tips

- Bekijk je post eerst lokaal: dubbelklik op `start-preview.bat` in de
  projectmap. Die bouwt de site, start een mini-webservertje en opent je
  browser vanzelf op de homepage: klik daar je nieuwe post aan. Klaar
  met kijken? Sluit gewoon het zwarte venster.
- Een nieuwe categorie of gebied toevoegen aan de filters? Vraag het
  aan Claude Code, dat is een kleine aanpassing in `src\index.html` en
  `src\kaart.html`. De keuzelijst "Gebied ▾" naast de categorieën
  past zich daar vanzelf op aan.
- Noemt je nieuwe post een straat of plek waar al een andere post over
  gaat (bijvoorbeeld nog een kroeg op de Oude Binnenweg, of een plek
  vlak bij een eerdere post)? Link die vermelding dan in de lopende
  tekst naar die post: goed voor de bezoeker én voor Google. Alleen
  doen als het al vanzelf in de zin past; geen extra zin verzinnen om
  een link erin te proppen.
- Datzelfde geldt voor een verwijzing naar jezelf: noem je in de tekst
  ergens dat je ergens vandaan komt of ergens woont, dan mag dat ook
  linken naar `over.html`. Voorbeeld uit de Simit and Cheese-post: "Als
  jongen van [Rotterdam Zuid](over.html) moeten er natuurlijk ook food
  tips komen...": het gebied "Rotterdam Zuid" linkt daar naar de
  Over Ferry-pagina. Een gewone tekstlink, geen aparte opmaak nodig:
  alle links op de site zijn standaard groen.
- Zo'n inline link in de lopende tekst (naar een andere post of naar
  `over.html`) opent altijd in een nieuw tabblad: `target="_blank"
  rel="noopener"`, zodat de lezer het artikel niet kwijtraakt. Geldt
  alleen voor dit soort tekstlinks: niet voor de header/footer-links,
  die blijven gewoon in hetzelfde tabblad.
