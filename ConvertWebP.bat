@echo off
setlocal enabledelayedexpansion

if not exist "webp" mkdir "webp"

echo Starting Batch Conversion...

for %%f in (images\*.jpg) do (
    echo Converting %%f...
    .\cwebp.exe -q 75 "%%f" -o "webp\%%~nf.webp"
)

for %%f in (images\*.png) do (
    echo Converting %%f...
    .\cwebp.exe -q 75 "%%f" -o "webp\%%~nf.webp"
)

echo Batch Conversion Completed.
