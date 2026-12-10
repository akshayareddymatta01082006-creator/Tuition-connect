@echo off
setlocal
cd /d "%~dp0"
if not exist out mkdir out
echo Compiling Tuition Connect...
javac -encoding UTF-8 -d out src\JsonUtil.java src\Database.java src\Main.java
if errorlevel 1 (
  echo Compilation failed!
  pause
  exit /b 1
)
echo Starting Tuition Connect on http://localhost:8080 ...
start "" http://localhost:8080
java -cp out Main 8080
