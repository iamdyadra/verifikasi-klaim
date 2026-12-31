@echo off
cd /d "%~dp0"
title Verifikasi klaim kendaraan
where node >nul 2>nul || (echo Node.js belum terpasang. Unduh dari https://nodejs.org & pause & exit /b 1)
node -e "process.exit(+process.versions.node.split('.')[0]>=22?0:1)" || (echo Node.js terlalu lama. Perlu versi 22 atau lebih baru dari https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
set BUKA_BROWSER=1

:menu
echo.
echo  Verifikasi klaim kendaraan
echo.
echo  1. Nyalakan sistem          blockchain konsorsium Besu, 4 node
echo  2. Nyalakan mode cadangan   simulasi 1 node, kalau Docker bermasalah
echo  3. Ganti password
echo  4. Matikan semuanya
echo.
choice /c 1234 /n /m "Pilih 1 sampai 4: "
if errorlevel 4 goto mati
if errorlevel 3 goto password
if errorlevel 2 goto cadangan

node skrip/mulai.js besu
pause
exit /b
:cadangan
node skrip/mulai.js
pause
exit /b
:password
node skrip/password.js
goto menu
:mati
node skrip/matikan.js
pause
