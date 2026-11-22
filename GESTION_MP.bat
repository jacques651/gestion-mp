@echo off
rem Partie 21.2 du manuel : GESTION_MP en un double-clic (demarrer, mettre a jour, OCR, arreter, journal)
rem Option en ligne de commande : GESTION_MP.bat 1 (demarrer sans menu) ... 5
title GESTION_MP
cd /d "%~dp0"
if not exist "%~dp0scripts\demarrer.ps1" (
  echo ERREUR : le fichier scripts\demarrer.ps1 est introuvable a cote de GESTION_MP.bat.
  echo Recopiez le dossier scripts complet sur la cle.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\demarrer.ps1" %1
rem En cas d'erreur, la fenetre reste ouverte pour lire le message
if errorlevel 1 (
  echo.
  echo Une erreur s'est produite. Prenez une photo de ce message puis appuyez sur une touche.
  pause >nul
)
