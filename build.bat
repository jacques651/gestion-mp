@echo off
rem Partie 21.2 du manuel : construction de GestionMP.exe (executable Windows autonome, sans Docker)
rem 1. compile le logiciel ; 2. regroupe serveur + pages + PGlite et emballe Node.js 22 avec pkg ;
rem 3. prepare le dossier Livraison_GestionMP (exe + Java portable pour l'import des DAO, si disponible).
title Construction de GestionMP.exe
cd /d "%~dp0"

echo.
echo ==^> Verification de l'outil de packaging (@yao-pkg/pkg)
if not exist "node_modules\.bin\pkg.cmd" (
  echo     Installation de @yao-pkg/pkg ^(une seule fois^)...
  call npm install --save-dev @yao-pkg/pkg
  if errorlevel 1 goto echec
)

echo.
echo ==^> Compilation du logiciel (serveur et pages)
call npm run build
if errorlevel 1 goto echec

echo.
echo ==^> Creation de GestionMP.exe (Node.js 22, Windows 64 bits ; premier passage : telechargement de Node, environ 40 Mo)
node scripts\build-exe.mjs --cible node22-win-x64 --sortie GestionMP.exe
if errorlevel 1 goto echec

echo.
echo ==^> Preparation du dossier de livraison
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\livraison-exe.ps1"
if errorlevel 1 goto echec

echo ========================================================
echo  GestionMP.exe est pret.
echo  A livrer au client : le dossier Livraison_GestionMP
echo  (GestionMP.exe, et runtime\java pour l'import des DAO).
echo ========================================================
pause
exit /b 0

:echec
echo.
echo ERREUR : la construction a echoue. Lisez les messages ci-dessus.
pause
exit /b 1
