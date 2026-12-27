# DOMISTAV Tendry, nová verze

Přehled veřejných zakázek na stavební práce v okolí Hradce Králové pro DOMISTAV HK s.r.o.
Běží vedle původní aplikace a čte její veřejná data, nic do ní nezapisuje.

**Web:** https://iswear99.github.io/domistav-tendry-2/

Pracuje výhradně s veřejnými daty (registr veřejných zakázek, profily zadavatelů, NEN, registr smluv, ARES).
Rozhodnutí o zakázkách (zvažujeme, podáno, skryto) a naše ceny zůstávají jen v prohlížeči, do repozitáře se nikdy nezapisují.

## Stránky

- **Zakázky** (úvodní stránka): aktivní zakázky s lhůtou, místem, hodnotou a prohlídkou, od nejdelší lhůty; třídění na zvažujeme, podáno, skryto.
- **Konkurence**: jak si vedeme; naši soupeři a vítězové v okolí po firmách, u každé průměrný rozdíl ceny a posledních 5 zakázek; seznam zadaných zakázek s nabídkami, smlouvami a rozpočty.
- **Moje účasti**: řízení s naší nabídkou, výsledek, odstup od vítěze, rozpočet vítěze.
- **Ceny konkurence**: položky oceněných rozpočtů ze smluv v registru smluv, srovnání jednotkových cen mezi firmami a s námi, u kódů ÚRS i s cenou ÚRS 2026/II a indexem, export do Excelu.

## Odkud jsou údaje

| Co | Odkud |
|---|---|
| Zakázky, konkurence, účasti | data původní aplikace; bez připojení záložní kopie `data/kopie.js` |
| Nabídkové ceny soupeřů | XML profilů zadavatelů, výsledky na NEN, písemné zprávy v PDF |
| Smlouvy, dodatky a rozpočty | měsíční výpisy registru smluv a smlouvy na profilech zadavatelů |
| Místo, hodnota, prohlídka | stránky zakázek, číselník obcí, ARES |

Data webu obnovuje jednou denně sběr (`sber/spust.py`) a nahrání (`nastroje/nahraj.py`).

## Pro úpravy

- `npm test` spustí všechny testy (Node 24, Python 3.12 s `pypdf`).
- `js/` výpočty a převod dat, `js/stranky/` stránky, `css/web.css` vzhled, `sber/` sběr. Vzhled popisuje `DESIGN.md`.
