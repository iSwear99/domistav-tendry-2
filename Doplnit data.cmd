@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Doplnuji ceny, smlouvy a rozpocty. Trva to nejvys 40 minut.
python -X utf8 -B sber\spust.py --minut 40
if not "%1"=="tise" pause
