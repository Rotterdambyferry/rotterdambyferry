---
# Mijn Rotterdam: sjabloon voor een nieuwe aflevering.
# Kopieer dit bestand naar src/mijn-rotterdam/<naam>.md (kleine letters,
# streepjes, bijvoorbeeld "patrick.md"). Het adres wordt dan
# rotterdambyferry.nl/mijn-rotterdam/<naam>.html.
# Bestanden die met _ beginnen worden nooit gebouwd.

# Voornaam (of voor- en achternaam) zoals hij in de kop komt.
naam:
# Leeftijd in jaren. Mag leeg.
leeftijd:
# Wat iemand doet, in kleine letters, komt voor de naam in de kop:
# "Het Rotterdam van trambestuurder Edwin (48)". Mag leeg.
wat:
# De mooiste zin uit de antwoorden, zonder aanhalingstekens en zonder punt.
# Houd hem kort, tot ongeveer 90 tekens: hij staat groot in de kop.
quote:
# Twee zinnen in de derde persoon: wie het is, plus drie plekken als voorproefje.
# Tot ongeveer 300 tekens.
intro:
# Het portret: staand 4:5, in assets/img, met een -mobiel variant ernaast
# (800 breed) en een -klein variant (280 breed, voor het blok op de homepage).
# Die varianten maakt Claude Code voor je uit het grote bestand.
portret:
portret_alt:
# Liggende foto (3:2, minimaal 1000 bij 630), met een -mobiel variant ernaast.
# Voor het delen (WhatsApp, Facebook), voor de rubriekpagina en voor de
# bovenkant van de aflevering op een computer (kop links, deze foto rechts).
# Leeg: dan staat op een computer het staande portret rechts en snijdt de
# rubriekpagina het portret bij.
deelfoto:
# De regel onder de intro. Bij gasten: Opgetekend door Ferry
door: Opgetekend door Ferry
# Titel en omschrijving voor Google. Omschrijving: 120 tot 155 tekens.
seotitel:
omschrijving:
# JJJJ-MM-DD. Verplicht zodra concept uit staat. Let op: zonder concept en
# met een datum in de toekomst bestaat de pagina tot die dag helemaal niet,
# ook niet op de testlink. Wil je een aflevering vooraf laten nalezen, laat
# concept dan op ja staan tot de dag dat ze live gaat.
publicatiedatum:
# ja = testlink: de pagina bestaat wel, maar staat niet in het menu, niet op
# de homepage, niet in de sitemap en niet in Google. Weghalen of "nee" om
# de aflevering live te zetten. Iets anders dan ja of nee stopt de build.
concept: ja
---

## Mijn wijk

Het antwoord, als gewone tekst. Een link naar een eigen verhaal of naar een
zaak gaat zo: [De Vijgeboom](https://rotterdambyferry.nl/posts/vijgeboom.html).

## Favoriete restaurant

Elk kopje begint met twee hekjes. Minimaal 12 kopjes per aflevering.
Twee plekken bij dezelfde vraag? Geef elke plek een eigen kopje, met een
cijfer tussen haakjes: Geheim adresje (2), Geheim adresje (3). Een eigen
kopje mag ook.

foto: bestandsnaam.jpg | alt-tekst | bijschrift | https://rotterdambyferry.nl/posts/voorbeeld.html

Een fotoregel staat op een eigen regel onder het antwoord waar de foto bij
hoort. Het vierde stuk (de link naar een eigen verhaal) mag weg. Een vijfde
stuk kan de uitsnede verschuiven, bijvoorbeeld 50% 75%.
