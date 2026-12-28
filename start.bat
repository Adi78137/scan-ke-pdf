@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Memasang dependensi sekali saja...
  call npm install
)
call npm run dev -- --open
