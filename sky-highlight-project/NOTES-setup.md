# Setup notes

Machine: 4 CPU cores, 15 GB RAM, no GPU. Node v22.23.5, npm 10.9.9, Python 3.13.18 (/usr/local/bin/python3), ffmpeg 6.1.1.

## Folders
src/ (python pipeline), motion/ (Remotion), audio/, models/, output/, work/

## Python (.venv)
numpy 2.5.5, opencv-python-headless 5.1.0.95, pillow 13.0.0, scipy 1.18.1,
rembg 2.0.89 (installed as "rembg[cpu]"), onnxruntime 1.32.0 (CPU), plus rembg dependencies
(numba 0.68.1, scikit-image 0.26.0, pymatting 1.1.16, pooch 1.9.0, etc).

rembg models (U2NET_HOME=/home/user/genestjan/sky-highlight-project/models; rembg 2.0.89 stores under models/models/):
- isnet-general-use: models/models/isnet-general-use/isnet-general-use.onnx, 178,648,008 bytes
- birefnet-general: models/models/birefnet-general/birefnet-general.onnx, 972,666,916 bytes

Use: `export U2NET_HOME=$PWD/models` then `new_session(name, providers=["CPUExecutionProvider"])`.

## Remotion (motion/)
remotion, @remotion/cli, @remotion/renderer, @remotion/bundler, @remotion/google-fonts all 4.0.549;
react 18.3.1, react-dom 18.3.1; dev: typescript 7.x, @types/react 18.x (see package.json / package-lock.json).
Compositions: Overlay169 (1920x1080), Overlay916 (1080x1920), 60fps, 780 frames, transparent "SKY" placeholder.
Browser: remotion.config.ts sets browserExecutable /opt/pw-browsers/chromium (no download).

Transparent ProRes 4444 render:
  cd motion && npx remotion render src/index.ts Overlay169 ../work/out.mov --codec=prores --prores-profile=4444 --pixel-format=yuva444p10le --image-format=png
PNG sequence: add --sequence --image-format=png.
