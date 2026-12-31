"""Clips to 'bones': what every joint does, free of anybody's size. World is ours: +Z ahead, +X to the left, floor at 0."""
import sys, json; sys.path.insert(0,'/tmp/claude-0/s/413554491777/scratchpad/moves')
from src import *
R='/tmp/claude-0/s/413554491777/scratchpad/research/mocap/m2m/'
def quat(M):
    m=np.asarray(M); t=np.trace(m)
    if t>0: s=np.sqrt(t+1)*2; q=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
    else:
        i=int(np.argmax(np.diag(m))); j,k=(i+1)%3,(i+2)%3; s=np.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k]))*2; q=[0]*4; q[i]=s/4; q[3]=(m[k,j]-m[j,k])/s; q[j]=(m[j,i]+m[i,j])/s; q[k]=(m[k,i]+m[i,k])/s
    q=np.array(q); return q/np.linalg.norm(q)
u=lambda a: a/np.linalg.norm(a)
def ortho(a,s): s=s-a*np.dot(a,s); return u(s)
def frames(F,rest,mirror=False,turn=0,yawfix=None):
    P0,Q0=rest; out=[]; leg=np.linalg.norm(P0['thigh_l']-P0['calf_l'])+np.linalg.norm(P0['calf_l']-P0['foot_l'])
    c,s=np.cos(np.radians(turn)),np.sin(np.radians(turn)); Y=np.array([[c,0,s],[0,1,0],[-s,0,c]]); MX=np.diag([-1.,1,1])
    for P,Q in F:
        P={k:Y@v for k,v in P.items()}; D={k:Y@Q[k]@Q0[k].T for k in Q}
        V=lambda v: MX@v if mirror else v; M=lambda m: MX@m@MX if mirror else m
        o={}; hip=(P['thigh_l']+P['thigh_r'])/2; hip0=(P0['thigh_l']+P0['thigh_r'])/2
        o['at']=list(V((hip-hip0)/leg))
        ch=D['spine_03']
        o['spine']=[list(quat(M(D[k]))) for k in ('pelvis','spine_01','spine_02','spine_03','neck_01','head')]
        arms=[];legs=[]
        for side in 'lr':
            k=lambda n: n+'_'+side; m=1 if side=='l' else -1
            U=u(P[k('lowerarm')]-P[k('upperarm')]); W=u(P[k('hand')]-P[k('lowerarm')]); rot=ortho(U,D[k('upperarm')]@np.array([0,0,-1.])); geo=U-W; bend=np.degrees(np.arccos(np.clip(np.dot(U,W),-1,1)))
            pole=ortho(U,geo) if bend>25 else rot
            fing=u(P[k('middle_01')]-P[k('hand')]); ac=P[k('index_01')]-P[k('pinky_01')]; palm=u(np.cross(ac,fing))*-m; palm=ortho(fing,palm)
            curl=[]
            for f in ('index','middle','ring','pinky'):
                a=[P[k(f'{f}_0{j}')] for j in (1,2,3)]+[P[k(f'{f}_04_leaf')]]; seg=[fing]+[u(a[i+1]-a[i]) for i in range(3)]; curl.append([float(np.degrees(np.arccos(np.clip(np.dot(seg[i],seg[i+1]),-1,1)))) for i in range(3)])
            arms.append(dict(clav=list(quat(M(ch.T@D[k('clavicle')]))),up=list(V(U)),fore=list(V(W)),pole=list(V(pole)),agree=float(np.dot(ortho(U,geo),rot)) if bend>25 else 1,bend=float(bend),fingers=list(V(fing)),palm=list(V(palm)),curl=curl))
            legs.append(dict(to=list(V((P[k('foot')]-Y@P0[k('foot')]*np.array([0,1,0]))/leg)),pole=list(V(ortho(u(P[k('foot')]-P[k('thigh')]),D[k('thigh')]@np.array([0,0,1.])))),foot=list(quat(M(D[k('foot')]))),toe=list(quat(M(D[k('foot')].T@D[k('ball')])))))
        if mirror: arms.reverse(); legs.reverse()
        # clavicles are kept against the chest, mirrored with it
        o['arms']=arms;o['legs']=legs;out.append(o)
    return out
if __name__=='__main__':
    for n in sys.argv[1:]:
        F,_,rest=clip(R+n+'.glb'); o=frames(F,rest); a=o[0]
        print(n,len(o),'at',np.round(a['at'],2),'feet L',np.round(a['legs'][0]['to'],2),'R',np.round(a['legs'][1]['to'],2),'agree',np.round([min(x['arms'][i]['agree'] for x in o) for i in (0,1)],2),'curl mid L/R',np.round(a['arms'][0]['curl'][1]),np.round(a['arms'][1]['curl'][1]))
        for i in (0,1):
            r=[np.dot(np.array(x['arms'][i]['up'])+np.array(x['arms'][i]['fore']),[0,0,1]) for x in o]; b=[x['arms'][i]['bend'] for x in o]; w=[np.degrees(np.arccos(np.clip(np.dot(x['arms'][i]['fore'],x['arms'][i]['fingers']),-1,1))) for x in o]
            print('  ','LR'[i],'reach max f%d %.2f'%(int(np.argmax(r)),max(r)),'elbow bend',round(min(b)),round(max(b)),'wrist bend',round(min(w)),round(max(w)),'at peak',round(w[int(np.argmax(r))]))
        h=[x['legs'][i]['to'][1] for i in (0,1) for x in o]; print('   foot height max',round(max(h[:len(o)]),2),round(max(h[len(o):]),2))
