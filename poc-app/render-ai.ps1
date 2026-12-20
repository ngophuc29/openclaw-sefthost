param(
    [ValidateSet('Image','Video','All')]
    [string] $Mode = 'All',
    [string] $Backend = 'vulkan1',
    [ValidateSet('vulkan1','cpu')]
    [string] $TextBackend = 'vulkan1',
    [ValidateRange(128,512)]
    [int] $VideoSize = 256,
    [ValidateRange(1,25)]
    [int] $VideoFrames = 17,
    [ValidateRange(1,20)]
    [int] $VideoSteps = 6
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $project 'artifacts/runtime'
$media = Join-Path $project 'artifacts/media'
$sd = Join-Path $runtime 'sd/sd-cli.exe'
$null = New-Item -ItemType Directory -Force -Path $media

if ($Mode -in 'Image','All') {
    $checkpoint = Join-Path $runtime 'sd/sd_turbo.safetensors'
    if ((Get-Item -LiteralPath $checkpoint).Length -ne 5214561328) {
        throw 'SD-Turbo checkpoint has not finished downloading.'
    }
    & $sd --backend $Backend --offload-to-cpu --max-vram 4.5 -m $checkpoint -W 512 -H 512 --steps 2 --cfg-scale 1 --sampling-method euler_a --seed 42 -p 'Catalog studio photo of a plain silver steel tumbler on a neutral blue gray background, centered, no text, no logo' -o (Join-Path $media 'product-ai.png')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if ($Mode -in 'Video','All') {
    $wan = Join-Path $runtime 'wan'
    $templates = 'https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/da36a8e/dgl-templates/wan'
    $ffmpeg = (Get-ChildItem -Path (Join-Path $runtime 'ffmpeg') -Recurse -File -Filter ffmpeg.exe | Select-Object -First 1).FullName
    $board = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $media 'storyboard-agent.json') | ConvertFrom-Json
    $prompts = [regex]::Matches(($board.storyboard -join [Environment]::NewLine), '(?im)Scene\s*[12]\s*\**\s*:\s*([^\r\n]+)')
    if ($prompts.Count -ne 2) { throw 'Expected two scenes in the OpenClaw storyboard artifact.' }
    $run = [Guid]::NewGuid().ToString('N')
    $staged = @{}
    foreach ($scene in @('text','image')) {
        $index = if ($scene -eq 'text') { 0 } else { 1 }
        $prompt = $prompts[$index].Groups[1].Value.Trim() + ' Neutral product studio. No text, no logo.'
        $templateName = if ($scene -eq 'text') { 'wan2-1-vace-1-3b-txt2video.dgl' } else { 'wan2-1-vace-1-3b-ref2video.dgl' }
        $source = (Invoke-WebRequest -UseBasicParsing -Uri "$templates/$templateName").Content
        if ($scene -eq 'text') {
            $source = $source.Replace(
                'saved_path = image::save(output_path, output_frames[:, :, :, 0])',
                'saved_path = video::save(output_path, {frames = output_frames, fps_num = fps, fps_den = 1})'
            )
        }
        $source = $source.Replace(', audio = {}', '')
        $source = $source.Replace('load_vae(vae_path, family = "wan2", params_backend = "cpu")',
            'load_vae(vae_path, family = "wan2", backend = "cpu", params_backend = "cpu")')
        $textResource = 'load_text_encoder(text_path, family = "wan2", backend = "{0}", params_backend = "cpu"' -f $TextBackend
        $source = $source.Replace('load_text_encoder(text_path, family = "wan2", params_backend = "cpu"', $textResource)
        $script = Join-Path $wan "$scene.dgl"
        [IO.File]::WriteAllText($script, $source)
        $avi = Join-Path $media "$scene-$run.avi"
        $settings = @(
            '--backend', $Backend, '--auto-fit', 'off', '--max-vram', '4.5', '-M', 'dgl', '--script', $script,
            '--dgl-arg', "model_path=$(Join-Path $wan 'wan-vace-q4.gguf')",
            '--dgl-arg', "text_path=$(Join-Path $wan 'umt5-q3.gguf')",
            '--dgl-arg', "vae_path=$(Join-Path $wan 'wan-vae.safetensors')",
            '--dgl-arg', "output_path=$avi", '--dgl-arg', "prompt=$prompt",
            '--dgl-arg', 'negative_prompt=text, overlays, logo',
            '--dgl-arg', 'rng_type=cpu', '--dgl-arg', "width=$VideoSize", '--dgl-arg', "height=$VideoSize",
            '--dgl-arg', "frames=$VideoFrames", '--dgl-arg', 'fps=8', '--dgl-arg', "steps=$VideoSteps", '--dgl-arg', 'cfg_scale=3.0'
        )
        if ($scene -eq 'image') {
            $settings += @('--dgl-arg', "first_frame_path=$(Join-Path $media 'product-ai.png')")
        }
        & $sd @settings
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        $staged[$scene] = Join-Path $media "$scene-$run.mp4"
        & $ffmpeg -hide_banner -loglevel error -y -i $avi -an -c:v libx264 -pix_fmt yuv420p $staged[$scene]
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    foreach ($scene in @('text','image')) {
        Move-Item -LiteralPath $staged[$scene] -Destination (Join-Path $media "$scene-scene.mp4") -Force
    }
}
