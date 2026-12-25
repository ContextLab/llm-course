# Sets up a coding agent that runs on your own Windows laptop:
# Ollama + a Qwen model + OpenCode + the oh-my-opencode plugin.
#
#   irm https://context-lab.com/llm-course/slides/week3/setup/setup.ps1 | iex
#
# Safe to run again: it skips whatever is already done and picks up where it stopped.
#
# To choose something yourself, set these first (in the same window):
#   $env:COURSE_SETUP_CHECK = 1             show what would be installed, and change nothing
#   $env:COURSE_SETUP_MODEL = "qwen3.5:4b"  use this Ollama model instead of the one picked for you

# What to put in a GitHub issue if something goes wrong.
$CourseSetup = @{ Step = "starting"; Laptop = "Windows"; Model = "not chosen yet"; Log = New-Object System.Collections.ArrayList }

function Show-CourseSetupReport($message) {
    function Get-Version($name) {
        if (-not (Get-Command $name -ErrorAction SilentlyContinue)) { return "not installed" }
        $ErrorActionPreference = "Continue"
        $found = [regex]::Match((& $name --version 2>&1 | Out-String), "[0-9]+(\.[0-9]+)+")
        if ($found.Success) { $found.Value } else { "unknown" }
    }
    $lines = @($CourseSetup.Log | Where-Object { "$_".Trim() } | Select-Object -Last 25)
    $report = (@(
        "**What happened:** $message"
        "**Step:** $($CourseSetup.Step)"
        "**Laptop:** $($CourseSetup.Laptop), PowerShell $($PSVersionTable.PSVersion)"
        "**Model:** $($CourseSetup.Model)"
        "**Versions:** Ollama $(Get-Version ollama), OpenCode $(Get-Version opencode), Bun $(Get-Version bun)"
        ""
        '```'
    ) + $lines + '```') -join "`n"
    # Issues are public, so leave out your name.
    $report = $report.Replace($HOME, "~")
    if ($env:USERNAME) { $report = $report.Replace($env:USERNAME, "(me)") }
    Write-Host "`nStopped: $message" -ForegroundColor Red
    Write-Host "`nRunning the setup again often fixes it. If it stops here again, please file an issue:"
    Write-Host "  1. Open  https://github.com/ContextLab/llm-course/issues/new?title=Laptop+setup+problem"
    Write-Host "  2. Copy everything between the two lines below, and paste it into the issue`n"
    Write-Host "---------------- copy from here ----------------"
    Write-Host $report
    Write-Host "----------------- copy to here -----------------"
}

function Invoke-CourseSetup {
    $ErrorActionPreference = "Stop"
    $ProgressPreference = "SilentlyContinue"   # the progress bar makes downloads very slow
    $site = if ($env:COURSE_SETUP_URL) { $env:COURSE_SETUP_URL } else { "https://context-lab.com/llm-course/slides/week3/setup" }
    $opencode = "1.19.6"  # the plugin doesn't work with OpenCode 2 yet
    $context = 65536   # OpenCode needs at least 64k tokens; Ollama's own default is much less

    function Say($text)  { $CourseSetup.Step = $text; Write-Host "`n==> $text" -ForegroundColor Green }
    function Note($text) { Write-Host "    $text" }
    function Have($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }

    # Newly installed programs are on the saved PATH, not on this window's.
    function Update-Path {
        $saved = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
        $extra = "$HOME\.bun\bin", "$env:LOCALAPPDATA\Programs\Ollama"
        $env:Path = (@($env:Path -split ";") + @($saved -split ";") + $extra | Where-Object { $_ } | Select-Object -Unique) -join ";"
    }

    # Runs a program. Windows PowerShell 5.1 treats anything a program prints to
    # stderr as an error, so only the exit code is used to tell if it worked.
    function Test-Run([scriptblock]$command) {
        $ErrorActionPreference = "Continue"
        & $command 2>&1 | ForEach-Object { [void]$CourseSetup.Log.Add("$_") }
        return ($LASTEXITCODE -eq 0)
    }

    # The official installers may call "exit", so each gets a PowerShell of its own.
    function Install-From($url) {
        $shell = (Get-Process -Id $PID).Path
        & $shell -NoProfile -ExecutionPolicy Bypass -Command "`$ProgressPreference='SilentlyContinue'; irm $url | iex" | Out-Host
        Update-Path
    }

    function Start-Ollama {
        foreach ($i in 1..60) {
            try { Invoke-RestMethod "http://127.0.0.1:11434/api/version" -TimeoutSec 2 | Out-Null; return } catch { }
            if ($i -eq 1) { Start-Process ollama -ArgumentList "serve" -WindowStyle Hidden }
            Start-Sleep 1
        }
        throw "Ollama didn't start. Open the Ollama app from the Start menu, then run this again."
    }

    Update-Path

    # ---- What kind of laptop is this? ----
    $ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
    $vram = 0
    if (Have nvidia-smi) {
        try {
            $sizes = & nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits
            if ($LASTEXITCODE -eq 0) { $vram = [math]::Round((($sizes | ForEach-Object { [double]$_ }) | Measure-Object -Maximum).Maximum / 1024) }
        } catch { $vram = 0 }
    }

    # The full Qwen4 takes about 26 GB of memory while it runs.
    if ($env:COURSE_SETUP_MODEL) {
        $tag = $env:COURSE_SETUP_MODEL; $label = $tag; $size = 0
    } elseif ($ram -ge 46 -or ($vram -ge 24 -and $ram -ge 30)) {
        $tag = "qwen4:35b-a3b-q4_K_M"; $label = "Qwen4 35B"; $size = 37
    } elseif ($vram -ge 10 -or $ram -ge 30) {
        $tag = "qwen3.5:9b-q4_K_M"; $label = "Qwen3.5 9B"; $size = 8
    } else {
        $tag = "qwen3.5:4b-q4_K_M"; $label = "Qwen3.5 4B"; $size = 4
    }
    $name = "course-" + ($tag -replace "[/:]", "-")

    $CourseSetup.Laptop = "Windows, $ram GB of memory, graphics card: $vram GB"; $CourseSetup.Model = $tag
    Say "Your laptop"
    if ($vram -gt 0) { Note "Windows, $ram GB of memory, graphics card with $vram GB" } else { Note "Windows, $ram GB of memory" }
    if ($size -gt 0) { Note "Model to run on it: $label ($tag), about a $size GB download" } else { Note "Model to run on it: $label" }
    if ($tag -notlike "qwen4*") { Note "(Qwen4 35B needs about 36 GB of memory. You can still use it through Hugging Face.)" }
    if ($env:COURSE_SETUP_CHECK) { Note "Nothing was installed (check only)."; return }

    if ($size -gt 0 -and -not ((Have ollama) -and (Test-Run { ollama show $tag }))) {
        $free = [math]::Floor((Get-PSDrive ($HOME.Substring(0, 1))).Free / 1GB)
        if ($free -lt $size + 10) { throw "You need about $($size + 10) GB of free disk space, and have $free GB." }
    }

    # ---- Git ----
    if (-not (Have git)) {
        if (Have winget) {
            Say "Git"
            & winget install --id Git.Git -e --silent --accept-source-agreements --accept-package-agreements | Out-Host
            Update-Path
        } else { Note "Git isn't installed. Get it from https://git-scm.com/download/win" }
    }

    # ---- Ollama ----
    Say "Ollama (runs the model)"
    if (Have ollama) { Note "already installed" } else { Install-From "https://ollama.com/install.ps1" }
    if (-not (Have ollama)) { throw "Ollama was installed but can't be found. Open a new window and run this again." }
    Start-Ollama

    Say "Model: $label"
    if (Test-Run { ollama show $tag }) { Note "already downloaded" }
    else {
        & ollama pull $tag
        if ($LASTEXITCODE -ne 0) {
            Note "That didn't work. Updating Ollama, then trying once more."
            Install-From "https://ollama.com/install.ps1"
            Start-Ollama
            & ollama pull $tag
            if ($LASTEXITCODE -ne 0) { throw "The download failed. Check your connection and run this again: it continues where it stopped." }
        }
    }
    $recipe = New-TemporaryFile
    [IO.File]::WriteAllText($recipe.FullName, "FROM $tag`nPARAMETER num_ctx $context`n")
    $made = Test-Run { ollama create $name -f $recipe.FullName }
    Remove-Item $recipe.FullName
    if (-not $made) { throw "Ollama couldn't prepare the model." }
    Note "ready, as $name"

    # ---- OpenCode and the plugin ----
    Say "Bun (installs OpenCode and the plugin)"
    if (Have bun) { Note "already installed" } else { Install-From "https://bun.sh/install.ps1" }
    if (-not (Have bun)) { throw "Bun was installed but can't be found. Open a new window and run this again." }

    Say "OpenCode (the coding agent)"
    function Get-OpenCodeVersion {
        if (-not (Have opencode)) { return "" }
        $ErrorActionPreference = "Continue"
        return ((& opencode --version 2>$null | Out-String) -replace "[^0-9.]", "")
    }
    $current = Get-OpenCodeVersion
    if ($current -like "1.*") { Note "already installed ($current)" }
    else {
        if ($current) { Note "You have version $current. The plugin needs version 1, so I'm switching to $opencode." }
        if (-not (Test-Run { bun add --global --trust "opencode-ai@$opencode" })) { throw "OpenCode couldn't be installed." }
        Update-Path
        $current = Get-OpenCodeVersion
        if ($current -notlike "1.*") { throw "OpenCode $opencode was installed, but this window finds version '$current' instead. Remove that copy, then run this again." }
        Note "installed ($current)"
    }

    Say "oh-my-opencode plugin"
    $base = if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { "$HOME\.config" }
    $settings = "$base\opencode\opencode.json", "$base\opencode\opencode.jsonc" | Where-Object { Test-Path $_ }
    if ($settings -and (Select-String -Path $settings -Pattern "oh-my-(opencode|openagent)" -Quiet)) { Note "already installed" }
    else {
        $done = Test-Run { bunx oh-my-openagent install --no-tui --platform=opencode --skip-auth --claude=no --openai=no --gemini=no --copilot=no }
        if (-not $done) { throw "The plugin couldn't be installed." }
        Note "installed"
    }

    Say "Settings"
    $script = if ($PSScriptRoot) { Join-Path $PSScriptRoot "configure.mjs" } else { "" }
    if (-not ($script -and (Test-Path $script))) {
        $script = Join-Path ([IO.Path]::GetTempPath()) "course-configure.mjs"
        Invoke-WebRequest "$site/configure.mjs" -OutFile $script -UseBasicParsing
    }
    & bun $script --model $name --label $label --context $context
    if ($LASTEXITCODE -ne 0) { throw "The settings couldn't be saved (see above)." }

    Say "Starting OpenCode once"
    Note "The first time, it downloads the plugin. That can take a few minutes."
    $ErrorActionPreference = "Continue"
    $listed = & opencode models ollama 2>&1 | Out-String
    $ErrorActionPreference = "Stop"
    if (-not $listed.Contains($name)) {
        foreach ($line in $listed -split "`n") { [void]$CourseSetup.Log.Add($line.TrimEnd()) }
        throw "OpenCode doesn't list the model."
    }

    Say "All set!"
    Note "1. Open a NEW PowerShell window."
    Note "2. Go to your project's folder:  cd my-project"
    if ($tag -like "qwen4*") { Note "3. Start the agent:              opencode" }
    else {
        Note "3. Start the agent:              opencode --pure"
        Note ""
        Note "'--pure' leaves out the plugin, whose long instructions are slow on a smaller laptop."
        Note "Leave off '--pure' when you use Qwen4 through Hugging Face."
    }
}

try { Invoke-CourseSetup }
catch {
    Show-CourseSetupReport $_.Exception.Message
    # Run as a file, report failure; pasted into a window, leave the window open.
    if ($PSScriptRoot) { exit 1 }
}
