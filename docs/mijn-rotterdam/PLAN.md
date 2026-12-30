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
