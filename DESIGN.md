# Vzhled nového webu DOMISTAV Tendry

Závazný směr pro stavbu webu.
Pracuje se s doplňkem antislop v režimu „průběžně při práci“.

Čtení zadání: interní manažerský podklad pro vedení stavební firmy, styl technického výkresu a tištěné zprávy.
Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

| Oblast | Pravidlo | Důvod |
|---|---|---|
| Barvy | Černá `#14181c` na šedém podkladu `#f2f4f5`, obsah v bílých kartách. Oranžová `#f87840` jen pro: kde jsem (aktivní stránka), co je na řadě (jedno hlavní tlačítko), štítek „nové“ a náš řádek mezi uchazeči. Ocelová `#33566e` (tmavý vzhled `#9cc0d6`) pro výběr řádku, štítky druhu a místa a pruhy grafů. Červená jen pro lhůty do 7 dnů, hnědooranžová `#8a3f12` pro změny a blížící se prohlídku. | Ocelová a karty vycházejí z původní aplikace, na kterou jsou kolegové zvyklí. Oranžová zůstává vzácná, proto je vidět. |
| Písmo | Barlow na čtení, Barlow Condensed na nadpisy a hlavní čísla | Firemní písmo. Úřední názvy zakázek jsou dlouhé, úzké písmo je udrží pohromadě. |
| Konkurence | Nahoře jeden pruh: letos vyhráno, výhry po letech, odstup od vítěze, cena proti odhadu. Pod ním karta na firmu: jméno, počet setkání nebo výher a průměrný rozdíl ceny s počtem zakázek, menším písmem posledních 5 zakázek a rozdíl u každé. Rozdíl se píše slovy (levnější, dražší, pod odhadem), v tabulkách detailu znaménkem. Průměr cen různých staveb se neukazuje nikde. | Každá stavba je jiná, srovnat jde jen firmy uvnitř jednoho řízení. |
| Seznam zakázek | Karta na řádek jako v původní aplikaci: název, zadavatel, štítky (druh, místo a km, prohlídka, CPV), hodnota, rámeček s počtem dnů do lhůty, tři ikony (zvažujeme, nabídka podána, skrýt). Výchozí řazení od nejdelší lhůty, bez lhůty podle odhadu 30 dnů od vyhlášení. | Blíž původní verzi, kterou kolegové znají. |
| Motiv | Rámeček s počtem dnů do lhůty, stejný u všech zakázek; v detailu kóta od vyhlášení do lhůty. | Nese údaj, ne ozdoba. |
| Stín, rohy | Stín jen u výsledků hledání. Rohy 3 až 4 px. | |
| Pohyb | Jen změna barvy při najetí. Respektuje nastavení „omezit pohyb“. | Pracovní nástroj. |
| Texty | Česky, bez dlouhých pomlček a reklamních slov. Prázdný stav říká proč a co dál. | |

## Co musí zůstat

- Jeden nadpis první úrovně na stránku. Web začíná stránkou Zakázky, samostatný přehled nemá.
- U každého průměru stojí, z kolika zakázek je. Cena, kterou neznáme, se napíše („její cenu neznáme“), nikdy se nevynechá mlčky.
- V náhledu zakázky jsou první lhůta, hodnota, místo a prohlídka.
- Ceny konkurence: rozpočty, položky, položky ÚRS a firmy; index proti ÚRS je desetinné číslo (0,86), procenta jen pod ním v detailu; každé číslo s odkazem na dokument, ze kterého je vyčtené.
- Hodnocení AI není hlavní údaj: v náhledu sbalené úplně dole, filtr v Dalších filtrech, vyřazené zakázky v záložce vpravo stranou. V řádcích seznamu se neukazuje.
- Údaj, který zdroj nemá, se přizná slovem „neuvedena“. Odvozené místo říká, z čeho je odvozené.
- Každé pole má viditelný popisek, každý prvek jde ovládat klávesnicí a má viditelný obrys.
- Kontrast textu nejméně 4,5 : 1, u velkého písma 3 : 1, ve světlém i tmavém vzhledu.
  Výjimka: nápis TENDRY vedle loga je oranžový (2,7 : 1), je součástí značky.
- Na mobilu mají prvky výšku nejméně 44 px, stránka se neposouvá do strany. Tisk vytiskne právě zobrazený seznam nebo karty bez filtrů a detailu, 20 karet firem má nejvýš 3 strany A4.
- Pravidla pro úzkou obrazovku jen v `@media screen`, jinak se použijí i při tisku.
