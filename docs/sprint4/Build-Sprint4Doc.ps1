# Rebuild "docs\sprint4\A365 Sprint 4 - SDK and agent identity.docx" from docs\sprint4\src.
# Needs: repo .venv with playwright, Microsoft Edge, Node + global docx (npm install -g docx), and desktop Word,
# which fills in the table of contents. -SkipDiagrams reuses the PNGs in docs\sprint4\build.
# -Pdf also writes docs\sprint4\build\<name>.pdf for review; the build folder isn't committed.
param(
  [switch]$SkipDiagrams,
  [switch]$Pdf
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$repo = Resolve-Path "$PSScriptRoot\..\.."
$name = 'A365 Sprint 4 - SDK and agent identity'
$target = Join-Path $PSScriptRoot "$name.docx"
$buildDir = "$PSScriptRoot\build"
New-Item -ItemType Directory -Force $buildDir | Out-Null
# Give Word plain .NET strings: with Join-Path's PowerShell-wrapped string as the PDF path, its export never finished.
$staged = [IO.Path]::Combine($buildDir, 'sprint4-' + [guid]::NewGuid().ToString('N') + '.docx')
$originalHash = if (Test-Path -LiteralPath $target) { (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash }
$word = $null
$doc = $null

function Stop-Word {
  # Close without saving, then quit. Word's Quit takes by-reference arguments, so call it without any.
  if ($script:doc) {
    try { $script:doc.Close(0) } catch { }
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($script:doc)
    $script:doc = $null
  }
  if ($script:word) {
    try { $script:word.Quit() } catch { }
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($script:word)
    $script:word = $null
  }
}

try {
  if (-not $SkipDiagrams) {
    $env:PYTHONIOENCODING = 'utf-8'
    & "$repo\.venv\Scripts\python.exe" "$repo\docs\deck\export_diagrams.py" --native --out $buildDir
    if ($LASTEXITCODE) { throw 'Diagram export failed' }
  }
  $env:NODE_PATH = (npm root -g)
  if ($LASTEXITCODE) { throw 'npm root failed' }
  node "$PSScriptRoot\build_sprint4_doc.js" --output $staged
  if ($LASTEXITCODE) { throw 'Document build failed' }

  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($staged, $false, $false, $false)
  # The first pass fills the contents, which moves later pages; the second pass corrects their page numbers.
  for ($pass = 0; $pass -lt 2; $pass++) {
    foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
  }
  "Contents: $($doc.TablesOfContents.Count) table, $($doc.ComputeStatistics(2)) pages"
  $doc.Save()
  if ($Pdf) {
    $pdfPath = [IO.Path]::Combine($buildDir, "$name.pdf")
    # Arguments: path, PDF, don't open, print quality, whole document, from, to, content only, document properties,
    # keep IRM, heading bookmarks, structure tags, bitmap missing fonts, not PDF/A.
    $doc.ExportAsFixedFormat($pdfPath, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true, $true, $false)
    "Exported $pdfPath"
  }
  # Word locks the file until it closes the document.
  Stop-Word

  # Word stamps the signed-in Office user on save; keep publication metadata generic.
  $zip = [IO.Compression.ZipFile]::Open($staged, [IO.Compression.ZipArchiveMode]::Update)
  try {
    $stream = $zip.GetEntry('docProps/core.xml').Open()
    try {
      $core = [Xml.XmlDocument]::new()
      $core.Load($stream)
      $modifier = $core.SelectSingleNode("/*/*[local-name()='lastModifiedBy']")
      if ($modifier) { $modifier.InnerText = 'Lighthouse PoV' }
      $stream.SetLength(0)
      $stream.Position = 0
      $core.Save($stream)
    } finally { $stream.Dispose() }
  } finally { $zip.Dispose() }

  if ($originalHash) {
    if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $originalHash) {
      throw 'The existing document changed during the build. It has not been overwritten; rerun against the latest version.'
    }
    try { [IO.File]::Replace($staged, $target, [NullString]::Value) }
    catch { throw "Couldn't replace $target. Close it in Word and rerun. $($_.Exception.Message)" }
  } else {
    [IO.File]::Move($staged, $target)
  }
  "Built $target"
} finally {
  Stop-Word
  if (Test-Path -LiteralPath $staged) { Remove-Item -LiteralPath $staged }
}
