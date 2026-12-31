"""bake.py frames to the app's Bones: arms from the chest, hands as roll / flex / dev."""
import sys; sys.path.insert(0,'/tmp/claude-0/s/413554491777/scratchpad/moves')
from bake import *
FIST=dict(curl=[[82,100,70],[86,100,70],[89,100,68],[92,100,65]],spread=0,thumb=1)
def mq(q): return qm(np.array(q))
def bones(o,hand=FIST):
    C=mq(o['spine'][3]).T; arms=[]
    for i,a in enumerate(o['arms']):
        m=-1 if i else 1; U,W=np.array(a['up']),np.array(a['fore']); pole=np.array(a['pole']); geo=U-W; hin=ortho(W,geo if np.linalg.norm(geo)>.14 else pole)
        if np.dot(hin,ortho(U,pole))<.2: hin=ortho(W,pole)
        n=np.cross(hin,W)*m; P=np.array(a['palm']); F=np.array(a['fingers']); fl=ortho(W,P); roll=np.degrees(np.arctan2(np.dot(fl,hin),np.dot(fl,n)))
        flex=np.degrees(np.arcsin(np.clip(np.dot(F,fl),-1,1))); dev=np.degrees(np.arcsin(np.clip(np.dot(F,np.cross(W,fl)*m),-1,1)))
        arms.append(dict(clav=a['clav'],up=list(C@U),fore=list(C@W),pole=list(C@pole),roll=float(roll),flex=float(flex),dev=float(dev),hand=hand))
    return dict(at=o['at'],spine=o['spine'],arms=arms,legs=[{k:l[k] for k in('to','pole','foot','toe')} for l in o['legs']])
