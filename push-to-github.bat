@echo off
cd /d "%~dp0"
echo ==== RAGNEX: push to github.com/hemalatha-0307/RAGNEX ====
if not exist .git git init
git config user.name "Hemalatha M"
git config user.email "hemalatha280307@gmail.com"
git add .
echo.
echo ---- Files that will be pushed ----
git status --short
echo.
echo Check the list: there should be NO .env, venv, uploads or node_modules.
echo Close this window now to CANCEL, or
pause
git commit -m "Add RAGNEX: hybrid retrieval, reranking, Neo4j knowledge graph, dashboards"
git branch -M main
git remote remove origin 2>nul
git remote add origin https://github.com/hemalatha-0307/RAGNEX.git
git push -u origin main --force
echo.
echo ==== Done. ====
pause
