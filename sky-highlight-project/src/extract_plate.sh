#!/bin/bash
# usage: extract_plate.sh [yoff]  -> work/plate/f_%04d.png, n0..140
Y=${1:-840}
cd /home/user/genestjan/sky-highlight-project
rm -f work/plate/f_*.png
ffmpeg -v error -y -i raw/20261207_173342.mp4 -vf "select='between(n,0,140)',crop=2160:2160:0:${Y},zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,exposure=exposure=0.9,tonemap=mobius:param=0.3:desat=0,eq=saturation=1.15:contrast=1.05,zscale=t=bt709:m=bt709:r=tv,format=rgb24,unsharp=5:5:0.5:5:5:0" -fps_mode passthrough -start_number 0 work/plate/f_%04d.png
