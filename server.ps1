# Lightweight PowerShell HTTP Server for Island Adventure
$ErrorActionPreference = 'Stop'
$folder = $PSScriptRoot
if (-not $folder) { $folder = Split-Path -Parent $MyInvocation.MyCommand.Path }

$mutex = New-Object System.Threading.Mutex($false, "Local\IslandAdventureHttpServer8080")
$ownsMutex = $false
$listener = $null
$port = 8080

try {
    try {
        $ownsMutex = $mutex.WaitOne(0)
    } catch [System.Threading.AbandonedMutexException] {
        # Previous instance was closed abruptly; safely reclaim ownership.
        $ownsMutex = $true
    }

    if (-not $ownsMutex) {
        Write-Host "Island Adventure server is already running at http://localhost:$port/"
        Write-Host "Opening http://localhost:$port/ in your browser..."
        Start-Process "http://localhost:$port/"
        Start-Sleep -Seconds 2
        return
    }

    # Try port 8080 first, then auto-fallback up to 8095 if another app occupies 8080.
    $started = $false
    foreach ($candidate in 8080..8095) {
        try {
            $tmp = New-Object System.Net.HttpListener
            $tmp.Prefixes.Add("http://localhost:$candidate/")
            $tmp.Start()
            $listener = $tmp
            $port = $candidate
            $started = $true
            break
        } catch {
            if ($tmp) {
                try { $tmp.Close() } catch {}
            }
        }
    }

    if (-not $started) {
        throw "No available port found in range 8080-8095 (or HttpListener access denied)."
    }

    Write-Host "======================================================="
    Write-Host "   ISLAND ADVENTURE WEB SERVER RUNNING"
    Write-Host "   Open in Browser: http://localhost:$port/"
    Write-Host "   Debug Mode:      http://localhost:$port/debug.html"
    Write-Host "   Press Ctrl+C to stop the server"
    Write-Host "======================================================="

    Start-Process "http://localhost:$port/"

    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        try {
            $rawUrl = $request.RawUrl
            if ([string]::IsNullOrEmpty($rawUrl) -or $rawUrl -eq "/") { $rawUrl = "/index.html" }

            # Strip query strings (?v=5 etc.) and URL-decode spaces/brackets safely.
            if ($rawUrl.Contains('?')) {
                $rawUrl = $rawUrl.Substring(0, $rawUrl.IndexOf('?'))
            }
            $decodedUrl = [System.Uri]::UnescapeDataString($rawUrl)
            $relativePath = $decodedUrl.TrimStart('/').Replace('/', '\')
            $filePath = Join-Path $folder $relativePath

            if (Test-Path -LiteralPath $filePath -PathType Leaf) {
                $bytes = [System.IO.File]::ReadAllBytes($filePath)
                $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
                $mime = "application/octet-stream"

                switch ($ext) {
                    ".html"  { $mime = "text/html; charset=utf-8" }
                    ".js"    { $mime = "application/javascript; charset=utf-8" }
                    ".css"   { $mime = "text/css; charset=utf-8" }
                    ".png"   { $mime = "image/png" }
                    ".jpg"   { $mime = "image/jpeg" }
                    ".jpeg"  { $mime = "image/jpeg" }
                    ".webp"  { $mime = "image/webp" }
                    ".svg"   { $mime = "image/svg+xml" }
                    ".json"  { $mime = "application/json; charset=utf-8" }
                    ".ico"   { $mime = "image/x-icon" }
                    ".ttf"   { $mime = "font/ttf" }
                    ".otf"   { $mime = "font/otf" }
                    ".woff"  { $mime = "font/woff" }
                    ".woff2" { $mime = "font/woff2" }
                    ".wav"   { $mime = "audio/wav" }
                    ".mp3"   { $mime = "audio/mpeg" }
                    ".ogg"   { $mime = "audio/ogg" }
                }

                $response.ContentType = $mime
                $response.Headers["Cache-Control"] = "no-cache"
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $response.StatusCode = 404
                $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $response.ContentLength64 = $errBytes.Length
                $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
            }
        } catch {
            # Ignore broken pipe when browser cancels a request mid-stream.
        } finally {
            try { $response.Close() } catch {}
        }
    }
}
catch {
    Write-Host ""
    Write-Host "Could not start or continue the local server:"
    Write-Host $_.Exception.Message
    exit 1
}
finally {
    if ($listener -and $listener.IsListening) {
        try { $listener.Stop() } catch {}
    }
    if ($listener) {
        try { $listener.Close() } catch {}
    }
    if ($ownsMutex) {
        try { $mutex.ReleaseMutex() } catch {}
    }
    if ($mutex) {
        try { $mutex.Dispose() } catch {}
    }
}
