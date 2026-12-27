@echo off
cd /d "%~dp0"
title Verifikasi klaim kendaraan
where node >nul 2>nul || (echo Node.js belum terpasang. Unduh dari https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
echo.
echo  Webnya dijalankan Laragon. Buka Laragon dan klik Start All dulu.
echo  Berkas ini menyiapkan blockchain-nya:
echo.
echo  1. Mode simulasi  (ringan, data hilang kalau ditutup)
echo  2. Mode Besu      (blockchain konsorsium 4 node, perlu Docker Desktop)
echo.
choice /c 12 /n /m "Pilih 1 atau 2: "
set BUKA_BROWSER=1
if errorlevel 2 goto besu
docker compose -f jaringan-besu/docker-compose.yml ps -q 2>nul | findstr . >nul && (echo Mematikan jaringan Besu dulu, datanya tetap tersimpan... & call npm run besu:mati)
call npm run mulai
pause
exit /b
:besu
docker info >nul 2>nul || (echo Docker Desktop belum menyala. Buka dulu, tunggu siap, lalu coba lagi. & pause & exit /b 1)
call npm run besu:siapkan
call npm run besu:nyala || (pause & exit /b 1)
call npm run mulai:besu
pause
