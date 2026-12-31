"""Recorded martial arts (ACCAD, CC BY 3.0) to the joints of src/world/bones.ts. Writes src/world/strikes.json.
usage: python3 strikes.py <folder with Male2_*.bvh> [out.json] [move ...]     (needs numpy)
Body, elbows and feet come from the recording. Forearm roll, wrist and fingers are set by hand (.claude/skills/anime-fight-animation/references/hands.md),
because the recording has no fingers and its forearm roll cannot be trusted. On purpose stricter than the recording: the fist that does not work stays at
the jaw, the eyes stay on the opponent, and every move starts from one stance, so that moves join up without a sliding foot.
World: +Z ahead, +X to the left, floor at 0. Lengths are in leg lengths, so any body can use them."""
import sys, glob, os, json, functools, numpy as np
sys.dont_write_bytecode=True; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(HERE,'../../../.claude/skills/anime-fight-animation/scripts'))
import measure_gate as M
SRC=sys.argv[1]
MAP=dict(hips='Hips',spine1='ToSpine',spine2='Spine',chest='Spine1',neck='Neck',head='Head'); MX=np.diag([-1.,1,1])
u=lambda a:a/np.linalg.norm(a)
def ortho(a,s): return u(s-a*np.dot(a,s))
def Ry(t): c,s=np.cos(t),np.sin(t); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def quat(m):
    t=np.trace(m)
    if t>0: s=np.sqrt(t+1)*2; q=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
    else:
        i=int(np.argmax(np.diag(m))); j,k=(i+1)%3,(i+2)%3; s=np.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k]))*2; q=[0]*4; q[i]=s/4; q[3]=(m[k,j]-m[j,k])/s; q[j]=(m[j,i]+m[i,j])/s; q[k]=(m[k,i]+m[i,k])/s
    q=np.array(q); q=q/np.linalg.norm(q); return q if q[3]>=0 else -q
@functools.lru_cache(None)
def raw(c): return M.bvh(glob.glob(os.path.join(SRC,'**',f'Male2_{c}.bvh'),recursive=True)[0])
@functools.lru_cache(None)
def stand():
    n,P,R=raw('A1_Stand'); I=n.index; f=len(P)//2; across=P[f,I('LeftUpLeg')]-P[f,I('RightUpLeg')]; fwd=np.cross(across,[0,1,0]); Y=Ry(-np.arctan2(fwd[0],fwd[2]))
    floor=min(P[f,I(s+'ToeBase'),1] for s in('Left','Right')); hip=(P[f,I('LeftUpLeg')]+P[f,I('RightUpLeg')])/2
    leg=np.mean([np.linalg.norm(P[f,I(s+'UpLeg')]-P[f,I(s+'Leg')])+np.linalg.norm(P[f,I(s+'Leg')]-P[f,I(s+'Foot')]) for s in('Left','Right')])
    return dict(R={k:Y@R[f,I(k)] for k in n},hip=hip[1]-floor,ankle={s:P[f,I(s+'Foot'),1]-floor for s in('Left','Right')},leg=leg)
def face(c,a,b,limb):
    """The turn that points the blow down +Z: from between the shoulders to the fist or foot at contact."""
    n,P,R=raw(c); I=n.index
    if limb: e=P[b,I(limb)]-(P[b,I('LeftArm')]+P[b,I('RightArm')])/2 if 'Hand' in limb else P[b,I(limb)]-(P[b,I('LeftUpLeg')]+P[b,I('RightUpLeg')])/2
    else: s=(P[a,I('LeftToeBase')]-P[a,I('RightToeBase')]); e=s if np.dot(s,np.cross(P[a,I('LeftUpLeg')]-P[a,I('RightUpLeg')],[0,1,0]))>0 else -s
    return Ry(-np.arctan2(e[0],e[2]))
PALM=dict(**{'in':[-1,.1,-.25],'down':None,'self':[0,.1,-1],'up':None,'side':[-1,0,0]})
def frame(c,f,Y,O,mir,hands):
    """hands: for the left and right of OUR fighter: (palm, wrist flex, hand name)"""
    n,P,R=raw(c); I=n.index; S=stand(); W=lambda k:Y@P[f,I(k)]-O; T=lambda k:Y@R[f,I(k)]@S['R'][k].T; v=(lambda a:MX@a) if mir else (lambda a:a); q=(lambda m:quat(MX@m@MX)) if mir else quat; L=S['leg']
    hip=(W('LeftUpLeg')+W('RightUpLeg'))/2; o=dict(at=v((hip-[0,S['hip'],0])/L),spine=[q(T(k)) for k in MAP.values()]); ch=T('Spine1'); C=MX@ch@MX if mir else ch; look(o,T,q); arms={};legs={}
    for s in('Left','Right'):
        us=s if not mir else {'Left':'Right','Right':'Left'}[s]; m=1 if us=='Left' else -1; U=v(u(W(s+'ForeArm')-W(s+'Arm'))); F=v(u(W(s+'Hand')-W(s+'ForeArm'))); bend=np.degrees(np.arccos(np.clip(U@F,-1,1)))
        # the way the elbow points: from the bend while there is one, from the upper arm's own turn when it is almost straight
        pole=ortho(U,U-F) if bend>12 else ortho(U,v(T(s+'Arm')@np.array([0,0,-1.]))); hinge=ortho(F,U-F) if bend>12 else ortho(F,pole)
        pn,flex,hand=hands[0 if us=='Left' else 1]; pw=dict(down=np.array([0,-1.,0]),up=np.array([0,1.,0])).get(pn); pw=C@(np.array(PALM[pn])*[m,1,1]) if pw is None else pw
        fl=ortho(F,pw); nn=np.cross(hinge,F)*m; roll=float(np.clip(np.degrees(np.arctan2(fl@hinge,fl@nn)),-80,95))
        arms[us]=dict(clav=q(T('Spine1').T@T(s+'Shoulder')),up=C.T@U,fore=C.T@F,pole=C.T@pole,roll=roll,flex=flex,dev=0,hand=hand,want=float(np.degrees(np.arctan2(fl@hinge,fl@nn))),bend=float(bend))
        a,b_,k=W(s+'UpLeg'),W(s+'Foot'),W(s+'Leg'); t=u(k-a); w=u(b_-k); kb=np.degrees(np.arccos(np.clip(t@w,-1,1))); kp=ortho(u(b_-a),k-(a+b_)/2) if kb>12 else ortho(u(b_-a),T(s+'UpLeg')@np.array([0,0,1.])); to=(b_-[0,S['ankle'][s],0])/L
        foot=T(s+'Foot'); toe=foot.T@T(s+'ToeBase'); d=foot@np.array([0,0,1.]); pitch=np.degrees(np.arcsin(-d[1]))
        if abs(to[1])<.052 and abs(pitch)<13: foot=Ry(np.arctan2(d[0],d[2])); toe=np.eye(3); to=to*[1,0,1]   # flat on the floor
        legs[us]=dict(to=v(to),pole=v(kp),foot=q(foot),toe=q(toe),pitch=float(pitch),knee=float(180-kb))
    o['arms']=[arms['Left'],arms['Right']];o['legs']=[legs['Left'],legs['Right']]; o['src']=lines(n,Y@P[f].T,O,mir,L); return o
def look(o,T,q):
    """Chin down, eyes on the opponent. The recorded man often looks at the floor; the turn of his head is kept by a third."""
    d=T('Head')@np.array([0,0,1.]); y=np.arctan2(d[0],d[2])*.35; p=np.radians(np.clip(np.degrees(np.arcsin(-d[1])),5,11)); c,s=np.cos(p),np.sin(p); H=Ry(y)@np.array([[1,0,0],[0,c,-s],[0,s,c]])
    o['spine'][5]=q(H); a,b=o['spine'][3],o['spine'][5]; b=b if np.dot(a,b)>0 else -b; o['spine'][4]=(a*.5+b*.5)/np.linalg.norm(a*.5+b*.5)
def lines(n,P,O,mir,L):
    P=(P.T-O)*(.84/L); P=P@MX if mir else P; I=n.index; out=[]; X=(('Hips','Spine','#fff'),('Spine','Neck','#fff'),('Neck','Head_end','#fff'))
    for s,col in(('Left','#f55'),('Right','#5af')):
        if mir: col='#5af' if s=='Left' else '#f55'
        X+=tuple((s+a,s+b,col) for a,b in(('Arm','ForeArm'),('ForeArm','Hand'),('Hand','Hand_end'),('UpLeg','Leg'),('Leg','Foot'),('Foot','ToeBase_end')))
    return [[P[I(a)].tolist(),P[I(b)].tolist(),c] for a,b,c in X]
@functools.lru_cache(None)
def guard(): return move('E1_JabLeft',29,35,'LeftHand',[('g',29,(('in',0,'guard'),('in',0,'guard')))],0,True)[0]['bones']['arms']
def flip(a):
    v=lambda x:np.array(x)*[-1,1,1]; return dict(a,clav=np.array(a['clav'])*[1,-1,-1,1],up=v(a['up']),fore=v(a['fore']),pole=v(a['pole']))
def jaw(k): return guard()[1] if k==1 else flip(guard()[1])
def mixarm(a,b,w):
    q=np.array(b['clav']); q=q if np.dot(a['clav'],q)>0 else -q
    x,y=a.get('chin'),b.get('chin'); held={'chin':[np.array((x or y)[0])*(1-w)+np.array((y or x)[0])*w,(x[1] if x else 0)*(1-w)+(y[1] if y else 0)*w]} if x or y else {}
    return dict(a,**held,**{n:u(np.array(a[n])*(1-w)+np.array(b[n])*w) for n in('up','fore','pole')},roll=a['roll']*(1-w)+b['roll']*w,clav=u(np.array(a['clav'])*(1-w)+q*w))
BALL=np.array([0,0,.155])   # from the ankle to the ball of the foot, in leg lengths
# round kick: the standing foot turns away from the target before the hips do, or the knee is twisted
TURN={'G15_RoundhouseBodyRight':dict(step=-10,push=15,lift=38,knee=54,turn=66,contact=72,sink=72,fold=64,down=48,land=30)}
MADE={}
# short punches and dodges: thrown from one stance
HOME={'E6_HookRight','E5_HookLeft','E8_UppercutRight','E7_UppercutLeft','E16_BodyJabLeft','E14_BodyCrossRight','E19_DodgeLeft','E20_DodgeRight','E21_DuckLeft','E22_DuckRight'}
# hooks land palm down and a little towards the chest, uppercuts with the palm to the hitter
SHORT={'E6_HookRight':-25,'E5_HookLeft':-25,'E8_UppercutRight':-74,'E7_UppercutLeft':-74}
STANCE=[np.array([.045,0,.25]),np.array([-.215,0,-.41])]   # ankles in guard: front (left) and back (right), about two feet of length apart
def rm(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def toes(l):
    """A bent knee points where its toes point: the foot turns on its ball until they are within 15 degrees."""
    if l['to'][1]>.09 or l['knee']>165: return
    R=rm(l['foot']); d=R@[0,0,1.]; k=l['pole']; off=(np.degrees(np.arctan2(k[0],k[2])-np.arctan2(d[0],d[2]))+180)%360-180; t=np.radians(np.sign(off)*max(0,abs(off)-15)); 
    if t: ball=l['to']+R@BALL; R=Ry(t)@R; l['foot']=quat(R); l['to']=ball-R@BALL
def shift(bones,by):
    """Moves the feet into our stance and the body with them. A foot in the air keeps its own aim."""
    for l,d in zip(bones['legs'],by): l['to']=l['to']+d*np.clip(1-(l['to'][1]-.12)/.4,0,1)
    bones['at']=bones['at']+(by[0]+by[1])/2*[1,0,1]*.6
def aim(l,yaw):
    """Turns a planted foot on its ball until it points `yaw` degrees to his left of the opponent; the knee goes with it, at most 15 degrees behind."""
    R=rm(l['foot']); d=R@[0,0,1.]; t=np.radians(yaw)-np.arctan2(d[0],d[2]); ball=l['to']+R@BALL; R=Ry(t)@R; l['foot']=quat(R); l['to']=ball-R@BALL
    k=l['pole']; off=(yaw-np.degrees(np.arctan2(k[0],k[2]))+180)%360-180; l['pole']=Ry(np.radians(np.sign(off)*max(0,abs(off)-15)))@k
def ball_first(bones,i,lean=25):
    """Front kick: toes up and pulled back, so that the ball of the foot lands."""
    l=bones['legs'][i]; h=bones['at']+[0,1,0]+rm(bones['spine'][0])@[.105*(1-2*i),-.02,0]; w=u(l['to']-h); up=ortho(w,np.array([0,1.,0])); t=np.radians(lean); z=up*np.cos(t)+w*np.sin(t); y=up*np.sin(t)-w*np.cos(t); l['foot']=quat(np.array([np.cross(y,z),y,z]).T); c,q=np.cos(np.radians(-35)),np.sin(np.radians(-35)); l['toe']=quat(np.array([[1,0,0],[0,c,-q],[0,q,c]]))
def pin(l,at):
    """Keeps the ball of a planted foot on one spot; the heel may turn round it."""
    d=at-(l['to']+rm(l['foot'])@BALL)[[0,2]]; l['to']=l['to']+[d[0],0,d[1]]
def ground(l):
    """A foot that stands: the ball is on the floor, the heel may be up."""
    d=rm(l['foot'])@[0,0,1.]; t=max(0,np.arcsin(np.clip(-d[1],-1,1))); t=0 if t<np.radians(6) else t; Y=Ry(np.arctan2(d[0],d[2])); c,q=np.cos(t),np.sin(t)
    l['foot']=quat(Y@np.array([[1,0,0],[0,c,-q],[0,q,c]])); l['toe']=quat(np.array([[1,0,0],[0,c,q],[0,-q,c]])); l['to']=l['to']*[1,0,1]+[0,.155*q,0]
def spot(l): return (l['to']+rm(l['foot'])@BALL)[[0,2]]
def raise_(a,up,out=0):
    """Lifts a whole arm by some degrees, and turns it out to his left, in chest terms."""
    t,o=np.radians(up),np.radians(out); X=np.array([[1,0,0],[0,np.cos(t),np.sin(t)],[0,-np.sin(t),np.cos(t)]]); Y=Ry(o); return dict(a,**{k:u(Y@X@np.array(a[k])) for k in('up','fore','pole')})
def nearly(bones,i,deg=157):   # our own legs reach a little less far, which makes it about 166 on them
    """The kicking leg ends just short of locked."""
    l=bones['legs'][i]; h=bones['at']+[0,1,0]+rm(bones['spine'][0])@[.105*(1-2*i),-.02,0]; d=l['to']-h; m=np.sin(np.radians(deg/2)); l['to']=h+d*min(1,m/np.linalg.norm(d))
CHIN=([.085,-.066,.285],[-.175,-.080,.06])   # where the wrists are in our guard, a face apart: from the point of the chin, as the head is turned, in leg lengths
def yaw_of(q): d=rm(q)@[0,0,1.]; return np.degrees(np.arctan2(d[0],d[2]))
def unwind(bones,w):
    """The chest comes back to the opponent ahead of the hips."""
    for i,k in((1,.4),(2,.7),(3,1)): bones['spine'][i]=mixq(bones['spine'][i],home()['spine'][i],w*k)
    bones['spine'][4]=mixq(bones['spine'][3],bones['spine'][5],.5)
TUCK=[.150,-.070,.085]   # the lead fist when his chest has turned into a right-hand blow and that shoulder is behind him: against the cheek
WIND=(4,14,18,22)
def cheek(bones,i,w=1,out=0,elbow=None,side=0):
    """The fist stays at the face, however far the chest has turned away. The arm that gets it there is worked out on the body itself (chin in bones.ts)."""
    at=np.array(CHIN[i]); k=np.clip((yaw_of(bones['spine'][3])-yaw_of(home()['spine'][3])-10)/50,0,1) if i==0 else 0
    bones['arms'][i]=dict(mixarm(bones['arms'][i],home()['arms'][i],w),hand='guard',**({'roll':float(home()['arms'][i]['roll']+22*k)} if k else {}),chin=[at*(1-k)+np.array(TUCK)*k+[side,0,out],w]+([elbow] if elbow else []))
def soft(bones):
    """A leg that carries weight is never locked: the hips come down until the knee is bent."""
    R=rm(bones['spine'][0]); worst=0
    for l,m in zip(bones['legs'],(1,-1)):
        if l['to'][1]>.10: continue
        d=bones['at']+[0,1,0]+R@[.105*m,-.02,0]-l['to']; flat=np.hypot(d[0],d[2]); worst=max(worst,d[1]-np.sqrt(max(.2,.978**2-flat**2)))
    bones['at']=bones['at']-[0,min(worst,.09),0]
def chamber(bones,i,rise,bend):
    """Folds a kicking leg by hand: the thigh `rise` degrees above level, the knee closed to `bend`. The foot turns with the shin."""
    l=bones['legs'][i]; h=bones['at']+[0,1,0]+rm(bones['spine'][0])@[.105*(1-2*i),-.02,0]; d=l['to']-h; side=u(d*[1,0,1]); r=np.radians(rise); t=side*np.cos(r)+np.array([0,np.sin(r),0]); b=np.radians(rise-180+bend); w=side*np.cos(b)+np.array([0,np.sin(b),0])
    dist=np.linalg.norm(d); knee=h+d/2+l['pole']*np.sqrt(max(0,.25-dist*dist/4)); old=u(l['to']-knee); ax=np.cross(old,w); n=np.linalg.norm(ax); l['to']=h+t*.5+w*.5; l['pole']=ortho(u(l['to']-h),t)
    if n>1e-4: k=ax/n; K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); g=np.arctan2(n,old@w); l['foot']=quat((np.eye(3)+np.sin(g)*K+(1-np.cos(g))*K@K)@rm(l['foot']))
def mixq(a,b,w): b=np.array(b); b=b if np.dot(a,b)>0 else -b; return u(np.array(a)*(1-w)+b*w)
def mixb(a,b,w,legs):
    """Between two poses; `legs`: for each foot how far it is on its way, and how high it is lifted."""
    L=[dict(to=x['to']*(1-k)+y['to']*k+np.array([0,up,0]),pole=u(x['pole']*(1-k)+y['pole']*k),foot=mixq(x['foot'],y['foot'],k),toe=mixq(x['toe'],y['toe'],k)) for x,y,(k,up) in zip(a['legs'],b['legs'],legs)]
    return dict(at=a['at']*(1-w)+b['at']*w,spine=[mixq(x,y,w) for x,y in zip(a['spine'],b['spine'])],arms=[dict(mixarm(x,y,w),flex=x['flex']*(1-w)+y['flex']*w,dev=x['dev']*(1-w)+y['dev']*w) for x,y in zip(a['arms'],b['arms'])],legs=L)
def move(c,a,b,limb,keys,mir,raw_=False):
    """keys: [(name, frame, hands)]"""
    n,P,R=raw(c); I=n.index; Y=face(c,a,b,limb); floor=min(P[:,I(s+'ToeBase'),1].min() for s in('Left','Right')); mid=Y@((P[a,I('LeftFoot')]+P[a,I('RightFoot')])/2); O=np.array([mid[0],floor,mid[2]])
    if not limb:   # nothing is thrown, so there is no target to point at: his chest starts out turned the way ours is
        t=yaw_of(home()['spine'][3])-yaw_of(frame(c,a,Y,O,mir,keys[0][2])['spine'][3]); Y=Ry(np.radians(-t if mir else t))@Y; mid=Y@((P[a,I('LeftFoot')]+P[a,I('RightFoot')])/2); O=np.array([mid[0],floor,mid[2]])
    out=[dict(name=k,frame=f,bones=frame(c,f,Y,O,mir,h)) for k,f,h in keys]
    if raw_: return out
    g=home(); by=[s-l['to']*[1,0,1] for s,l in zip(STANCE,out[0]['bones']['legs'])]
    turn=TURN.get(c,{})
    for o in out:
        B=o['bones']; shift(B,by); [toes(l) for l in B['legs']]; f=B['legs'][0]; d=rm(f['foot'])@[0,0,1.]; y=np.degrees(np.arctan2(d[0],d[2]))
        if o['name'] in turn: aim(f,turn[o['name']])
        elif f['to'][1]<.09 and y<-35: aim(f,-35+(y+35)*.25)   # the lead foot points at the opponent, not across him
        a,z=B['spine'][0],B['spine'][3]; B['spine'][1]=mixq(B['spine'][1],mixq(a,z,.36),.8); B['spine'][2]=mixq(B['spine'][2],mixq(a,z,.70),.8)   # the turn is shared by the whole back, not one joint
        soft(B)
    # one guard for every move, so they join up; and the fist that does not work stays at the jaw
    out[0]['bones']=g; left=(limb[:1]=='L')!=bool(mir); idle=1 if left else 0
    if not limb:   # slips, ducks and the block: both fists stay at the jaw
        for o in out[1:]: [cheek(o['bones'],i,1,*((.05,None) if i==0 else (.03,.6)) if c=='E20_DodgeRight' else ()) for i in(0,1)]
    elif c!='E1_JabLeft':
        for o in out[1:]: A=o['bones']['arms']; A[idle]=mixarm(A[idle],jaw(idle),.85)
    B={o['name']:o['bones'] for o in out}
    if c=='E1_JabLeft': B['load']['arms'][0]=mixarm(B['load']['arms'][0],g['arms'][0],.6); B['launch']['arms'][0]=mixarm(B['launch']['arms'][0],g['arms'][0],.15)
    # the recorded man lifts his knee less than a coach asks for, and swings his arm across his own face on the way back
    if c=='G2_FrontKick': i=0 if left else 1; chamber(B['knee'],i,8,72); chamber(B['fold'],i,6,78); [ball_first(B[k],i,v) for k,v in(('out',38),('contact',22),('sink',28))]
    if c=='G15_RoundhouseBodyRight':
        for k,w in(('fold',.88),('down',.95),('land',.97)): B[k]['arms'][1]=mixarm(B['sink']['arms'][1],jaw(1),w)
        # over the standing foot, not behind it
        for k,w in(('push',.02),('lift',.05),('knee',.08),('turn',.10),('contact',.11),('sink',.11),('fold',.09),('down',.05)):
            B[k]['at']=B[k]['at']+[0,0,w]; B[k]['legs'][1]['to']=B[k]['legs'][1]['to']+np.array([0,0,w])*(B[k]['legs'][1]['to'][1]>.09)
        nearly(B['contact'],1)
        nearly(B['turn'],1,145)
        cheek(B['step'],0,.8,side=.05); cheek(B['step'],1)
        for k,w in(('step',12),('push',8),('down',8),('land',12)): B[k]['arms'][0]=raise_(B[k]['arms'][0],2,w)
        for k,w in(('fold',.55),('down',.7),('land',.8)): unwind(B[k],w); cheek(B[k],1); cheek(B[k],0)
    if c=='G2_FrontKick': nearly(B['contact'],i); B['push']['arms'][0]=mixarm(B['push']['arms'][0],g['arms'][0],.7); B['step']['arms'][0]=mixarm(B['step']['arms'][0],g['arms'][0],.6)
    front,back=spot(g['legs'][0]),spot(g['legs'][1])
    if c=='E1_JabLeft':
        for o in out[1:]: pin(o['bones']['legs'][1],back)
        pin(B['back']['legs'][0],spot(B['contact']['legs'][0]))
        B['near']['arms'][0]=raise_(B['near']['arms'][0],7)
    if c=='G2_FrontKick':
        for k in('step','push'): pin(B[k]['legs'][0],front)
    if c=='E3_CrossLeft':
        # thrown from where the jab's step ended, so that one runs into the other without a slide
        step=spot(MADE['jab']['contact']['legs'][0])
        for o in out[1:]: pin(o['bones']['legs'][0],step); pin(o['bones']['legs'][1],back); soft(o['bones']); o['bones']['arms'][0]=raise_(o['bones']['arms'][0],11,10 if o['name'] in('load','launch','go') else 4)
        out.insert(1,dict(name='step',frame=None,bones=mixb(g,B['load'],.5,[(.6,.05),(1,0)])))
    if c in HOME:
        if not limb:   # nobody steps, and the eyes never leave the opponent
            for o in out[1:]:
                if c=='E20_DodgeRight': spin(o['bones'],*[x*dict(start=.5,down=.9,deep=1,up=.7,home=0,home2=.2).get(o['name'],0) for x in WIND])   # slipping left, the right shoulder comes forward: that is what frees the arm and loads the left hook
                b=o['bones']; b['legs']=[dict(l,to=np.array(l['to'])) for l in g['legs']]; b['spine'][5]=mixq(b['spine'][5],g['spine'][5],.85); b['spine'][4]=mixq(b['spine'][3],b['spine'][5],.5); soft(b)
        else:          # one step, lifted, while he winds up; the front foot stands before the fist goes, the back one until it is all over
            step=spot(B['contact']['legs'][0]); step=front+(step-front)*min(1,.17/np.linalg.norm(step-front))
            for o in out[1:]:
                b=o['bones']; f,r=b['legs']; ground(f); ground(r)
                if o['name']=='load': pin(f,front+(step-front)*.6); f['to']=f['to']+[0,.055,0]
                else: pin(f,step)
                pin(r,back); b['at']=b['at']*[1,1,0]+[0,0,g['at'][2]+(b['at'][2]-g['at'][2])*.75]; cheek(b,idle); soft(b); soft(b)
            if c=='E16_BodyJabLeft':
                for k in('go','near','contact','back'): B[k]['at']=B[k]['at']-[0,.06,0]
            if c=='E6_HookRight':
                B['after']['arms'][0]=mixarm(B['after']['arms'][0],g['arms'][0],.3); cheek(B['after'],0,.6,side=.09)
                for k in('through','back','after'): B[k]['arms'][1]=dict(B[k]['arms'][1],roll=B[k]['arms'][1]['roll']+dict(through=15,back=35,after=20)[k])
            if c=='E8_UppercutRight': B['back']['arms'][0]=mixarm(B['back']['arms'][0],B['contact']['arms'][0],.6)
        if c[1:3]=='21' or c[1:3]=='22':   # a duck is a U: down on one side of the blow, up on the other
            d=B['deep']; x=d['at'][0]-g['at'][0]; m=mixb(d,g,.45,[(1,0),(1,0)]); m['at']=m['at']-[x*.9,0,0]; out.append(dict(name='up',frame=None,bones=m)); soft(m)
        if c[1:3]=='21' or c[1:3]=='22':
            # he ducks as low as a boxer must; our player ducks as an exercise, so the legs go further down. Feet and trunk stay his, the hips go back a little for balance.
            for k,w in(('start',.02),('down',.10),('deep',.15),('up',.09)): B[k]=o=next(x for x in out if x['name']==k)['bones']; o['at']=o['at']-[0,w,w*.35]
    # the forearm of a punch turns one way only: slowly at first, and over in the last third
    if 'Hand' in limb:
        i=0 if left else 1; r0,r1=g['arms'][i]['roll'],B['contact']['arms'][i]['roll']
        if c in SHORT: r1=SHORT[c]; B['contact']['arms'][i]=dict(B['contact']['arms'][i],roll=r1)
        for k,w in(('step',0),('load',0),('launch',.08),('go',.35),('near',.72),('through',.8),('back',.58 if c=='E16_BodyJabLeft' else .45),('return',.32),('after',.2)):
            if k in B or k=='step' and out[1]['name']=='step': b=B.get(k) or out[1]['bones']; b['arms'][i]=dict(b['arms'][i],roll=r0+(r1-r0)*w)
    MADE['jab' if c=='E1_JabLeft' else c]=B
    # and home again: a foot that has to go back is lifted, it does not slide; the back foot first
    z=out[-1]['bones']; far=[np.linalg.norm((z['legs'][i]['to']-g['legs'][i]['to'])[[0,2]]) for i in(0,1)]; up=[.05 if d>.05 else 0 for d in far]
    if far[1]>.05: out.append(dict(name='home1',frame=None,bones=mixb(z,g,.35,[(0,0),(.5,up[1])])))
    out.append(dict(name='home2',frame=None,bones=mixb(z,g,.75,[(.5,up[0]),(1,0)]))); out.append(dict(name='home',frame=None,bones=g)); return out
def spin(bones,*deg):
    """Turns hips, lower back, waist and chest to his left by so many degrees each; the head stays where it looks."""
    for i,d in enumerate(deg): bones['spine'][i]=quat(Ry(np.radians(d))@rm(bones['spine'][i]))
    bones['spine'][4]=mixq(bones['spine'][3],bones['spine'][5],.5)
def fold_(bones,*deg):
    """Bends the same four forwards, towards the opponent."""
    for i,d in enumerate(deg): t=np.radians(d); c,q=np.cos(t),np.sin(t); bones['spine'][i]=quat(np.array([[1,0,0],[0,c,-q],[0,q,c]])@rm(bones['spine'][i]))
    bones['spine'][4]=mixq(bones['spine'][3],bones['spine'][5],.5)
def inv(q): return np.array(q)*[-1,-1,-1,1]
def slips(o_,w=.55,mirror=False):
    """The recorded slip, for somebody who copies it: he folds at the waist and travels a foot; we go a fist further than the punch, with the knees. `mirror`: the same turn to the other side, from the same guard and the same feet."""
    g=home(); X=np.array([[-1.,0,0],[0,1,0],[0,0,1]]); out=[]
    for o in o_:
        b=dict(o['bones']); k=dict(start=.4,down=.8,deep=1,up=.6).get(o['name'],0)
        D=[rm(q)@rm(h).T for q,h in zip(b['spine'],g['spine'])]; D=[X@d@X if mirror else d for d in D]; b['spine']=[mixq(h,quat(d@rm(h)),w) for d,h in zip(D,g['spine'])]
        a=(b['at']-g['at'])*[-1 if mirror else 1,0,1]; b['at']=g['at']+a*w-np.array([0,.10*k,.02*k]); b['spine'][5]=mixq(b['spine'][5],g['spine'][5],.6); b['spine'][4]=mixq(b['spine'][3],b['spine'][5],.5)
        spin(b,*[x*k*(-1 if mirror else .6) for x in(2,4,6,8)])   # the shoulder on the side he leaves comes round: that is what makes it a slip and loads the next punch
        b['legs']=[dict(l,to=np.array(l['to'])) for l in g['legs']]; b['arms']=[dict(x) for x in g['arms']]; [cheek(b,i) for i in(0,1)]; soft(b); out.append(dict(o,bones=b))
    return out
def heavy():
    """The finishing blow, for the screen and not for copying: the recorded cross, pushed. Fist loaded at the hip as in the recorded uppercut, chest wound far away, a long low step, the whole trunk behind it."""
    import copy; g=home(); C,U=MADE['E3_CrossLeft'],MADE['E7_UppercutLeft']; front,back=spot(g['legs'][0]),spot(g['legs'][1]); far=front+[0,.20]
    def on(b,f):
        b['legs']=[dict(l,to=np.array(l['to'])) for l in b['legs']]; pin(b['legs'][0],f); pin(b['legs'][1],back); return b
    coil=copy.deepcopy(U['load']); coil['at']=np.array([-.05,-.24,-.12]); spin(coil,-10,-16,-22,-28); fold_(coil,4,6,8,10); coil['legs']=copy.deepcopy(C['load']['legs']); cheek(coil,0); coil['arms'][1]['roll']=0; on(coil,front); soft(coil)
    hit=copy.deepcopy(C['contact']); hit['at']=hit['at']+[0,-.10,.10]; fold_(hit,6,8,9,10); hit['arms'][1]=raise_(dict(mixarm(hit['arms'][1],C['near']['arms'][1],.35),roll=hit['arms'][1]['roll']),10); cheek(hit,0); on(hit,far); soft(hit); soft(hit)
    deep=copy.deepcopy(hit); deep['at']=deep['at']+[0,-.02,.05]; spin(deep,3,4,5,6); cheek(deep,0); on(deep,far); soft(deep); soft(deep)
    go=mixb(coil,hit,.55,[(.7,.04),(1,0)]); go['arms'][1]=mixarm(coil['arms'][1],C['go']['arms'][1],.65); go['arms'][1]['roll']=.35*hit['arms'][1]['roll']; cheek(go,0)
    back_=mixb(hit,g,.35,[(0,0),(.4,0)]); back_['arms'][1]=mixarm(C['back']['arms'][1],g['arms'][1],.3); cheek(back_,0); on(back_,far); soft(back_)
    return [dict(name=n,frame=None,bones=b) for n,b in(('guard',g),('coil',coil),('go',go),('contact',hit),('deep',deep),('back',back_),('home1',mixb(back_,g,.45,[(.5,.05),(1,0)])),('home2',mixb(back_,g,.8,[(1,0),(1,0)])),('home',g))]
@functools.lru_cache(None)
def home():
    o=move('E1_JabLeft',29,35,'LeftHand',[('guard',29,(G,G))],0,True)[0]['bones']; shift(o,[s-l['to']*[1,0,1] for s,l in zip(STANCE,o['legs'])]); [toes(l) for l in o['legs']]; aim(o['legs'][0],-28); aim(o['legs'][1],-62); o['arms'][0]=mixarm(o['arms'][0],jaw(0),.38)   # lead fist up at the cheek line, elbow in
    # on guard the front foot is flat and the back heel is just off the floor
    for i,(l,up) in enumerate(zip(o['legs'],(0,14))):
        d=rm(l['foot'])@[0,0,1.]; t=np.radians(up); Y=Ry(np.arctan2(d[0],d[2])); l['foot']=quat(Y@np.array([[1,0,0],[0,np.cos(t),-np.sin(t)],[0,np.sin(t),np.cos(t)]])); l['toe']=quat(np.array([[1,0,0],[0,np.cos(t),np.sin(t)],[0,-np.sin(t),np.cos(t)]])); l['to']=l['to']*[1,0,1]+[0,.155*np.sin(t),0]
    for i in(0,1): o['arms'][i]=dict(o['arms'][i],chin=[CHIN[i],1])
    soft(o); return o
def clean(o):
    f=lambda x:[f(i) for i in x] if isinstance(x,(list,tuple,np.ndarray)) else round(float(x),3)
    return dict(at=f(o['at']),spine=f(o['spine']),arms=[{k:(a[k] if k=='hand' else f(a[k])) for k in('clav','up','fore','pole','roll','flex','dev','hand','chin') if k in a} for a in o['arms']],legs=[{k:f(l[k]) for k in('to','pole','foot','toe')} for l in o['legs']])
# palm, bend of the wrist, shape of the hand. The palm turns down in the last third of a straight punch, not before.
G=('in',0,'guard'); FI=('in',0,'fist'); DN=('down',0,'fist'); SE=('self',0,'fist')
def keys(hand,*k): return [(n,f,(hand(n),G) if side=='L' else (G,hand(n))) for side in hand.__name__ for n,f in k]
def L(n): return DN if n=='contact' else FI
def R(n): return DN if n=='contact' else FI
def short(side,*k):
    """Hooks and uppercuts land with the palm towards the hitter's own chest."""
    return [(n,f,(SE if n=='contact' else FI,G) if side=='L' else (G,SE if n=='contact' else FI)) for n,f in k]
def D(*k): return [(n,f,(G,G)) for n,f in k]
def N(*k): return [(n,f,(G,FI)) for n,f in k]
MOVES=dict(
 jab=('E1_JabLeft',29,35,'LeftHand',keys(L,('guard',29),('load',30),('launch',32),('go',33),('near',34),('contact',35),('back',38)),0),
 cross=('E3_CrossLeft',17,24,'LeftHand',keys(R,('guard',17),('load',19),('launch',21),('go',22),('near',23),('contact',24),('back',29),('after',34)),1),
 hook=('E6_HookRight',21,33,'RightHand',short('L',('guard',21),('load',27),('launch',30),('go',31),('near',32),('contact',33),('through',35),('back',37),('after',43)),1),
 rear_hook=('E5_HookLeft',16,29,'LeftHand',short('R',('guard',16),('load',23),('launch',26),('go',27),('near',28),('contact',29),('back',33),('return',37),('after',42)),1),
 upper=('E8_UppercutRight',7,18,'RightHand',short('L',('guard',7),('load',13),('launch',15),('go',16),('near',17),('contact',18),('back',22),('after',32)),1),
 rear_upper=('E7_UppercutLeft',14,26,'LeftHand',short('R',('guard',14),('load',21),('launch',23),('go',24),('near',25),('contact',26),('back',30),('after',40)),1),
 body_jab=('E16_BodyJabLeft',15,22,'LeftHand',keys(L,('guard',15),('load',17),('launch',19),('go',20),('near',21),('contact',22),('back',25),('after',29)),0),
 body_cross=('E14_BodyCrossRight',23,31,'RightHand',keys(R,('guard',23),('load',25),('launch',27),('go',28),('near',29),('contact',31),('back',35),('after',40)),0),
 slip=('E19_DodgeLeft',15,33,'',D(('guard',15),('start',21),('down',26),('deep',33),('up',43)),0),
 slip_back=('E20_DodgeRight',15,33,'',D(('guard',15),('start',21),('down',25),('deep',32),('up',45)),1),
 duck=('E21_DuckLeft',22,34,'',D(('guard',22),('start',26),('down',30),('deep',34)),1),
 duck_back=('E22_DuckRight',10,22,'',D(('guard',10),('start',14),('down',18),('deep',22)),1),
 round=('G15_RoundhouseBodyRight',2,19,'RightFoot',N(('guard',2),('step',7),('push',11),('lift',14),('knee',16),('turn',18),('contact',21),('sink',23),('fold',27),('down',31),('land',35)),0),
 front=('G2_FrontKick',6,22,'RightFoot',N(('guard',6),('step',11),('push',15),('knee',19),('out',21),('contact',22),('sink',24),('fold',26),('down',29),('land',33)),1))
if __name__=='__main__':
    out={}
    for m in sys.argv[3:] or MOVES:
        c,a,b,limb,k,mir=MOVES[m]; ks=move(c,a,b,limb,k,mir); limb_=limb if not mir else limb.replace('Left','R#').replace('Right','L#').replace('R#','Right').replace('L#','Left')
        out[m]=dict(limb=('foot' if 'Foot' in limb else 'hand')+limb_[0] if limb else 'head',keys=[dict(name=x['name'],at=x['frame'],bones=clean(x['bones'])) for x in ks])
        for x in ks: print(m,x['name'],'feet',[[round(float(v)*84) for v in l['to']] for l in x['bones']['legs']])
    if not sys.argv[3:]:
        c,a,b,limb,k,mir=MOVES['slip']; ks=move(c,a,b,limb,k,mir)
        for m,far in(('slip',False),('slip_back',True)): out[m]=dict(limb='head',keys=[dict(name=x['name'],at=x['frame'],bones=clean(x['bones'])) for x in slips(ks,mirror=far)])
    if not sys.argv[3:]: out['heavy']=dict(limb='handR',keys=[dict(name=x['name'],at=None,bones=clean(x['bones'])) for x in heavy()])
    p=sys.argv[2] if len(sys.argv)>2 else os.path.join(HERE,'../../src/world/strikes.json'); json.dump(out,open(p,'w'),separators=(',',':')); print(os.path.getsize(p)//1024,'KB')
