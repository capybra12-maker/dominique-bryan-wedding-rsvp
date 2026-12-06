@echo off
title Dominique & Bryan Wedding RSVP Server
cd /d "%~dp0"
echo Starting Dominique & Bryan Wedding RSVP Server...
echo Guest RSVP: http://localhost:3000
echo Host Portal: http://localhost:3000/host (Default Passcode: DB2027)
start "" http://localhost:3000
node server.js
pause
