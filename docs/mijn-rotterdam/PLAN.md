# Mijn Rotterdam: plan en besluiten

Stand: 30 december 2026. De rubriek is gebouwd in conceptstand (testlink). De map `docs/` wordt niet gepubliceerd.

## Wat het is

Elke maand vertelt een Rotterdammer over zijn of haar stad. Het voorbeeld is Mijn Amsterdam van Het Parool, dat Ferry elk weekend in het magazine leest. De eerste aflevering is van Ferry zelf; met dat artikel benadert hij gasten.

## Besluiten van Ferry (29 en 30 december 2026)

- Vorm zoals het Parool: één kop met de quote erin, portret, intro, daarna alleen kopje plus antwoord. Geen nummers, inhoudsopgave, labels, tussenquotes of kaart in de aflevering.
- Geen aanhalingstekens rond de antwoorden.
- Links spaarzaam: groen naar eigen verhalen, verder alleen een kleine zaak met een eigen website. Een foto van een plek met een eigen verhaal mag doorklikken.
- Vaste rubriek met een eigen pagina en menu-item, plus een vast blok op de homepage met de nieuwste aflevering.
- Gasten kiezen uit een brede lijst vragen, minimaal 12. Altijd: Mijn wijk, Favoriete restaurant, Kroeg of café.
- Een vraag mag twee of drie keer beantwoord worden (besluit van Ferry, 31 december 2026, zoals het Parool dat doet): elke plek krijgt een eigen kopje met een cijfer tussen haakjes, zoals Geheim adresje (2) en (3) in de aflevering van Ferry (Koekela en Arzu), of drie keer Kidsproof Rotterdam bij een kidsblogger. Bewust één plek per kopje: met twee tips in één antwoord valt er een weg. In de lijst staat sinds die dag ook Lekkers voor thuis (bakker, taart, delicatessen, markt), en een gast mag altijd een eigen kopje toevoegen.
- Meedoen: openbaar alleen "stuur me een berichtje op Instagram". De invulpagina is verborgen en Ferry stuurt de link zelf. In het begin kiest hij bekende Rotterdammers met een eigen achterban.
- Geen naam van de fotograaf onder het portret van Ferry (gemaakt door een voorbijgangster die dat niet wilde). De twee voorbijgangers op het portret hebben ter plekke toestemming gegeven.
- Testlink eerst: Ferry keurt goed op zijn eigen telefoon, daarna pas live.

## Wat er gebouwd is

Zie CLAUDE.md, kopje "Mijn Rotterdam". Kort: `src/mijn-rotterdam/ferry.md` is de eerste aflevering, in conceptstand. De build maakt `/mijn-rotterdam/ferry.html` en de rubriekpagina `/mijn-rotterdam/`, allebei met noindex en buiten de sitemap. Het menu-item en het blok op de homepage staan klaar en verschijnen zodra `concept` uit gaat.

Afwijkingen van de schets, bewust:
- Geen eigen deelknoppen bovenaan de aflevering: de deelknoppen staan op elke pagina al in de footer.
- Foto's hebben de zwarte rand van 2px van de huisstijl.
- Kiem Foei heeft geen link: er is geen eigen website gevonden.
- Onder de intro staat "Door Ferry", met de maand erbij zodra er een publicatiedatum is.

## Live zetten

1. Ferry keurt de testlink goed.
2. In `src/mijn-rotterdam/ferry.md`: de regel `concept: ja` weghalen en `publicatiedatum` invullen.
3. Bouwen en publiceren. Het menu-item, het blok op de homepage en de regels in de sitemap komen dan vanzelf.

## Nog open

- De kop van de homepage heet nu ook "Mijn Rotterdam". Ferry kiest een nieuwe tekst (voorstel: "Ons mooie Rotterdam"). Tot dan staan de kop en het label van het blok onder elkaar met dezelfde naam.
- Let op bij publiceren: volgens Uitagenda Rotterdam is de Euromast van 5 januari tot begin april 2027 dicht voor een verbouwing. In het antwoord "Zondagmiddag met de kids" staat "nog even de Euromast op".
- De verborgen invulpagina voor gasten: geschetst, nog niet gebouwd. Eerst op een testlink, met een proefinzending naar een apart testtabblad.
- Het hulpje `npm run nieuwe-aflevering` bestaat niet; het sjabloon is het hulpje.

## Rubriekpagina in de opzet van Mijn Amsterdam (30 december 2026)

Besluit van Ferry, na het bekijken van de testversie: alleen de rubriekpagina volgt de opzet van het overzicht van Mijn Amsterdam, de rest van de site niet. Mijn Rotterdam is een eigen kopje in het menu en de nieuwste aflevering staat altijd in het blok op de homepage.

- Laptop: de nieuwste aflevering groot (kop en intro links, liggende foto 3:2 rechts), daaronder de eerdere afleveringen als raster van vier naast elkaar (foto 3:2 met de kop eronder). Tablet: drie (vanaf 800px) of twee naast elkaar.
- Telefoon (tot 640px): de grote foto boven de kop, en het raster als lijst met een vierkant fotootje van 84px links en de kop rechts, met een dunne lijn ertussen.
- Geen knoppen op de rubriekpagina: de kop en de foto zijn de link. De knop "Lees de aflevering" is weg; op de homepage heet de knop "Lees het verhaal".
- "Alle afleveringen" (onder een aflevering en op de homepage) en "nieuwste aflevering" (label op de homepage) verschijnen pas vanaf twee afleveringen.
- De liggende foto is het veld deelfoto, met een -mobiel variant. Zonder dat veld snijdt de rubriekpagina het portret bij.
- Getest met een kopie buiten de repo met 9 afleveringen (waaronder een hele lange en een hele korte kop en een zonder liggende foto) op 320, 390, 820, 1280 en 1536 breed, en met 1 en 2 afleveringen live voor het blok op de homepage.

## Bovenkant van de aflevering op een computer (31 december 2026)

Ferry bekeek de live aflevering op zijn laptop en vond dat de kop veel wit had: label, kop, portret en intro stonden onder elkaar in het midden, en de tekst begon pas ver onder de rand van het scherm. Het Parool zet de kop links en de eerste foto breed rechts; dat vond hij mooi.

- Twee varianten als proef aan Ferry getoond op de maat van zijn scherm (1536 bij 777): A met de liggende foto breed rechts, B met het staande portret groot rechts. Ferry koos A.
- Gebouwd: vanaf 900px staan label, kop, intro en naam links en de foto rechts (5 en 8 delen, zoals de grote aflevering op de rubriekpagina). De liggende foto is het veld deelfoto; zonder dat veld staat het staande portret rechts (variant B). Onder 900px is niets veranderd.
- Gemeten op 1536 bij 777: het kopblok is 446px hoog en het eerste antwoord begint op 621px (was ruim 1000px). Getest op 1536, 1280, 1024, 900, 899, 768 en 390 breed; nergens loopt iets buiten beeld.
- Dezelfde dag: de herfstfoto vanaf de Euromast (van Ferry's eigen Instagram, 2 november 2025, vierkant 1440) staat als liggende uitsnede onder Mooiste uitzicht. De broodjesfoto blijft staan (Ferry twijfelde, besloot hem te houden).

## Kleine punten voor de eerste gast (31 december 2026)

Na de laatste twee reviews door Ferry goedgekeurd en gebouwd:

- Het blok op de homepage laadt een portret van 280 breed (-klein) in plaats van de foto van 800 breed.
- Op een tablet is de menuletter minimaal 12,8px en heeft elke menulink tot 1024px breed een onzichtbaar tikvlak van ongeveer 45px hoog.
- Een gewone zin die met "Foto:" begint blijft tekst en stopt de build niet meer (met een melding).
- De foto bovenaan een aflevering begint op een computer gelijk met het label, ook bij een lange kop en intro. De build meldt een quote boven de 90 tekens en een intro boven de 300 tekens.
- Een link naar een eigen tip die nog niet online staat geeft een waarschuwing, net als bij een verhaal.
- Bewust niet gedaan: de krappe tekstkolom tussen 900 en 1000px breed (bijna niemand heeft zijn venster op die breedte).

## Blok op de homepage: compact, met een vangnet van zes weken (30 december 2026)

Ferry vroeg of het logisch is dat Mijn Rotterdam bovenaan de homepage staat, en voor hoe lang. Gemeten met het blok aan: op een telefoon was het al compact (141px, de foto van het eerste verhaal blijft in beeld), op de laptop was het 339px hoog en begonnen de verhalen pas op 792px, onder de rand van een laptopscherm (zonder blok op 453px).

Besluit van Ferry:

- Op tablet en computer een compact blok: klein portret, label, kop, rechts de knop, geen intro. Het blok is 137px hoog, de verhalen beginnen op 590px. De telefoon is op de pixel gelijk gebleven.
- Het blok is een vaste plek die elke maand wisselt naar de nieuwste aflevering. Een nieuw verhaal staat er direct onder, bovenaan het raster.
- Vangnet: is de nieuwste aflevering ouder dan 42 dagen, dan verdwijnt het blok vanzelf van de homepage tot de volgende er is (MR_HOME_DAGEN in build.js). Het menu-item blijft.

Getest met een kopie buiten de repo: datums van 42 en 43 dagen oud, 1 en 2 afleveringen live, op 320, 390, 641, 820, 1024, 1280 en 1536 breed. Bekend: een hele lange kop (met een lange omschrijving voor de naam en een lange quote) maakt het blok op een telefoon hoog; houd quotes voor de kop dus kort.

