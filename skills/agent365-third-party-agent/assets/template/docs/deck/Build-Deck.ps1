# Rebuild docs\Agent365-Demo-Diagrams-clean.pptx from docs\00-diagrams.html.
# Needs: repo .venv with playwright, Microsoft Edge, Node + global pptxgenjs.
# Archiving/preserving an appendix and -Render also need desktop PowerPoint.
param(
  [switch]$Render,
  [int[]]$ArchiveSlides = @()
)
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path "$PSScriptRoot\..\.."
$target = "$repo\docs\Agent365-Demo-Diagrams-clean.pptx"
$appendixTitle = 'Appendix - superseded slides'
$existingAppendix = @()
$originalHash = $null
$originalCount = 0

if (Test-Path -LiteralPath $target) {
  $originalHash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
  $zip = [IO.Compression.ZipFile]::OpenRead($target)
  try {
    $reader = [IO.StreamReader]::new($zip.GetEntry('ppt/presentation.xml').Open())
    try { [xml]$xml = $reader.ReadToEnd() } finally { $reader.Dispose() }
  } finally { $zip.Dispose() }
  $ns = [Xml.XmlNamespaceManager]::new($xml.NameTable)
  $ns.AddNamespace('p', 'http://schemas.openxmlformats.org/presentationml/2006/main')
  $ns.AddNamespace('p14', 'http://schemas.microsoft.com/office/powerpoint/2010/main')
  $slides = @($xml.SelectNodes('/p:presentation/p:sldIdLst/p:sldId', $ns))
  $originalCount = $slides.Count
  $archivedIds = @($xml.SelectNodes("//p14:section[@name='$appendixTitle']/p14:sldIdLst/p14:sldId", $ns) |
    ForEach-Object { $_.GetAttribute('id') })
  for ($i = 0; $i -lt $slides.Count; $i++) {
    if ($slides[$i].GetAttribute('id') -in $archivedIds) { $existingAppendix += $i + 1 }
  }
}
foreach ($number in $ArchiveSlides) {
  if ($number -lt 1 -or $number -gt $originalCount) {
    throw "Archive slide $number is outside the existing deck's 1-$originalCount range."
  }
  if ($number -in $existingAppendix) {
    throw "Slide $number is already in the appendix; it is preserved automatically."
  }
}
$archive = @($existingAppendix) + @($ArchiveSlides | Select-Object -Unique)
$needsDivider = $archive.Count -gt 0 -and $existingAppendix.Count -eq 0
$buildDir = "$PSScriptRoot\build"
New-Item -ItemType Directory -Force $buildDir | Out-Null
$staged = Join-Path $buildDir ("deck-" + [guid]::NewGuid().ToString('N') + '.pptx')
$pp = $null
$p = $null
$sourceDeck = $null

try {
  if ($archive.Count -gt 0 -or $Render) {
    $pp = New-Object -ComObject PowerPoint.Application
  }
  $env:PYTHONIOENCODING = 'utf-8'
  & "$repo\.venv\Scripts\python.exe" "$PSScriptRoot\export_diagrams.py"
  if ($LASTEXITCODE) { throw 'export failed' }
  $env:NODE_PATH = (npm root -g)
  if ($LASTEXITCODE) { throw 'npm root failed' }
  $buildArgs = @("$PSScriptRoot\build_deck.js", '--output', $staged)
  if ($needsDivider) { $buildArgs += '--appendix' }
  node @buildArgs
  if ($LASTEXITCODE) { throw 'build failed' }
  if ($pp) {
    $p = $pp.Presentations.Open($staged, $false, $false, $false)
    if ($archive.Count -gt 0) {
      $appendixStart = $p.Slides.Count + 1
      if ($needsDivider) { $appendixStart-- }
      $sourceDeck = $pp.Presentations.Open($target, $true, $false, $false)
      foreach ($number in $archive) {
        $original = $sourceDeck.Slides.Item($number)
        $copy = $null
        try {
          if ($original.Background.Fill.Type -ne 1) {
            throw "Slide $number has a non-solid background; this clean-deck builder cannot preserve it."
          }
          $inserted = $p.Slides.InsertFromFile($target, $p.Slides.Count, $number, $number)
          if ($inserted -ne 1) { throw "Could not preserve original slide $number." }
          # InsertFromFile keeps the shapes but drops the per-slide background.
          $copy = $p.Slides.Item($p.Slides.Count)
          $copy.FollowMasterBackground = $false
          $copy.Background.Fill.Solid()
          $copy.Background.Fill.ForeColor.RGB = $original.Background.Fill.ForeColor.RGB
        } finally {
          if ($copy) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($copy) }
          [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($original)
        }
      }
      $sourceDeck.Close()
      [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($sourceDeck)
      $sourceDeck = $null
      if (-not $needsDivider) {
        [void]$p.SectionProperties.AddBeforeSlide($appendixStart, $appendixTitle)
      }
      $p.Save()
      "Preserved original slides $($archive -join ', ') in the appendix."
    }
    if ($Render) {
      $out = "$buildDir\render"
      New-Item -ItemType Directory -Force $out | Out-Null
      Get-ChildItem -LiteralPath $out -Filter 'slide-*.png' -File | Remove-Item
      for ($i = 1; $i -le $p.Slides.Count; $i++) {
        $slide = $p.Slides.Item($i)
        try { $slide.Export((Join-Path $out ('slide-{0:D2}.png' -f $i)), 'PNG', 1600, 900) }
        finally { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($slide) }
      }
      "Rendered $($p.Slides.Count) slides to $out"
    }
    $p.Close()
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($p)
    $p = $null
  }
  # PowerPoint stamps the signed-in Office user on save; keep publication metadata generic.
  $zip = [IO.Compression.ZipFile]::Open($staged, [IO.Compression.ZipArchiveMode]::Update)
  try {
    $stream = $zip.GetEntry('docProps/core.xml').Open()
    try {
      $core = [Xml.XmlDocument]::new()
      $core.Load($stream)
      $modifier = $core.SelectSingleNode("/*/*[local-name()='lastModifiedBy']")
      if ($modifier) { $modifier.InnerText = 'Agent 365 Demo' }
      $stream.SetLength(0)
      $stream.Position = 0
      $core.Save($stream)
    } finally { $stream.Dispose() }
  } finally { $zip.Dispose() }
  if ($originalHash) {
    if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $originalHash) {
      throw 'The existing deck changed during the build. It has not been overwritten; rerun against the latest version.'
    }
    [IO.File]::Replace($staged, $target, [NullString]::Value)
  } else {
    [IO.File]::Move($staged, $target)
  }
  "Built $target"
} finally {
  if ($sourceDeck) { $sourceDeck.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($sourceDeck) }
  if ($p) { $p.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($p) }
  if ($pp) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($pp) }
  if (Test-Path -LiteralPath $staged) { Remove-Item -LiteralPath $staged }
}
