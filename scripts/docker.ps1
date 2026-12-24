<#
.SYNOPSIS
  Run a command inside the project's Linux toolchain container.
.EXAMPLE
  ./scripts/docker.ps1 bun install
  ./scripts/docker.ps1 bun run build
  ./scripts/docker.ps1 -Ports bun run dev     # publishes http://localhost:1420
  ./scripts/docker.ps1 -Build                 # (re)build the toolchain image
  ./scripts/docker.ps1 -Android -Build        # (re)build the Android toolchain image
  ./scripts/docker.ps1 -Android bun run build:android         # release APK and AAB (arm64-v8a)
  ./scripts/docker.ps1 -Android bun run build:android:debug   # debug APK for the emulator (x86_64)
  ./scripts/docker.ps1 -Emulator -Build                       # (re)build the emulator image
  ./scripts/docker.ps1 -Emulator bun run emulator:check       # check the debug APK on the emulator
  ./scripts/docker.ps1 -Website bun install                   # packages of the website
  ./scripts/docker.ps1 -Website bun run build                 # build the website
  ./scripts/docker.ps1 -Website -Ports bun run dev            # http://localhost:4330/fitvora/
#>
param(
  [switch]$Ports,
  [switch]$Build,
  # Use the Android toolchain service (JDK, Android SDK/NDK, Rust Android targets).
  [switch]$Android,
  # Use the Android emulator service (needs /dev/kvm on the Docker host).
  [switch]$Emulator,
  # Work in website/ (plain Bun image, nothing to build first).
  [switch]$Website,
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Command
)

# 'Stop' would turn Docker's progress output on stderr into a terminating
# NativeCommandError under Windows PowerShell 5.1; exit codes are checked instead.
$ErrorActionPreference = 'Continue'
Set-Location (Join-Path $PSScriptRoot '..')

$service = if ($Website) { 'website' } elseif ($Emulator) { 'android-emulator' } elseif ($Android) { 'android' } else { 'dev' }

if ($Build) {
  if ($Website) {
    docker compose --profile website pull website
    exit $LASTEXITCODE
  }
  # The Android images build on top of the dev image, so build that first.
  docker compose build dev
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  if ($Android -or $Emulator) { docker compose --profile android build $service }
  exit $LASTEXITCODE
}

if (-not $Command -or $Command.Count -eq 0) { $Command = @('bash') }

$runArgs = @('compose')
if ($Android -or $Emulator) { $runArgs += @('--profile', 'android') }
if ($Website) { $runArgs += @('--profile', 'website') }
$runArgs += @('run', '--rm')
if ($Ports) { $runArgs += '--service-ports' }
$runArgs += $service
$runArgs += $Command

& docker @runArgs
exit $LASTEXITCODE
