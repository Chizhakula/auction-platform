@echo off
chcp 65001 >nul
title Auction Platform — PostgreSQL + Backend
set PGBIN=C:\Program Files\PostgreSQL\17\bin
set PGDATA=C:\Users\slava\AppData\Local\PostgreSQL\data
set TASKDIR=C:\Users\slava\OneDrive\Документы\kimi\tasks\2026-12-18\21-33-27-5a99effa

echo === 1/2 PostgreSQL ===
"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -l "C:\Users\slava\AppData\Local\PostgreSQL\server.log" -w start
if errorlevel 1 (
  echo PostgreSQL уже запущен или не удалось стартовать. Смотрите server.log
)

echo === 2/2 Backend (http://localhost:3000) ===
cd /d "%TASKDIR%\auction-platform-backend"
node dist\index.js
