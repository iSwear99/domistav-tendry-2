# Vzhled nového webu DOMISTAV Tendry

Závazný směr pro stavbu webu.
Pracuje se s doplňkem antislop v režimu „průběžně při práci“.

Čtení zadání: interní manažerský podklad pro vedení stavební firmy, styl technického výkresu a tištěné zprávy.
Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

| Oblast | Pravidlo | Důvod |
|---|---|---|
| Barvy | Černá `#14181c` na šedém podkladu `#f2f4f5`, obsah v bílých kartách. Oranžová `#f87840` jen pro: kde jsem (aktivní stránka), co je na řadě (jedno hlavní tlačítko), štítek „nové“ a náš řádek mezi uchazeči. Ocelová `#33566e` (tmavý vzhled `#9cc0d6`) pro výběr řádku, štítky druhu a místa a pruhy grafů. Červená jen pro lhůty do 7 dnů, hnědooranžová `#8a3f12` pro změny a blížící se prohlídku. | Ocelová a karty vycházejí z původní aplikace, na kterou jsou kolegové zvyklí. Oranžová zůstává vzácná, proto je vidět. |
| Písmo | Barlow na čtení, Barlow Condensed na nadpisy a hlavní čísla | Firemní písmo. Úřední názvy zakázek jsou dlouhé, úzké písmo je udrží pohromadě. |
| Přehled | Pruh čtyř čísel (první tmavý: lhůty do 7 dnů), pod ním co řešit teď, kdy lhůty končí, co se změnilo, jak si vedeme, s kým soutěžíme, kdo v okolí vyhrává. Žádné puntíky ani osy, čísla a krátké pruhy s popisem textem. | Uživatel chtěl přehled jasný na první pohled. |
| Seznam zakázek | Karta na řádek jako v původní aplikaci: název, zadavatel, štítky (druh, místo a km, prohlídka, CPV), hodnota, rámeček s počtem dnů do lhůty, tři ikony (zvažujeme, nabídka podána, skrýt). | Blíž původní verzi, kterou kolegové znají. |
| Motiv | Rámeček s počtem dnů do lhůty, stejný na Přehledu i v seznamu; v detailu kóta od vyhlášení do lhůty. | Nese údaj, ne ozdoba. |
| Stín, rohy | Stín jen u výsledků hledání. Rohy 3 až 4 px. | |
| Pohyb | Jen změna barvy při najetí. Respektuje nastavení „omezit pohyb“. | Pracovní nástroj. |
| Texty | Česky, bez dlouhých pomlček a reklamních slov. Prázdný stav říká proč a co dál. | |

## Co musí zůstat

- Jeden nadpis první úrovně na stránku, na Přehledu je to hlavní zpráva dne („Do 7 dnů končí lhůta u 8 zakázek“).
- V náhledu zakázky jsou první lhůta, hodnota, místo a prohlídka.
- Ceny konkurence: rozpočty, položky a firmy; každé číslo s odkazem na dokument, ze kterého je vyčtené.
- Hodnocení AI není hlavní údaj: v náhledu sbalené úplně dole, filtr v Dalších filtrech, vyřazené zakázky v záložce vpravo stranou. Na Přehledu a v řádcích seznamu se neukazuje.
- Údaj, který zdroj nemá, se přizná slovem „neuvedena“. Odvozené místo říká, z čeho je odvozené.
- Každé pole má viditelný popisek, každý prvek jde ovládat klávesnicí a má viditelný obrys.
- Kontrast textu nejméně 4,5 : 1, u velkého písma 3 : 1, ve světlém i tmavém vzhledu.
  Výjimka: nápis TENDRY vedle loga je oranžový (2,7 : 1), je součástí značky.
- Na mobilu mají prvky výšku nejméně 44 px, stránka se neposouvá do strany. Tisk Přehledu má nejvýš 2 strany A4.
- Pravidla pro úzkou obrazovku jen v `@media screen`, jinak se použijí i při tisku.
