# Vzhled nového webu DOMISTAV Tendry

Závazný směr pro stavbu webu. Vzor v kódu: `nahledy/web.sablona.html`.
Pracuje se s doplňkem antislop v režimu „průběžně při práci“.

Čtení zadání: interní manažerský podklad pro vedení stavební firmy, styl technického výkresu a tištěné zprávy.
Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

| Oblast | Pravidlo | Důvod |
|---|---|---|
| Barvy | Černá `#14181c` na bílé nese text i grafy. Oranžová `#f87840` jen pro tři věci: kde jsem (aktivní stránka, podtržení odkazů), co je teď na řadě (jedno tlačítko na obrazovku), to jsme my (náš řádek mezi uchazeči). Červená jen pro lhůty do 7 dnů. Modrá, zelená a žlutá se nepoužívají. | Když je oranžová všude, nic neznamená. Černá a oranžová jsou barvy loga. |
| Písmo | Barlow na čtení, Barlow Condensed na nadpisy a hlavní čísla | Firemní písmo. Úřední názvy zakázek jsou dlouhé, úzké písmo je udrží pohromadě. |
| Motiv | Kóta ze stavebního výkresu (čára se šikmými zářezy). Jen pro skutečnou vzdálenost: dny do lhůty, odstup od vítěze. Nikdy jako ozdoba. | Patří ke stavební firmě a nese údaj. |
| Značky | Plná = zakázka / vyhráno, prázdná = nevyhráno. Stejně v grafech i seznamech, vždy s textem. | Čitelné bez barev a po vytištění. |
| Plocha | Žádné krabičky. Části dělí silná linka a volné místo, seznam a detail jedna svislá čára. | Krabička kolem všeho nic nezvýrazní. |
| Stín, rohy | Stín jen u výsledků hledání (leží nad stránkou). Rohy 3 px jen u ovládacích prvků. | |
| Pohyb | Jen změna barvy při najetí. Respektuje nastavení „omezit pohyb“. | Pracovní nástroj. |
| Texty | Česky, bez dlouhých pomlček a reklamních slov. Prázdný stav říká proč a co dál. | |

## Co musí zůstat

- Jeden nadpis první úrovně na stránku, na Přehledu je to hlavní zpráva dne („Do 7 dnů končí lhůta u 8 zakázek“).
- Seznam zakázek je tabulka: lhůta a kolik zbývá, zakázka a zadavatel, místo a km, předpokládaná hodnota, vyhlášeno. Štítky jen „nové“ a „změna“, blížící se prohlídka textem. V náhledu jsou první lhůta, hodnota, místo a prohlídka.
- Hodnocení AI není hlavní údaj: v náhledu sbalené úplně dole, filtr v Dalších filtrech, vyřazené zakázky v záložce vpravo stranou. Na Přehledu a v řádcích seznamu se neukazuje.
- Údaj, který zdroj nemá, se přizná slovem „neuvedena“. Odvozené místo říká, z čeho je odvozené.
- Každé pole má viditelný popisek, každý prvek jde ovládat klávesnicí a má viditelný obrys.
- Kontrast textu nejméně 4,5 : 1, u velkého písma 3 : 1, ve světlém i tmavém vzhledu.
  Výjimka: nápis TENDRY vedle loga je oranžový (2,7 : 1), je součástí značky.
- Na mobilu mají prvky výšku nejméně 44 px, stránka se neposouvá do strany. Tisk Přehledu má nejvýš 2 strany A4.
- Pravidla pro úzkou obrazovku jen v `@media screen`, jinak se použijí i při tisku.
