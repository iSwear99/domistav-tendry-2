@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo %date% %time% >> data\denne.log
python -X utf8 -B sber\spust.py --minut 150 >> data\denne.log 2>&1
python -X utf8 -B nastroje\nahraj.py >> data\denne.log 2>&1
