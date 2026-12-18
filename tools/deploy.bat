@echo off
setlocal enabledelayedexpansion

echo ======================================================================
echo             Pra - Motions: Build and Deploy to GitHub
echo ======================================================================
echo.

cd /d "%~dp0.."

:: 1. Verify Prerequisites & Resolve Python
if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
    set "PATH=%LOCALAPPDATA%\Programs\Python\Python314;%LOCALAPPDATA%\Programs\Python\Python314\Scripts;%LOCALAPPDATA%\Programs\Python\Launcher;%PATH%"
    set "PY_EXE=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
) else (
    set "PY_EXE=python"
)

"%PY_EXE%" --version >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Python is not installed or not working!
    pause
    exit /b 1
)

where git >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Git is not installed or not in PATH!
    pause
    exit /b 1
)

:: 2. Run Site-Wide WebP Conversion, Thumb Generation, Asset Check, and Build
echo [1/5] Running WebP optimization, thumbs sync, asset audit, and rebuilding all pages...
"%PY_EXE%" tools\build.py --convert-webp --thumbs --check-assets --prompt-resize
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Build failed! Please review the error above.
    pause
    exit /b %ERRORLEVEL%
)

:: 3. Run Site Verification
echo.
echo [2/5] Verifying site links, CSS, JS, and image assets...
"%PY_EXE%" tools/verify_site.py
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Site verification failed!
    pause
    exit /b %ERRORLEVEL%
)

:: 4. Parse CLI Args & Choose Snapshot Mode (Option 1 default)
echo.
set "COMMIT_MSG="
set "CLEAN_MODE="
for %%A in (%*) do (
    if /i "%%~A"=="--clean" (
        set "CLEAN_MODE=1"
    ) else if /i "%%~A"=="-c" (
        set "CLEAN_MODE=1"
    ) else if /i "%%~A"=="--clean-history" (
        set "CLEAN_MODE=1"
    ) else if /i "%%~A"=="--keep-history" (
        set "CLEAN_MODE=0"
    ) else if /i "%%~A"=="-k" (
        set "CLEAN_MODE=0"
    ) else if "!COMMIT_MSG!"=="" (
        set "COMMIT_MSG=%%~A"
    )
)
if "!COMMIT_MSG!"=="" (
    set "COMMIT_MSG=deploy: site update, assets, and WebP optimization"
)

if "!CLEAN_MODE!"=="" (
    set "CLEAN_CHOICE="
    set /p CLEAN_CHOICE="Reset git history to 1-commit snapshot (saves drive & GitHub space)? [Y/n]: "
    set "CLEAN_MODE=1"
    if /i "!CLEAN_CHOICE!"=="n" set "CLEAN_MODE=0"
    if /i "!CLEAN_CHOICE!"=="no" set "CLEAN_MODE=0"
)

if "!CLEAN_MODE!"=="1" (
    echo [3/5] Creating clean 1-commit snapshot on dev...
    git branch -D clean-snapshot >nul 2>nul
    git checkout --orphan clean-snapshot
    if !ERRORLEVEL! neq 0 (
        echo [ERROR] Failed to create clean orphan branch!
        pause
        exit /b 1
    )
    git add -A
    git commit -m "!COMMIT_MSG!"
    if !ERRORLEVEL! neq 0 (
        echo [ERROR] Clean snapshot commit failed! Restoring dev...
        git checkout -f dev
        git branch -D clean-snapshot >nul 2>nul
        pause
        exit /b 1
    )
    git branch -f dev clean-snapshot
    git checkout -f dev
    git branch -D clean-snapshot >nul 2>nul
    echo Committed clean 1-commit snapshot: "!COMMIT_MSG!"

    :: 5. Force-push rewritten dev history to origin/dev
    echo.
    echo [4/5] Force-pushing clean dev branch to origin/dev...
    git push origin dev --force
    if !ERRORLEVEL! neq 0 (
        echo.
        echo [WARNING] Failed to push dev branch to origin. Check internet/git credentials.
    )
) else (
    echo [3/5] Staging and committing changes to dev...
    git add -A
    git diff --cached --quiet
    if !ERRORLEVEL! neq 0 (
        git commit -m "!COMMIT_MSG!"
        echo Committed: "!COMMIT_MSG!"
    ) else (
        echo No new changes to commit on dev.
    )

    :: 5. Push dev branch to remote
    echo.
    echo [4/5] Pushing dev branch to origin/dev...
    git push origin dev
    if !ERRORLEVEL! neq 0 (
        echo.
        echo [WARNING] Failed to push dev branch to origin. Check internet/git credentials.
    )
)

:: 6. Replace main branch ENTIRELY with current dev branch
echo.
echo [5/5] Mirroring dev branch to main (replaces main entirely on GitHub)...
git branch -f main dev
git push origin dev:main --force
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Failed to push to origin/main!
    pause
    exit /b 1
)

:: 7. Compact .git after remote refs are updated
if "!CLEAN_MODE!"=="1" (
    echo.
    echo [Cleanup] Expiring reflogs and compacting local .git repository...
    git reflog expire --expire=now --all
    git gc --prune=now --aggressive
) else (
    git gc --auto
)

echo.
echo ======================================================================
echo  SUCCESS: Site successfully built, optimized, committed, and deployed!
echo  main branch on GitHub is now an exact 1:1 mirror of dev.
echo  GitHub Pages is deploying your latest changes.
echo ======================================================================
echo.
pause
