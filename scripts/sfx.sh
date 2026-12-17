#!/bin/sh
# The show's stock sound effects, synthesised from maths (no samples): site/sfx/{bonk,whoosh,slam,horn,pop}.mp3.
# Needs ffmpeg with libmp3lame. Voice clips are not made here: drop them in site/sfx by the names in voices.txt.
set -eu
cd "$(dirname "$0")/../site/sfx"

mk() { # name seconds expression [filter]
  ffmpeg -v error -y -f lavfi -i "aevalsrc='$3':s=44100:d=$2" -af "${4:-anull},alimiter=limit=0.89" -ac 1 \
    -map_metadata -1 -fflags +bitexact -flags:a +bitexact -c:a libmp3lame -b:a 64k -id3v2_version 0 "$1.mp3"
}

# A pitch drop from 960 Hz with a click on top.
mk bonk 0.32 '0.9*exp(-11*t)*sin(2*PI*(140*t+(820/34)*(1-exp(-34*t))))+0.35*exp(-90*t)*sin(2*PI*2400*t)'
# Noise that swells and fades, band-passed into air.
mk whoosh 0.2 '0.7*sin(PI*t/0.2)^2*(2*random(0)-1)' 'highpass=f=700,lowpass=f=3200'
# A low thud with a burst of grit.
mk slam 0.45 '0.95*exp(-9*t)*sin(2*PI*(46*t+(150/20)*(1-exp(-20*t))))+0.5*exp(-28*t)*(2*random(0)-1)' 'lowpass=f=1400'
# Two detuned square waves and a fifth, wobbling: a stadium horn.
mk horn 0.75 '0.2*(sgn(sin(2*PI*415*t))+sgn(sin(2*PI*419.5*t))+0.6*sgn(sin(2*PI*622*t)))*min(1,t*60)*if(lt(t,0.62),1,exp(-(t-0.62)*30))*(1+0.15*sin(2*PI*7*t))' 'lowpass=f=4200'
# A short rising blip: chat.
mk pop 0.12 '0.7*exp(-38*t)*sin(2*PI*(900*t+2600*t*t))'

ls -l ./*.mp3
