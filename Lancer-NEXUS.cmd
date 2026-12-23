@echo off
setlocal
cd /d "%~dp0"

rem Utilise l'installation standard de Node.js meme si le PATH de Windows
rem n'a pas encore ete actualise apres l'installation.
if exist "%ProgramFiles%\nodejs\npm.cmd" set "PATH=%ProgramFiles%\nodejs;%PATH%"

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js est introuvable. Installe Node.js LTS puis relance ce fichier.
  echo.
  pause
  exit /b 1
)

echo.
echo Compilation de NEXUS...
call npm.cmd run build
if errorlevel 1 (
  echo.
  echo La compilation a echoue. Regarde les messages ci-dessus.
  echo.
  pause
  exit /b 1
)

echo Preparation de l'executable NEXUS...
call npx.cmd --no-install electron-builder --win --dir --publish never --config.directories.output=release/nexus-lancement
if errorlevel 1 (
  echo La preparation de l'executable a echoue.
  pause
  exit /b 1
)

echo.
echo Lancement de NEXUS...
echo Fermer la fenetre la masque dans la zone de notification.
echo Pour quitter completement : clic droit sur l'icone NEXUS, puis "Quitter NEXUS".
echo.
call "%~dp0release\nexus-lancement\win-unpacked\NEXUS.exe"
if errorlevel 1 (
  echo.
  echo NEXUS s'est arrete avec une erreur.
  pause
)
