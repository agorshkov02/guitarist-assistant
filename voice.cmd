@echo off
setlocal
if not defined GA_MODEL set "GA_MODEL=%LOCALAPPDATA%\GuitaristAssistant\models\giga-am-v2"
if exist "%~dp0node.exe" (
  "%~dp0node.exe" "%~dp0voice\src\main.ts"
) else (
  node "%~dp0voice\src\main.ts"
)