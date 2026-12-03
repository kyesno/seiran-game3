$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$repoRoot = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $repoRoot 'data'
$assetsDir = Join-Path $repoRoot 'assets'

$errors = [System.Collections.Generic.List[string]]::new()
$warnings = [System.Collections.Generic.List[string]]::new()

Write-Host "=== 魔導學園育成錄 專案完整性檢查 ===" -ForegroundColor Cyan
Write-Host "Repo: $repoRoot`n"

# 1. Validate all JSON files under data/
$parsedData = @{}
$jsonFiles = Get-ChildItem -Path $dataDir -Filter '*.json' | Sort-Object Name
foreach ($jf in $jsonFiles) {
  try {
    $raw = Get-Content -Path $jf.FullName -Raw -Encoding UTF8
    $parsedData[$jf.Name] = $raw | ConvertFrom-Json
    Write-Host "[OK] JSON: data/$($jf.Name)" -ForegroundColor Green
  } catch {
    $errors.Add("JSON 解析失敗: data/$($jf.Name) -> $($_.Exception.Message)")
  }
}

$assetsManifest = $parsedData['assets_manifest.json']
$bgmManifest = $parsedData['bgm_manifest.json']
$anchors = $parsedData['anchors.json']
$mealsShop = $parsedData['meals_shop.json']
$dialogues = $parsedData['dialogues.json']
$shopkeeper = $parsedData['shopkeeper.json']

# 2. Check assets_manifest.json vs disk
$manifestSet = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
if ($assetsManifest -and $assetsManifest.assets) {
  foreach ($rel in $assetsManifest.assets) {
    $norm = ($rel -replace '\\', '/').TrimStart('/')
    [void]$manifestSet.Add($norm)
    $fullPath = Join-Path $assetsDir ($norm -replace '/', '\')
    if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
      $errors.Add("assets_manifest.json 指向不存在的檔案: assets/$norm")
    }
  }
  Write-Host "[OK] Manifest 素材數量: $($manifestSet.Count)" -ForegroundColor Green

  $diskAssets = Get-ChildItem -Path $assetsDir -Recurse -File
  foreach ($file in $diskAssets) {
    $relDisk = $file.FullName.Substring($assetsDir.Length + 1) -replace '\\', '/'
    if ($relDisk -like 'bgm/*' -or $relDisk -ieq 'README.md' -or $relDisk -like '*/README.md') {
      continue
    }
    if (-not $manifestSet.Contains($relDisk)) {
      $warnings.Add("assets/$relDisk 存在於磁碟但未列入 data/assets_manifest.json")
    }
  }
} else {
  $errors.Add("data/assets_manifest.json 缺少 assets 陣列")
}

# 3. Check bgm_manifest.json tracks
if ($bgmManifest -and $bgmManifest.tracks) {
  $trackProps = @($bgmManifest.tracks.PSObject.Properties)
  foreach ($prop in $trackProps) {
    $scene = $prop.Name
    $track = $prop.Value
    if (-not $track.file) {
      $errors.Add("bgm_manifest.json 場景 '$scene' 缺少 file 欄位")
      continue
    }
    $bgmPath = Join-Path $repoRoot ($track.file -replace '/', '\')
    if (-not (Test-Path -LiteralPath $bgmPath -PathType Leaf)) {
      $errors.Add("bgm_manifest.json 場景 '$scene' 找不到音檔: $($track.file)")
    }
  }
  Write-Host "[OK] BGM 場景檢查完成 ($($trackProps.Count) 個場景)" -ForegroundColor Green
} else {
  $errors.Add("data/bgm_manifest.json 缺少 tracks 設定")
}

# 4. Paper-doll completeness (8 poses per outfit, back+front per hair, weapons, shop linkage)
$poses = @('idle', 'move', 'swing', 'raise', 'punch', 'kick', 'hurt', 'ko')

if ($anchors -and $anchors.outfits) {
  foreach ($o in $anchors.outfits) {
    foreach ($p in $poses) {
      $rel = "outfits/$($o.id)/outfit_$($o.id)_$p.png"
      if (-not $manifestSet.Contains($rel)) {
        $errors.Add("服裝 '$($o.id)' 缺少 manifest 登錄: $rel")
      }
    }
  }
  Write-Host "[OK] 服裝 8 動作檢查完成 ($($anchors.outfits.Count) 套)" -ForegroundColor Green
}

if ($anchors -and $anchors.weapons) {
  foreach ($w in $anchors.weapons) {
    $rel = "weapons/weapon_$($w.id).png"
    if (-not $manifestSet.Contains($rel)) {
      $errors.Add("武器 '$($w.id)' 缺少 manifest 登錄: $rel")
    }
  }
  Write-Host "[OK] 武器素材檢查完成 ($($anchors.weapons.Count) 把)" -ForegroundColor Green
}

$hairDir = Join-Path $assetsDir 'hairs'
if (Test-Path -LiteralPath $hairDir) {
  $hairGroups = @{}
  foreach ($hf in (Get-ChildItem -Path $hairDir -Filter 'hair_*.png')) {
    if ($hf.Name -match '^hair_(.+)_(back|front)\.png$') {
      $hid = $Matches[1]
      $part = $Matches[2]
      if (-not $hairGroups.ContainsKey($hid)) { $hairGroups[$hid] = @{} }
      $hairGroups[$hid][$part] = $true
      $rel = "hairs/$($hf.Name)"
      if (-not $manifestSet.Contains($rel)) {
        $errors.Add("髮型 '$($hf.Name)' 未登錄於 data/assets_manifest.json")
      }
    } else {
      $warnings.Add("hairs 資料夾有非標準命名檔案: $($hf.Name)")
    }
  }
  foreach ($hid in ($hairGroups.Keys | Sort-Object)) {
    if (-not $hairGroups[$hid]['back']) { $errors.Add("髮型 '$hid' 缺少 _back.png") }
    if (-not $hairGroups[$hid]['front']) { $errors.Add("髮型 '$hid' 缺少 _front.png") }
  }
  Write-Host "[OK] 髮型前後層檢查完成 ($($hairGroups.Count) 款)" -ForegroundColor Green
}

if ($mealsShop) {
  foreach ($so in $mealsShop.styleOutfits) {
    foreach ($p in $poses) {
      $rel = "outfits/$($so.id)/outfit_$($so.id)_$p.png"
      if (-not $manifestSet.Contains($rel)) {
        $errors.Add("商店服裝 '$($so.id)' 缺少素材: $rel")
      }
    }
  }
  foreach ($sh in $mealsShop.styleHairs) {
    foreach ($part in @('back', 'front')) {
      $rel = "hairs/hair_$($sh.id)_$part.png"
      if (-not $manifestSet.Contains($rel)) {
        $errors.Add("商店髮型 '$($sh.id)' 缺少素材: $rel")
      }
    }
  }
  Write-Host "[OK] 商店造型與素材對應檢查完成" -ForegroundColor Green
}

# 4b. Check dialogues.json coverage (10 personalities + 8 weapons)
if ($dialogues -and $dialogues.voices) {
  $reqPersonas = @('calm_aloof','timid_cautious','hot_blooded','diligent','free_spirit','cheerful_rival','frugal_calc','chuunibyou','laid_back','perfectionist')
  $reqSlots = @('intro','cheer','askWishFound','askWishMiss','chat','meal','tryOn','mentor','battle')
  foreach ($pk in $reqPersonas) {
    $v = $dialogues.voices.$pk
    if (-not $v) {
      $errors.Add("dialogues.json 缺少性格語氣設定: $pk")
      continue
    }
    foreach ($slot in $reqSlots) {
      if (-not $v.$slot) {
        $errors.Add("dialogues.json 性格 '$pk' 缺少欄位: $slot")
      }
    }
    foreach ($sg in @('sporty','formal','fantasy','stealth','hairNeat','hairElegant')) {
      if (-not ($v.tryOn -and $v.tryOn.$sg)) {
        $errors.Add("dialogues.json 性格 '$pk' 的 tryOn 缺少風格分組: $sg")
      }
    }
  }
  if (-not $dialogues.styleGroups) {
    $errors.Add("dialogues.json 缺少 styleGroups 對照表")
  }
  if (-not $dialogues.hairGroups) {
    $errors.Add("dialogues.json 缺少 hairGroups 對照表")
  }
  if ($anchors -and $anchors.weapons) {
    foreach ($w in $anchors.weapons) {
      if (-not ($dialogues.weaponComments -and $dialogues.weaponComments.($w.id) -and $dialogues.weaponComments.($w.id).default)) {
        $errors.Add("dialogues.json weaponComments 缺少武器 '$($w.id)' 的 default 感想")
      }
    }
  }
  Write-Host "[OK] 角色語氣與武器對話檢查完成 ($($reqPersonas.Count) 種性格)" -ForegroundColor Green
} else {
  $errors.Add("data/dialogues.json 缺少 voices 設定")
}

# 4c. Check shopkeeper.json
if ($shopkeeper -and $shopkeeper.appearance -and $shopkeeper.dialogues) {
  $ap = $shopkeeper.appearance
  if (-not $manifestSet.Contains("outfits/$($ap.outfit)/outfit_$($ap.outfit)_idle.png")) {
    $errors.Add("shopkeeper.json appearance.outfit '$($ap.outfit)' 未登錄於 assets_manifest.json")
  }
  foreach ($part in @('back','front')) {
    if (-not $manifestSet.Contains("hairs/hair_$($ap.hair)_$part.png")) {
      $errors.Add("shopkeeper.json appearance.hair '$($ap.hair)' 缺少 $part 素材")
    }
  }
  $reqSkBuckets = @('firstMeet','enterShop','enterMeal','sleep','poke','meals','items','tryOn','buyStyle')
  foreach ($bk in $reqSkBuckets) {
    if (-not $shopkeeper.dialogues.$bk) {
      $errors.Add("shopkeeper.json dialogues 缺少欄位: $bk")
    }
  }
  $skTry = $shopkeeper.dialogues.tryOn
  if ($mealsShop) {
    foreach ($so in $mealsShop.styleOutfits) {
      if (-not ($skTry.byOutfit -and $skTry.byOutfit.($so.id))) { $errors.Add("shopkeeper.json tryOn.byOutfit 缺少服裝: $($so.id)") }
      if ($dialogues -and $dialogues.styleGroups -and -not $dialogues.styleGroups.($so.id)) { $errors.Add("dialogues.json styleGroups 缺少服裝: $($so.id)") }
    }
    foreach ($sh in $mealsShop.styleHairs) {
      if (-not ($skTry.byHair -and $skTry.byHair.($sh.id))) { $errors.Add("shopkeeper.json tryOn.byHair 缺少髮型: $($sh.id)") }
      if ($dialogues -and $dialogues.hairGroups -and -not $dialogues.hairGroups.($sh.id)) { $errors.Add("dialogues.json hairGroups 缺少髮型: $($sh.id)") }
    }
  }
  for ($ci = 0; $ci -lt 8; $ci++) {
    if (-not ($skTry.byColor -and $skTry.byColor."$ci")) { $errors.Add("shopkeeper.json tryOn.byColor 缺少髮色: $ci") }
  }
  Write-Host "[OK] 看板店員資料檢查完成 ($($shopkeeper.name))" -ForegroundColor Green
} else {
  $errors.Add("data/shopkeeper.json 缺少 appearance 或 dialogues 設定")
}

# 5. Version consistency check between index.html and README.md
$indexHtmlPath = Join-Path $repoRoot 'index.html'
$readmePath = Join-Path $repoRoot 'README.md'
$indexVer = $null
$readmeVer = $null
if (Test-Path -LiteralPath $indexHtmlPath) {
  $idxRaw = Get-Content -Path $indexHtmlPath -Raw -Encoding UTF8
  if ($idxRaw -match '<title>《魔導學園育成錄》(v\d+\.\d+)</title>') { $indexVer = $Matches[1] }
}
if (Test-Path -LiteralPath $readmePath) {
  $rdRaw = Get-Content -Path $readmePath -Raw -Encoding UTF8
  if ($rdRaw -match '魔導學園育成錄\s+(v\d+\.\d+)') { $readmeVer = $Matches[1] }
}
if ($indexVer -and $readmeVer) {
  if ($indexVer -ne $readmeVer) {
    $warnings.Add("版本號不一致: index.html=$indexVer, README.md=$readmeVer")
  } else {
    Write-Host "[OK] 版本號一致: $indexVer" -ForegroundColor Green
  }
}

Write-Host "`n=== 檢查結果 ===" -ForegroundColor Cyan
if ($warnings.Count -gt 0) {
  Write-Host "警告 ($($warnings.Count)):" -ForegroundColor Yellow
  foreach ($w in $warnings) { Write-Host "  - $w" -ForegroundColor Yellow }
}
if ($errors.Count -gt 0) {
  Write-Host "錯誤 ($($errors.Count)):" -ForegroundColor Red
  foreach ($e in $errors) { Write-Host "  - $e" -ForegroundColor Red }
  exit 1
}

Write-Host "全數通過，未發現錯誤。" -ForegroundColor Green
exit 0
