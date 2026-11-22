@echo off
rem Partie 21.2 du manuel : GESTION_MP portable (sans Docker) en un double-clic
rem Option : GESTION_MP.bat 1 (demarrer sans menu) ... 5
title GESTION_MP
cd /d "%~dp0"
if not exist "%~dp0scripts\gestion-mp.ps1" (
  echo ERREUR : scripts\gestion-mp.ps1 introuvable a cote de GESTION_MP.bat. Recopiez le kit complet.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\gestion-mp.ps1" %1
if errorlevel 1 (
  echo.
  echo Une erreur s'est produite. Prenez une photo de ce message puis appuyez sur une touche.
  pause >nul
)
