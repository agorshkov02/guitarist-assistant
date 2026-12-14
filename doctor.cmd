@echo off
if exist "%~dp0node.exe" (
  "%~dp0node.exe" "%~dp0scripts\doctor.mjs"
) else (
  node "%~dp0scripts\doctor.mjs"
)