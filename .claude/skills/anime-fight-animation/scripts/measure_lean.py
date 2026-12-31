"""How far the trunk tilts in each recorded kick.
usage: python3 measure_lean.py <folder with Male2_*.bvh>   (needs numpy)"""
import sys, glob; sys.dont_write_bytecode = True
from measure_gate import *
for name,clip,a,b,s in [('front','G2_FrontKick',6,22,'Right'),('side','G1_SidekickLeadingLeft',15,33,'Left'),('round body','G15_RoundhouseBodyRight',2,19,'Right'),('round head','G9_RoundhouseRightT2',10,26,'Right'),('round lead','G10_RoundhouseLeadingLeft',8,24,'Left'),('back','G5_BackKick',3,27,'Right'),('spin back','G4_SpinningBackKick',10,37,'Left')]:
    n,P,_=bvh(glob.glob(f'{sys.argv[1]}/**/Male2_{clip}.bvh', recursive=True)[0]); I={k:i for i,k in enumerate(n)}; g=lambda f,j:P[f,I[j]]
    out=[]
    for f in (a,b):
        up=g(f,'Head')-g(f,'Hips'); d=g(b,s+'Foot')-g(b,s+'UpLeg'); d=d*[1,0,1]; d/=np.linalg.norm(d)
        out+= [np.degrees(np.arctan2(-(up@d),up[1])), np.degrees(np.arccos(up[1]/np.linalg.norm(up)))]
    o='Left' if s=='Right' else 'Right'; tall=P[a,I['Head_end'],1]; k=168/tall
    ch=lambda f:g(f,'Head_end')[1]-22/k
    drop=[f"{x}: {(ch(a)-g(a,x+'Hand')[1])*k:.0f}>{(ch(b)-g(b,x+'Hand')[1])*k:.0f}" for x in (s,o)]
    print(f'{name:11s} lean away guard {out[0]:4.0f} contact {out[2]:4.0f} | total tilt {out[1]:3.0f}>{out[3]:3.0f} | hand below chin, kick side {drop[0]}, far side {drop[1]}')
