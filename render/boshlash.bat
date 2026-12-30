@echo off
chcp 65001 >nul
title AI HOME
cd /d "%~dp0"
if not exist sozlama.txt (
  echo sozlama.txt topilmadi. Botga /kompyuter deb yozing va kelgan faylni shu papkaga qoying.
  pause
  exit /b 1
)
if not exist uv.exe (
  echo Birinchi marta: kerakli dasturlar yuklanadi, 1 GB atrofida. Bir marta boladi.
  powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip -OutFile uv.zip; Expand-Archive uv.zip . -Force; Remove-Item uv.zip" || goto xato
)
if not exist muhit\tayyor.txt (
  uv.exe venv --python 3.13 --clear muhit || goto xato
  uv.exe pip install --python muhit\Scripts\python.exe -r requirements.txt || goto xato
  echo ok> muhit\tayyor.txt
)
if not exist assets\tayyor.txt (
  echo Material va mebel modellari yuklanyapti...
  muhit\Scripts\python.exe get_assets.py || goto xato
  echo ok> assets\tayyor.txt
)
muhit\Scripts\python.exe worker.py
if not "%errorlevel%"=="3" goto tugadi
if exist vc-ornatildi.txt goto tugadi
echo.
echo Windows uchun Microsoft Visual C++ qoshimchasi yetishmayotgan bolishi mumkin, 25 MB. Hozir ornatiladi.
echo Windows ruxsat sorasa, Ha ni bosing.
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest https://aka.ms/vs/17/release/vc_redist.x64.exe -OutFile vc.exe; $p = Start-Process .\vc.exe -ArgumentList '/install','/passive','/norestart' -Verb RunAs -Wait -PassThru; Remove-Item vc.exe; Write-Host ('Ornatish tugadi: ' + $p.ExitCode)" || goto xato
echo ok> vc-ornatildi.txt
muhit\Scripts\python.exe worker.py
:tugadi
pause
exit /b
:xato
echo.
echo Yuklab bolmadi. Internetni tekshirib, faylni qayta bosing. Yana chiqmasa, shu oynani suratga olib yuboring.
pause
