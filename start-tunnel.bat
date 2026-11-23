@echo off
title Cloudflare Tunnel - PENTA+ Asesmen ASN
echo ========================================================
echo   PENTA+ (Penilaian Kompetensi dan Potensi ASN)
echo   Membuka Akses Online via Cloudflare Tunnel
echo ========================================================
echo.
echo Memastikan backend (port 3000) dan frontend (port 5173) aktif...
echo Silakan tunggu URL publik https://*.trycloudflare.com muncul di bawah:
echo.

"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:5173

pause
