param([int]$Port, [string]$Logo, [string]$Icon)
# OpenTGA setup wizard: a normal Windows window (WinForms). It only shows the pages; the installation itself is done by OpenTGA-Setup.exe through its local API.
$ErrorActionPreference = 'Stop'
try {
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
try { [System.Net.WebRequest]::DefaultWebProxy = (New-Object System.Net.WebProxy) } catch { }  # local address: never through a proxy
$base = "http://127.0.0.1:$Port"
$hdr = @{ 'X-OpenTGA' = '1' }
function Api([string]$path, $body) {
    if ($null -ne $body) {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress))
        return Invoke-RestMethod -Uri "$base/api/$path" -Method Post -Headers $hdr -ContentType 'application/json; charset=utf-8' -Body $bytes
    }
    return Invoke-RestMethod -Uri "$base/api/$path" -Headers $hdr
}

$T = @{
    de = @{
        title = 'Willkommen bei OpenTGA'; intro = "Dieser Assistent installiert OpenTGA, das CAD für Gebäudetechnik (TGA/MEP), auf Ihrem Computer.`r`nEs werden keine Administratorrechte benötigt."
        upd = 'OpenTGA ist bereits installiert in {0}. Es wird aktualisiert, Ihre Projekte und Einstellungen bleiben erhalten.'
        ver = 'Version {0}  ·  Schoenberger Technologies'; portable = 'Ohne Installation starten'
        next = 'Weiter >'; back = '< Zurück'; cancel = 'Abbrechen'; install = 'Installieren'; finish = 'Fertig'
        h2 = 'Installationsort und Verknüpfungen'; folder = 'Zielordner:'; browse = 'Durchsuchen...'
        desk = 'Verknüpfung auf dem Desktop anlegen'; start = 'Verknüpfung im Startmenü anlegen'
        keep = "Projekte werden getrennt vom Programm gespeichert und bleiben bei Updates und beim Entfernen erhalten.`r`nUpdates holen Sie später direkt im Programm (Knopf unten links)."
        h3 = 'OpenTGA wird installiert...'
        s_stop = 'Laufendes OpenTGA wird beendet...'; s_copy = 'Programmdateien werden kopiert...'; s_icon = 'Symbol wird angelegt...'; s_webview = 'Microsoft WebView2 wird installiert (einmalig)...'
        s_shortcuts = 'Verknüpfungen werden erstellt...'; s_register = 'Eintrag in Windows Apps & Features...'
        h4 = 'OpenTGA ist installiert'; done = 'Die Installation ist abgeschlossen.'; launch = 'OpenTGA jetzt starten'
        h5 = 'Installation fehlgeschlagen'; errhint = 'Wählen Sie einen Ordner, in den Sie schreiben dürfen (zum Beispiel unter Ihrem Benutzerordner).'
        bad = 'Bitte einen vollständigen Ordnerpfad angeben, zum Beispiel C:\Users\Name\OpenTGA'
    }
    ru = @{
        title = 'Добро пожаловать в OpenTGA'; intro = "Мастер установит OpenTGA, CAD для инженерных систем зданий (TGA/MEP), на ваш компьютер.`r`nПрава администратора не нужны."
        upd = 'OpenTGA уже установлена в {0}. Программа будет обновлена, проекты и настройки сохранятся.'
        ver = 'Версия {0}  ·  Schoenberger Technologies'; portable = 'Запустить без установки'
        next = 'Далее >'; back = '< Назад'; cancel = 'Отмена'; install = 'Установить'; finish = 'Готово'
        h2 = 'Папка установки и ярлыки'; folder = 'Папка установки:'; browse = 'Обзор...'
        desk = 'Создать ярлык на рабочем столе'; start = 'Создать ярлык в меню "Пуск"'
        keep = "Проекты хранятся отдельно от программы и сохраняются при обновлении и удалении.`r`nОбновления потом ставятся прямо в программе (кнопка внизу слева)."
        h3 = 'Установка OpenTGA...'
        s_stop = 'Закрываю запущенную OpenTGA...'; s_copy = 'Копирую файлы программы...'; s_icon = 'Создаю значок...'; s_webview = 'Устанавливаю Microsoft WebView2 (один раз)...'
        s_shortcuts = 'Создаю ярлыки...'; s_register = 'Запись в "Приложения и возможности" Windows...'
        h4 = 'OpenTGA установлена'; done = 'Установка завершена.'; launch = 'Запустить OpenTGA сейчас'
        h5 = 'Не удалось установить'; errhint = 'Выберите папку, в которую можно писать (например, в папке пользователя).'
        bad = 'Укажите полный путь к папке, например C:\Users\Имя\OpenTGA'
    }
}
$script:L = 'de'
if ((Get-UICulture).TwoLetterISOLanguageName -eq 'ru') { $script:L = 'ru' }
$script:info = $null
$script:page = 'welcome'
$script:prog = $null

function RGB($r, $g, $b) { [System.Drawing.Color]::FromArgb($r, $g, $b) }
$graphite = RGB 32 35 38; $cyan = RGB 6 175 206; $bg = RGB 243 245 247; $bar = RGB 230 234 238
$fontN = New-Object System.Drawing.Font('Segoe UI', 9.5)
$fontH = New-Object System.Drawing.Font('Segoe UI', 15, [System.Drawing.FontStyle]::Bold)
$fontS = New-Object System.Drawing.Font('Segoe UI', 8.5)

function NewLabel($parent, $x, $y, $w, $h, $font, $color) {
    $l = New-Object System.Windows.Forms.Label
    $l.Location = New-Object System.Drawing.Point($x, $y); $l.Size = New-Object System.Drawing.Size($w, $h)
    $l.Font = $font; $l.ForeColor = $color; $l.BackColor = [System.Drawing.Color]::Transparent
    $parent.Controls.Add($l); return $l
}
function NewButton($parent, $x, $y, $w) {
    $b = New-Object System.Windows.Forms.Button
    $b.Location = New-Object System.Drawing.Point($x, $y); $b.Size = New-Object System.Drawing.Size($w, 30)
    $b.FlatStyle = 'System'; $b.Font = $fontN
    $parent.Controls.Add($b); return $b
}

$f = New-Object System.Windows.Forms.Form
$f.Text = 'OpenTGA Setup'
$f.ClientSize = New-Object System.Drawing.Size(640, 420)
$f.StartPosition = 'CenterScreen'; $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false
$f.Font = $fontN; $f.BackColor = $bg
try { $f.Icon = New-Object System.Drawing.Icon($Icon) } catch { }

# header with the logo
$hd = New-Object System.Windows.Forms.Panel
$hd.Location = New-Object System.Drawing.Point(0, 0); $hd.Size = New-Object System.Drawing.Size(640, 84); $hd.BackColor = $graphite
$f.Controls.Add($hd)
$pic = New-Object System.Windows.Forms.PictureBox
$pic.Location = New-Object System.Drawing.Point(20, 4); $pic.Size = New-Object System.Drawing.Size(200, 76); $pic.SizeMode = 'Zoom'; $pic.BackColor = $graphite
try { $pic.Image = [System.Drawing.Image]::FromFile($Logo) } catch { }
$hd.Controls.Add($pic)
$strip = New-Object System.Windows.Forms.Panel
$strip.Location = New-Object System.Drawing.Point(0, 84); $strip.Size = New-Object System.Drawing.Size(640, 3); $strip.BackColor = $cyan
$f.Controls.Add($strip)
$lnkDe = New-Object System.Windows.Forms.LinkLabel
$lnkDe.Text = 'Deutsch'; $lnkDe.Location = New-Object System.Drawing.Point(470, 30); $lnkDe.AutoSize = $true; $lnkDe.LinkColor = (RGB 200 206 212); $lnkDe.BackColor = $graphite
$lnkRu = New-Object System.Windows.Forms.LinkLabel
$lnkRu.Text = 'Русский'; $lnkRu.Location = New-Object System.Drawing.Point(545, 30); $lnkRu.AutoSize = $true; $lnkRu.LinkColor = (RGB 200 206 212); $lnkRu.BackColor = $graphite
$hd.Controls.Add($lnkDe); $hd.Controls.Add($lnkRu)

# footer with buttons
$ft = New-Object System.Windows.Forms.Panel
$ft.Location = New-Object System.Drawing.Point(0, 365); $ft.Size = New-Object System.Drawing.Size(640, 55); $ft.BackColor = $bar
$f.Controls.Add($ft)
$lnkPortable = New-Object System.Windows.Forms.LinkLabel
$lnkPortable.Location = New-Object System.Drawing.Point(20, 18); $lnkPortable.AutoSize = $true; $lnkPortable.BackColor = $bar
$ft.Controls.Add($lnkPortable)
$bBack = NewButton $ft 300 12 100
$bNext = NewButton $ft 408 12 110
$bCancel = NewButton $ft 526 12 100

function NewPage() {
    $p = New-Object System.Windows.Forms.Panel
    $p.Location = New-Object System.Drawing.Point(0, 87); $p.Size = New-Object System.Drawing.Size(640, 278); $p.BackColor = $bg; $p.Visible = $false
    $f.Controls.Add($p); return $p
}
$dark = RGB 32 35 38; $grey = RGB 100 108 116; $red = RGB 160 30 20

# page: welcome
$pW = NewPage
$wTitle = NewLabel $pW 36 26 570 34 $fontH $dark
$wIntro = NewLabel $pW 36 70 570 60 $fontN (RGB 61 68 75)
$wNote = NewLabel $pW 36 138 570 46 $fontN (RGB 11 85 102)
$wVer = NewLabel $pW 36 236 570 22 $fontS $grey

# page: options
$pO = NewPage
$oTitle = NewLabel $pO 36 20 570 34 $fontH $dark
$oFolder = NewLabel $pO 36 66 400 20 $fontN $dark
$oDir = New-Object System.Windows.Forms.TextBox
$oDir.Location = New-Object System.Drawing.Point(36, 90); $oDir.Size = New-Object System.Drawing.Size(450, 24); $oDir.Font = $fontN
$pO.Controls.Add($oDir)
$oBrowse = NewButton $pO 496 88 110
$oDesk = New-Object System.Windows.Forms.CheckBox
$oDesk.Location = New-Object System.Drawing.Point(36, 128); $oDesk.Size = New-Object System.Drawing.Size(540, 24); $oDesk.Checked = $true; $oDesk.BackColor = $bg
$oStart = New-Object System.Windows.Forms.CheckBox
$oStart.Location = New-Object System.Drawing.Point(36, 154); $oStart.Size = New-Object System.Drawing.Size(540, 24); $oStart.Checked = $true; $oStart.BackColor = $bg
$pO.Controls.Add($oDesk); $pO.Controls.Add($oStart)
$oKeep = NewLabel $pO 36 190 570 44 $fontS $grey
$oErr = NewLabel $pO 36 238 570 34 $fontN $red

# page: progress
$pP = NewPage
$pTitle = NewLabel $pP 36 26 570 34 $fontH $dark
$pBar = New-Object System.Windows.Forms.ProgressBar
$pBar.Location = New-Object System.Drawing.Point(36, 90); $pBar.Size = New-Object System.Drawing.Size(568, 20); $pBar.Minimum = 0; $pBar.Maximum = 100
$pP.Controls.Add($pBar)
$pStep = NewLabel $pP 36 120 570 24 $fontN $grey

# page: done
$pD = NewPage
$dTitle = NewLabel $pD 36 26 570 34 $fontH $dark
$dText = NewLabel $pD 36 70 570 24 $fontN (RGB 61 68 75)
$dLaunch = New-Object System.Windows.Forms.CheckBox
$dLaunch.Location = New-Object System.Drawing.Point(36, 110); $dLaunch.Size = New-Object System.Drawing.Size(540, 24); $dLaunch.Checked = $true; $dLaunch.BackColor = $bg
$pD.Controls.Add($dLaunch)

# page: error
$pE = NewPage
$eTitle = NewLabel $pE 36 26 570 34 $fontH $red
$eText = NewLabel $pE 36 70 570 90 $fontN $dark
$eHint = NewLabel $pE 36 170 570 44 $fontN (RGB 61 68 75)

function ApplyLang {
    $t = $T[$script:L]
    $wTitle.Text = $t['title']; $wIntro.Text = $t['intro']
    if ($script:info) {
        $wVer.Text = ($t['ver'] -f $script:info.version)
        if ($script:info.existing) { $wNote.Text = ($t['upd'] -f $script:info.existing) } else { $wNote.Text = '' }
    }
    $lnkPortable.Text = $t['portable']
    $bBack.Text = $t['back']; $bCancel.Text = $t['cancel']
    $oTitle.Text = $t['h2']; $oFolder.Text = $t['folder']; $oBrowse.Text = $t['browse']; $oDesk.Text = $t['desk']; $oStart.Text = $t['start']; $oKeep.Text = $t['keep']
    $pTitle.Text = $t['h3']
    $dTitle.Text = $t['h4']; $dText.Text = $t['done']; $dLaunch.Text = $t['launch']
    $eTitle.Text = $t['h5']; $eHint.Text = $t['errhint']
    if ($script:prog -and $script:prog.step) { $pStep.Text = $t[('s_' + $script:prog.step)] }
    ShowPage $script:page
}

function ShowPage([string]$name) {
    $script:page = $name
    $t = $T[$script:L]
    foreach ($p in @($pW, $pO, $pP, $pD, $pE)) { $p.Visible = $false }
    $bBack.Visible = $false; $bNext.Visible = $true; $bCancel.Visible = $true; $lnkPortable.Visible = $false
    switch ($name) {
        'welcome' { $pW.Visible = $true; $lnkPortable.Visible = $true }
        'options' { $pO.Visible = $true; $bBack.Visible = $true }
        'progress' { $pP.Visible = $true; $bNext.Visible = $false; $bCancel.Visible = $false }
        'done' { $pD.Visible = $true; $bCancel.Visible = $false }
        'error' { $pE.Visible = $true; $bNext.Visible = $false; $bBack.Visible = $true }
    }
    $nt = $t['next']
    if ($name -eq 'options') { $nt = $t['install'] }
    if ($name -eq 'done') { $nt = $t['finish'] }
    $bNext.Text = [string]$nt
    $bBack.Text = [string]$t['back']
    $bCancel.Text = [string]$t['cancel']
    $bNext.Refresh()
}

function Quit-Setup { try { Api 'close' @{} | Out-Null } catch { }; $f.Close() }

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 300
$timer.Add_Tick({
    try {
        $p = Api 'progress' $null
        $script:prog = $p
        if ($p.state -eq 'done') { $timer.Stop(); $pBar.Value = 100; ShowPage 'done' }
        elseif ($p.state -eq 'error') { $timer.Stop(); $eText.Text = [string]$p.err; ShowPage 'error' }
        else {
            $v = [int]$p.pct; if ($v -lt 2) { $v = 2 }; if ($v -gt 100) { $v = 100 }
            $pBar.Value = $v
            if ($p.step) { $pStep.Text = $T[$script:L][('s_' + $p.step)] }
        }
    } catch { }
})

$lnkDe.Add_LinkClicked({ $script:L = 'de'; ApplyLang })
$lnkRu.Add_LinkClicked({ $script:L = 'ru'; ApplyLang })
$lnkPortable.Add_LinkClicked({ try { Api 'portable' @{} | Out-Null } catch { }; Quit-Setup })
$bCancel.Add_Click({ Quit-Setup })
$bBack.Add_Click({ if ($script:page -eq 'options') { ShowPage 'welcome' } else { ShowPage 'options' } })
$oBrowse.Add_Click({
    $d = New-Object System.Windows.Forms.FolderBrowserDialog
    try { $d.SelectedPath = $oDir.Text } catch { }
    if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) {
        $sel = $d.SelectedPath
        if ((Split-Path $sel -Leaf) -ne 'OpenTGA') { $sel = Join-Path $sel 'OpenTGA' }
        $oDir.Text = $sel
    }
})
$bNext.Add_Click({
    switch ($script:page) {
        'welcome' { ShowPage 'options' }
        'options' {
            $dir = $oDir.Text.Trim()
            if ($dir -notmatch '^[A-Za-z]:[\\/]' -and $dir -notmatch '^\\\\') { $oErr.Text = $T[$script:L]['bad']; return }
            $oErr.Text = ''
            $script:prog = $null
            try {
                Api 'install' @{ dir = $dir; desktop = $oDesk.Checked; startMenu = $oStart.Checked } | Out-Null
            } catch { $eText.Text = $_.Exception.Message; ShowPage 'error'; return }
            $pBar.Value = 2; $pStep.Text = ''
            ShowPage 'progress'
            $timer.Start()
        }
        'done' {
            if ($dLaunch.Checked) { try { Api 'launch' @{} | Out-Null } catch { } }
            Quit-Setup
        }
    }
})

$f.Add_Shown({ $f.Activate() })
$script:info = Api 'info' $null
$oDir.Text = $(if ($script:info.existing) { $script:info.existing } else { $script:info.defaultDir })
ApplyLang
[System.Windows.Forms.Application]::Run($f)
exit 0
} catch {
    try { Set-Content -Path (Join-Path $env:TEMP 'OpenTGA-Setup-error.txt') -Value ($_ | Out-String) } catch { }
    exit 1
}
