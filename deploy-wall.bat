@echo off
setlocal EnableExtensions DisableDelayedExpansion

set "checkOnly="
if /i "%~1"=="--check" set "checkOnly=1"
if not "%~1"=="" if not defined checkOnly (
    echo Usage: deploy-wall.bat [--check]
    exit /b 2
)

set "stage=opening the RaisanWall checkout"
pushd "%~dp0" || exit /b 1
set "RW_LOCAL_CONFIG=%CD%\wrangler.jsonc"
set "RW_BUILD_DIR="
set "insideBuild="

set "stage=fetching GitHub main"
echo Getting the latest pushed commits from GitHub main...
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main
if errorlevel 1 goto :failed

set "revision="
for /f "delims=" %%H in ('git rev-parse --verify refs/remotes/origin/main') do set "revision=%%H"
if not defined revision goto :failed
git log -1 --oneline "%revision%"
echo Local edits and unpublished commits are excluded from this deployment.

set "stage=creating the isolated build folder"
for /f "delims=" %%D in ('powershell.exe -NoProfile -Command "$p = Join-Path ([IO.Path]::GetTempPath()) ('RaisanWall-deploy-' + [guid]::NewGuid().ToString('N')); [IO.Directory]::CreateDirectory($p).FullName"') do set "RW_BUILD_DIR=%%D"
if not defined RW_BUILD_DIR goto :failed

set "stage=exporting the committed files"
git archive --format=tar --output="%RW_BUILD_DIR%\source.tar" "%revision%"
if errorlevel 1 goto :failed
pushd "%RW_BUILD_DIR%" || goto :failed
set "insideBuild=1"
tar.exe -xf source.tar
if errorlevel 1 goto :failed
del /q source.tar

set "stage=installing dependencies"
call npm ci --prefer-offline --no-audit --no-fund
if errorlevel 1 goto :failed

set "stage=applying the local production bindings"
node -e "const fs=require('node:fs'), ts=require('typescript'); function read(path) { const r=ts.readConfigFile(path,ts.sys.readFile); if(r.error) throw new Error('Could not read Wrangler config: '+path); return r.config; } const local=read(process.env.RW_LOCAL_CONFIG), config=read('wrangler.jsonc'); if(local.name!=='raisanwall'||config.name!=='raisanwall') throw new Error('Expected the raisanwall Worker in both Wrangler configs.'); for(const [group,binding,field,pattern] of [['d1_databases','DB','database_id',/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i],['kv_namespaces','SESSION','id',/^[0-9a-f]{32}$/i],['r2_buckets','MEDIA','bucket_name',/^[a-z0-9][a-z0-9-]+$/]]) { const value=local[group]?.find(b=>b.binding===binding)?.[field], target=config[group]?.find(b=>b.binding===binding); if(!value||!pattern.test(value)||/^0+$/.test(value.replaceAll('-',''))||!target) throw new Error('Check production binding '+binding+' in wrangler.jsonc.'); target[field]=value; } fs.writeFileSync('wrangler.jsonc',JSON.stringify(config,null,2));"
if errorlevel 1 goto :failed

set "stage=running tests"
call npm test
if errorlevel 1 goto :failed

if defined checkOnly (
    set "stage=building the Worker"
    call npm run build
    if errorlevel 1 goto :failed
    echo Build passed. No Cloudflare deployment was attempted.
    set "result=0"
    goto :finish
)

set "stage=building and deploying the Worker"
echo Deploying commit %revision% to Cloudflare...
call npm run deploy
if errorlevel 1 goto :failed
echo Deployment complete: https://raisanwall.raisan.workers.dev/
set "result=0"
goto :finish

:failed
echo Update failed while %stage%. See the message above for details.
set "result=1"

:finish
if defined insideBuild popd
if defined RW_BUILD_DIR powershell.exe -NoProfile -Command "$p = [IO.Path]::GetFullPath($env:RW_BUILD_DIR); $root = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([char]92); if ([IO.Path]::GetDirectoryName($p) -eq $root -and [IO.Path]::GetFileName($p) -match '^RaisanWall-deploy-[a-f0-9]{32}$') { Remove-Item -LiteralPath $p -Recurse -Force }"
popd
if not defined checkOnly pause
exit /b %result%
