$local=Join-Path $PSScriptRoot '.local'
foreach($part in 'tmp','cache','tools','reports','home','home/roaming','home/local'){
    [void][IO.Directory]::CreateDirectory((Join-Path $local $part))
}
$env:TMP=$env:TEMP="$local\tmp"
$env:HOME=$env:USERPROFILE="$local\home"
$env:APPDATA="$local\home\roaming"
$env:LOCALAPPDATA="$local\home\local"
$env:XDG_CACHE_HOME="$local\cache"
$env:npm_config_cache="$local\cache\npm"
$env:npm_config_userconfig="$local\home\.npmrc"
$env:PNPM_HOME="$local\tools\pnpm"
$env:DSH_HOME="$local\home\.dsh"
$env:PYTHONDONTWRITEBYTECODE="1"
$env:PYTHONNOUSERSITE="1"
