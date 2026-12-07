#!/bin/bash
# usage: extract_plate.sh [yoff]  -> work/plate/f_%04d.png, n0..140
Y=${1:-840}
cd /home/user/genestjan/sky-highlight-project
rm -f work/plate/f_*.png
ffmpeg -v error -y -i raw/20261207_173342.mp4 -vf "select='between(n,0,140)',crop=2160:2160:0:${Y},zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=rgb24" -fps_mode passthrough -start_number 0 work/plate/f_%04d.png
