# Build the app from committed files and deploy it to the EC2 server created by infra/app.
# Usage:  .\scripts\deploy.ps1 [-AwsProfile name]
# AWS profile: -AwsProfile, else the AWS_PROFILE already set, else schedule-app-tf.
# Needs: AWS CLI, Terraform (init done in infra/app), Docker, git, and "terraform apply" done.
# This file is ASCII only: Windows PowerShell 5.1 misreads UTF-8 without BOM.
param(
    [string]$AwsProfile,
    [string]$Region = "ap-southeast-2",
    [string]$Ref = "HEAD"
)
$ErrorActionPreference = "Stop"
if (-not $AwsProfile) { $AwsProfile = $env:AWS_PROFILE }
if (-not $AwsProfile) { $AwsProfile = "schedule-app-tf" }

# The variables are put back at the end, so that they do not stay in the calling session
$previous = @{ AWS_PROFILE = $env:AWS_PROFILE; AWS_REGION = $env:AWS_REGION; AWS_PAGER = $env:AWS_PAGER }
try {
    $env:AWS_PROFILE = $AwsProfile
    $env:AWS_REGION = $Region
    $env:AWS_PAGER = ""

    $root = Split-Path $PSScriptRoot -Parent

    function Assert-Ok([string]$What) {
        if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)" }
    }

    function Get-TfOutput([string]$Name) {
        $value = terraform "-chdir=$root\infra\app" output -raw $Name
        if ($LASTEXITCODE -ne 0 -or -not $value) { throw "terraform output '$Name' not found. Run terraform apply first." }
        return $value
    }

    # Read the destination first, so that nothing is built when there is no server
    $bucket = Get-TfOutput "artifacts_bucket"
    $instance = Get-TfOutput "instance_id"
    $url = Get-TfOutput "site_url"
    $origin = Get-TfOutput "origin_dns"

    if ($Ref -eq "HEAD" -and (git -C $root status --porcelain)) {
        Write-Warning "uncommitted changes are NOT deployed (only committed files are built)"
    }

    $work = Join-Path ([IO.Path]::GetTempPath()) "reading-log-deploy"
    if (Test-Path $work) { Remove-Item $work -Recurse -Force }
    New-Item -ItemType Directory "$work\src", "$work\out" | Out-Null
    try {
        # docs has Japanese file names, which tar.exe of Windows cannot unpack. The build does not need them.
        git -C $root archive --format=tar -o "$work\src.tar" $Ref -- . ":(exclude)docs"
        Assert-Ok "git archive"
        tar -xf "$work\src.tar" -C "$work\src"
        Assert-Ok "unpacking the source"

        docker build -f "$work\src\scripts\aws\Dockerfile" --output "type=local,dest=$work\out" "$work\src"
        Assert-Ok "docker build"

        aws s3 cp "$work\out\release.tar.gz" "s3://$bucket/release.tar.gz" --only-show-errors
        Assert-Ok "upload"

        # Commands that run on the server (as root, through SSM)
        $commands = @(
            "set -eu",
            # right after "terraform apply" the first boot script may still be running
            "cloud-init status --wait >/dev/null || { echo 'first boot script failed, see /var/log/user-data.log'; exit 1; }",
            "rm -rf /tmp/release && mkdir /tmp/release",
            "aws s3 cp s3://$bucket/release.tar.gz /tmp/release/release.tar.gz --region $Region --only-show-errors",
            "tar -xzf /tmp/release/release.tar.gz -C /tmp/release ./install.sh",
            "bash /tmp/release/install.sh /tmp/release/release.tar.gz",
            "rm -rf /tmp/release"
        )
        # The commands go through a file: PowerShell 5.1 breaks quotes in native command arguments
        $json = @{ commands = $commands; executionTimeout = @("900") } | ConvertTo-Json
        [IO.File]::WriteAllText("$work\ssm.json", $json, (New-Object Text.UTF8Encoding($false)))

        # right after "terraform apply" the server may not be registered in SSM yet, so retry
        $commandId = $null
        for ($i = 1; $i -le 30 -and -not $commandId; $i++) {
            $ErrorActionPreference = "Continue"
            $commandId = aws ssm send-command --instance-ids $instance --document-name AWS-RunShellScript `
                --parameters "file://$work\ssm.json" --query Command.CommandId --output text
            $sent = $LASTEXITCODE
            $ErrorActionPreference = "Stop"
            if ($sent -ne 0) { $commandId = $null; Start-Sleep -Seconds 10 }
        }
        if (-not $commandId) { throw "could not send the command to the server (see the errors above)" }

        Write-Host "waiting for the server ($commandId) ..."
        $tries = 0
        do {
            Start-Sleep -Seconds 5
            $ErrorActionPreference = "Continue"
            # fails for a moment right after sending, while the invocation is not visible yet
            $result = aws ssm get-command-invocation --command-id $commandId --instance-id $instance --output json 2>$null
            $ErrorActionPreference = "Stop"
            $invocation = if ($result) { $result | Out-String | ConvertFrom-Json } else { $null }
            $waiting = -not $invocation -or @("Pending", "InProgress", "Delayed") -contains $invocation.Status
            $tries++
        } while ($waiting -and $tries -lt 200)

        if ($invocation) {
            Write-Host $invocation.StandardOutputContent
            if ($invocation.StandardErrorContent) { Write-Host $invocation.StandardErrorContent }
        }
        if (-not $invocation -or $invocation.Status -ne "Success") {
            throw "deploy on the server failed (status: $($invocation.Status))"
        }
    } finally {
        Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
    }

    # Reachable through CloudFront, and closed when accessed directly
    $code = curl.exe -s -m 30 -o NUL -w "%{http_code}" "$url/api/books"
    if ($code -ne "200") { throw "deployed, but $url/api/books answered $code" }
    $direct = curl.exe -s -m 10 -o NUL -w "%{http_code}" "http://$origin/"
    if ($direct -ne "000") { throw "the server is reachable without CloudFront (got $direct)" }
    Write-Host "done: $url"
    # the last curl is expected to time out; do not leave its exit code behind
    exit 0
} finally {
    foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name, $previous[$name]) }
}
