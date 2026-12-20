<#
.SYNOPSIS
  Shows how full a Claude Code session's context is, from its local transcript.

.DESCRIPTION
  Read only. Makes no network or API calls, and adds nothing to the conversation.
  Prints only token counts, the session id, the model name, times and percentages.

  Two different numbers:
    Context     what the model holds now. It comes from the latest request only.
    Cumulative  every request in the session added up. Each request sends the
                context again, so this is far larger and says nothing about space.

  Input of one request = input_tokens + cache_creation_input_tokens + cache_read_input_tokens.
  The three never overlap. The cache_creation 5m/1h figures and "iterations" repeat the
  same tokens, so they are left out. One request is written as several lines that share
  a message id, so it is counted once.

  Limits of the estimate:
    - Context is the latest request's input plus its output. The next request may keep
      less of the output (thinking can be dropped), and adds whatever is new.
    - Anything added since the last request (your next prompt, tool results, /context
      output) is not counted until a request sends it.
    - Right after a compaction the context is "unknown" until the next request. The size the
      transcript records there leaves out the system prompt and tools (70,000 to 100,000
      tokens in the sessions tested), so it is shown only as a note.
    - The transcript does not record the window size. See -ContextWindow.
    - Subagents have their own contexts and transcripts, and are not included.
    - A forked or resumed session can copy older requests, which Cumulative then includes.
    - The transcript format is not a public API, so a Claude Code update can change it.

.PARAMETER SessionId
  A session id, or the start of one. Default: the project's most recently written session.

.PARAMETER ProjectPath
  The project folder. Default: the current folder, or its nearest parent with sessions.

.PARAMETER ContextWindow
  Window size in tokens. Default: autoCompactWindow in the user's Claude settings (the
  model's own value first), else 200000. Project settings are not read.

.PARAMETER AutoCompactBuffer
  Tokens Claude Code keeps free before it compacts. Default 33000, as /context showed on 2.1.353.

.PARAMETER List
  List the project's sessions, newest first, and stop.

.PARAMETER Json
  Print JSON instead of text.

.PARAMETER Live
  Keep watching this session and print a line for each new request. Ctrl+C stops it.
  It stays on this session. Restart it to follow a newer one.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\context-usage.ps1
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\context-usage.ps1 -SessionId 71a1d5fa -Live
#>
[CmdletBinding()]
param(
  [string]$SessionId,
  [string]$ProjectPath = (Get-Location).ProviderPath,
  [ValidateRange(0, 100000000)][int]$ContextWindow = 0,
  [ValidateRange(0, 100000000)][int]$AutoCompactBuffer = 33000,
  [switch]$List,
  [switch]$Json,
  [switch]$Live,
  [ValidateRange(1, 3600)][int]$IntervalSeconds = 2
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

function Stop-WithMessage([string]$Message) {
  [Console]::Error.WriteLine($Message)
  exit 1
}

function Find-SessionFolder([string]$ConfigDir, [string]$Path) {
  # Claude Code names the folder after the project path, with "-" for anything but letters and digits.
  $dir = [IO.Path]::GetFullPath($Path)
  if ($dir.Length -gt 3) { $dir = $dir.TrimEnd('\', '/') }
  while ($dir) {
    $folder = Join-Path $ConfigDir ('projects\' + ($dir -replace '[^A-Za-z0-9]', '-'))
    if (Test-Path -LiteralPath $folder -PathType Container) { return $folder }
    $dir = [IO.Path]::GetDirectoryName($dir)
  }
}

function Get-Window([string]$ConfigDir, [string]$Model) {
  if ($ContextWindow -gt 0) { return @($ContextWindow, '-ContextWindow') }
  try {
    $settings = Get-Content -LiteralPath (Join-Path $ConfigDir 'settings.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $perModel = $settings.PSObject.Properties['modelSettings']
    if ($perModel -and $Model) {
      $entry = $perModel.Value.PSObject.Properties[$Model]
      if ($entry -and $entry.Value.PSObject.Properties['autoCompactWindow']) {
        return @([int]$entry.Value.autoCompactWindow, 'user settings')
      }
    }
    if ($settings.PSObject.Properties['autoCompactWindow']) { return @([int]$settings.autoCompactWindow, 'user settings') }
  } catch { }  # No readable settings: use the fallback.
  return @(200000, 'fallback, set -ContextWindow')
}

function New-State {
  @{
    Offset = [long]0; Partial = $false; Skipped = 0; Requests = @{}; Latest = $null
    Compactions = 0; CompactedSince = $false; PostTokens = $null; Changes = 0
  }
}

function Get-Count([string]$Text, [string]$Name) {
  $m = [regex]::Match($Text, '"' + $Name + '":(\d+)')
  if ($m.Success) { return [long]$m.Groups[1].Value }
  return [long]0
}

function Read-Line([hashtable]$State, [string]$Line) {
  if ($Line.Contains('"subtype":"compact_boundary"') -and $Line.Contains('"type":"system"')) {
    $m = [regex]::Match($Line, '"postTokens":(\d+)')
    $State.PostTokens = if ($m.Success) { [long]$m.Groups[1].Value } else { $null }
    $State.CompactedSince = $true
    $State.Compactions++
    $State.Changes++
    return
  }
  if (-not $Line.Contains('"type":"assistant"') -or $Line.Contains('"isSidechain":true')) { return }

  if (-not $Line.EndsWith('}')) { $State.Skipped++; return }

  # Usage comes after the message content, so the last match is the real one.
  $at = $Line.LastIndexOf('"usage":{')
  if ($at -lt 0) { return }
  $usage = $Line.Substring($at)
  $id = [regex]::Match($Line, '"id":"(msg_[A-Za-z0-9_-]+)"')
  if (-not $id.Success) { return }  # Local error messages have no API message id.
  if ($usage -notmatch '"input_tokens":\d') { $State.Skipped++; return }

  $model = [regex]::Match($Line, '"model":"([A-Za-z0-9._:/@\[\]-]+)"')
  $time = [regex]::Match($Line, '"timestamp":"([0-9T:.Z-]+)"', 'RightToLeft')
  $request = @{
    Id = $id.Groups[1].Value
    Model = $model.Groups[1].Value
    Time = $time.Groups[1].Value
    Input = Get-Count $usage 'input_tokens'
    Write = Get-Count $usage 'cache_creation_input_tokens'
    Read = Get-Count $usage 'cache_read_input_tokens'
    Output = Get-Count $usage 'output_tokens'
  }
  # An interrupted request can be logged with all zeros. It says nothing about the context.
  if ($request.Input + $request.Write + $request.Read -eq 0) { return }
  if (-not $State.Requests.ContainsKey($request.Id)) { $State.Changes++ }
  $State.Requests[$request.Id] = $request
  $State.Latest = $request
  $State.CompactedSince = $false
}

function Update-State([hashtable]$State, [string]$Path) {
  # Shared access, so Claude Code can keep writing. Starts where the last read ended.
  $stream = New-Object IO.FileStream($Path, 'Open', 'Read', 'ReadWrite, Delete')
  try {
    if ($stream.Length -lt $State.Offset) {
      $fresh = New-State
      foreach ($key in @($fresh.Keys)) { $State[$key] = $fresh[$key] }
    }
    [void]$stream.Seek($State.Offset, 'Begin')
    $bytes = New-Object byte[] ($stream.Length - $State.Offset)
    $length = 0
    while ($length -lt $bytes.Length) {
      $n = $stream.Read($bytes, $length, $bytes.Length - $length)
      if ($n -eq 0) { break }
      $length += $n
    }
  } finally { $stream.Dispose() }
  if ($length -eq 0) { return }

  # A last line with no newline is still being written, or was cut off. Leave it for the next read.
  $end = [Array]::LastIndexOf($bytes, [byte]10, $length - 1) + 1
  $State.Partial = $end -lt $length
  $State.Offset += $end
  $reader = New-Object IO.StringReader([Text.Encoding]::UTF8.GetString($bytes, 0, $end))
  while ($null -ne ($line = $reader.ReadLine())) { Read-Line $State $line }
}

function Get-Report([hashtable]$State, [string]$Id, [string]$ConfigDir) {
  $sum = @{ Input = [long]0; Write = [long]0; Read = [long]0; Output = [long]0 }
  foreach ($request in $State.Requests.Values) {
    foreach ($key in 'Input', 'Write', 'Read', 'Output') { $sum[$key] += $request[$key] }
  }
  $last = $State.Latest
  $model = if ($last) { $last.Model } else { '' }
  $window = Get-Window $ConfigDir $model
  $context = $null
  $basis = 'no API request yet'
  if ($State.CompactedSince) {
    $basis = 'compacted, unknown until the next request'
    if ($null -ne $State.PostTokens) { $basis += "; $(Format-Count $State.PostTokens) kept, without system prompt and tools" }
  } elseif ($last) {
    $context = $last.Input + $last.Write + $last.Read + $last.Output
    $basis = 'estimate: latest input + output'
  }
  $known = $null -ne $context
  [pscustomobject][ordered]@{
    sessionId = $Id
    model = $model
    latestRequestAt = if ($last) { $last.Time } else { $null }
    latestInputTokens = if ($last) { $last.Input + $last.Write + $last.Read } else { $null }
    latestUncached = if ($last) { $last.Input } else { $null }
    latestCacheWrite = if ($last) { $last.Write } else { $null }
    latestCacheRead = if ($last) { $last.Read } else { $null }
    latestOutputTokens = if ($last) { $last.Output } else { $null }
    contextTokens = $context
    contextBasis = $basis
    contextWindow = $window[0]
    contextWindowSource = $window[1]
    utilizationPercent = if ($known) { [math]::Round(100 * $context / $window[0], 1) } else { $null }
    remainingTokens = if ($known) { [math]::Max(0, $window[0] - $context) } else { $null }
    remainingBeforeCompact = if ($known) { [math]::Max(0, $window[0] - $AutoCompactBuffer - $context) } else { $null }
    compactions = $State.Compactions
    cumulativeRequests = $State.Requests.Count
    cumulativeInputTokens = $sum.Input + $sum.Write + $sum.Read
    cumulativeUncached = $sum.Input
    cumulativeCacheWrite = $sum.Write
    cumulativeCacheRead = $sum.Read
    cumulativeOutputTokens = $sum.Output
    skippedLines = $State.Skipped
    incompleteLastLine = $State.Partial
  }
}

function Format-Count($Value) {
  if ($null -eq $Value) { return 'unknown' }
  return ([long]$Value).ToString('N0', [Globalization.CultureInfo]::InvariantCulture)
}

function Format-Percent($Value) {
  if ($null -eq $Value) { return 'unknown' }
  return $Value.ToString('0.0', [Globalization.CultureInfo]::InvariantCulture) + '%'
}

function Write-Report($r) {
  "Session      $($r.sessionId)"
  if ($r.model) { "Model        $($r.model)" }
  if ($null -ne $r.latestInputTokens) {
    "Last input   $(Format-Count $r.latestInputTokens)  (uncached $(Format-Count $r.latestUncached), cache write $(Format-Count $r.latestCacheWrite), cache read $(Format-Count $r.latestCacheRead)) at $($r.latestRequestAt)"
  }
  "Context      $(Format-Count $r.contextTokens) of $(Format-Count $r.contextWindow), $(Format-Percent $r.utilizationPercent)  ($($r.contextBasis))"
  "Remaining    $(Format-Count $r.remainingTokens), or $(Format-Count $r.remainingBeforeCompact) before auto-compact"
  "Window from  $($r.contextWindowSource)"
  "Compactions  $($r.compactions)"
  "Cumulative   $(Format-Count $r.cumulativeInputTokens) input over $(Format-Count $r.cumulativeRequests) requests, $(Format-Count $r.cumulativeOutputTokens) output  (usage, not context)"
  "             uncached $(Format-Count $r.cumulativeUncached), cache write $(Format-Count $r.cumulativeCacheWrite), cache read $(Format-Count $r.cumulativeCacheRead)"
  if ($r.skippedLines) { "Note         $($r.skippedLines) damaged usage line(s) skipped" }
  if ($r.incompleteLastLine) { 'Note         the last line is incomplete and was left out' }
}

$configDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' }
$folder = Find-SessionFolder $configDir $ProjectPath
if (-not $folder) { Stop-WithMessage "No Claude Code sessions found for $ProjectPath. Try -ProjectPath." }
$sessions = @(Get-ChildItem -LiteralPath $folder -Filter '*.jsonl' -File | Sort-Object LastWriteTime -Descending)

if ($List) {
  $sessions | Select-Object @{ n = 'SessionId'; e = { $_.BaseName } }, LastWriteTime, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } } |
    Format-Table -AutoSize | Out-String
  exit 0
}
if ($SessionId) {
  $sessions = @($sessions | Where-Object { $_.BaseName.StartsWith($SessionId, [StringComparison]::OrdinalIgnoreCase) })
  if ($sessions.Count -gt 1) { Stop-WithMessage "$($sessions.Count) sessions start with $SessionId. Give more of the id." }
}
if ($sessions.Count -eq 0) { Stop-WithMessage 'No matching session. Use -List to see them.' }

$file = $sessions[0]
$state = New-State
Update-State $state $file.FullName
$report = Get-Report $state $file.BaseName $configDir
if ($Json) { $report | ConvertTo-Json -Compress } else { Write-Report $report }

while ($Live) {
  Start-Sleep -Seconds $IntervalSeconds
  $seen = $state.Changes
  try { Update-State $state $file.FullName } catch [IO.IOException] { continue }  # Busy or moved: try again.
  if ($state.Changes -eq $seen) { continue }
  $r = Get-Report $state $file.BaseName $configDir
  if ($Json) { $r | ConvertTo-Json -Compress; continue }
  "$(Get-Date -Format 'HH:mm:ss')  input $(Format-Count $r.latestInputTokens)  context $(Format-Count $r.contextTokens) ($(Format-Percent $r.utilizationPercent))  remaining $(Format-Count $r.remainingTokens)  compactions $($r.compactions)"
}
