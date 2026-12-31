"""Reads one Mesh2Motion clip (CC0) and gives world positions and rotations of every bone, per frame. numpy only."""
import json, struct, numpy as np
import math
def dec(buf,count,size):
    assert buf[0]==0xa0
    tail=max(size,32); last=list(buf[-size:]); out=bytearray(); pos=1
    bs=min((8192//size)&~15,256); done=0
    while done<count:
        c=min(bs,count-done); al=(c+15)&~15; blk=bytearray(c*size)
        for k in range(size):
            hl=(al//16+3)//4; hdr=buf[pos:pos+hl]; pos+=hl; vals=[]
            for g in range(al//16):
                m=(hdr[g//4]>>((g%4)*2))&3
                if m==0: vals+=[0]*16
                elif m==3: vals+=buf[pos:pos+16]; pos+=16
                else:
                    bits=2 if m==1 else 4; n=2*bits; packed=buf[pos:pos+n]; pos+=n; s=(1<<bits)-1
                    for i in range(16):
                        v=(packed[i*bits//8]>>(8-bits-(i*bits)%8))&s
                        if v==s: v=buf[pos]; pos+=1
                        vals.append(v)
            p=last[k]
            for i in range(c):
                v=vals[i]; d=(-(v&1)^(v>>1))&255; p=(p+d)&255; blk[i*size+k]=p
        last=list(blk[-size:]); out+=blk; done+=c
    assert len(buf)-pos==tail,(len(buf)-pos,tail)
    return out
def unpack(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bin=b[28+n:]; cache={}
    def view(i):
        if i not in cache:
            v=j['bufferViews'][i]; e=v.get('extensions',{}).get('EXT_meshopt_compression')
            if not e: cache[i]=(bin[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']],v.get('byteStride'))
            else:
                o=e.get('byteOffset',0); d=dec(bin[o:o+e['byteLength']],e['count'],e['byteStride']); st=e['byteStride']; f=e.get('filter')
                if f=='QUATERNION':
                    for k in range(e['count']):
                        x,y,z,w=struct.unpack_from('<4h',d,k*8); s=1/math.sqrt(2)/(w|3)
                        x*=s;y*=s;z*=s; ww=math.sqrt(max(0,1-x*x-y*y-z*z)); qc=w&3; q=[0]*4
                        for t,val in enumerate((x,y,z,ww)): q[(qc+1+t)&3]=int(round(val*32767))
                        struct.pack_into('<4h',d,k*8,*q)
                if f=='EXPONENTIAL':
                    for k in range(len(d)//4):
                        u=struct.unpack_from('<i',d,k*4)[0]; ex=u>>24; mn=((u&0xffffff)^0x800000)-0x800000
                        struct.pack_into('<f',d,k*4,math.ldexp(mn,ex))
                cache[i]=(bytes(d),st)
        return cache[i]
    def acc(i):
        a=j['accessors'][i]; data,st=view(a['bufferView']); nc={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
        fmt,sz,norm={5126:('f',4,1),5122:('h',2,32767),5120:('b',1,127),5123:('H',2,65535),5121:('B',1,255)}[a['componentType']]
        st=st or nc*sz; o=a.get('byteOffset',0)
        r=[list(struct.unpack_from('<%d%s'%(nc,fmt),data,o+k*st)) for k in range(a['count'])]
        return [[x/norm for x in v] for v in r] if a.get('normalized') else r
    return j,acc
def glb(p):
    g,a=unpack(p); return g,lambda i: np.array(a(i),float)
def qm(q):
    x,y,z,w=np.moveaxis(np.asarray(q,float),-1,0); n=np.sqrt(x*x+y*y+z*z+w*w); x,y,z,w=x/n,y/n,z/n,w/n
    return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def slerp(a,b,k):
    d=np.dot(a,b); 
    if d<0: b=-b; d=-d
    if d>.9995: r=a+(b-a)*k; return r/np.linalg.norm(r)
    t=np.arccos(d); return (np.sin((1-k)*t)*a+np.sin(k*t)*b)/np.sin(t)
def clip(p,fps=24):
    g,acc=glb(p); N=g['nodes']; par=[-1]*len(N)
    for i,n in enumerate(N):
        for c in n.get('children',[]): par[c]=i
    order=[]; 
    def walk(i): order.append(i); [walk(c) for c in N[i].get('children',[])]
    [walk(i) for i in range(len(N)) if par[i]<0]
    A=g['animations'][0]; ch={}; end=0
    for c in A['channels']:
        s=A['samplers'][c['sampler']]; t=acc(s['input'])[:,0]; v=acc(s['output']); end=max(end,float(t[-1])); ch[(c['target']['node'],c['target']['path'])]=(t,v,s.get('interpolation','LINEAR'))
    def at(i,path,x,d):
        if (i,path) not in ch: return np.array(N[i].get(path,d),float)
        t,v,m=ch[(i,path)]; k=int(np.clip(np.searchsorted(t,x,'right')-1,0,len(t)-1)); 
        if m=='CUBICSPLINE': v=v.reshape(-1,3,v.shape[1])[:,1]
        if k==len(t)-1 or m=='STEP': return v[k].astype(float)
        u=float((x-t[k])/(t[k+1]-t[k])); return slerp(v[k].astype(float),v[k+1].astype(float),u) if path=='rotation' else v[k]*(1-u)+v[k+1]*u
    def world(get):
        R={};P={}
        for i in order:
            r=qm(get(i,'rotation',[0,0,0,1])); t=get(i,'translation',[0,0,0]); s=np.array(N[i].get('scale',[1,1,1]),float)
            if par[i]<0: R[i]=r*s; P[i]=t
            else: R[i]=R[par[i]]@(r*s); P[i]=P[par[i]]+R[par[i]]@t
        nm={N[i].get('name'):i for i in order}
        o=lambda M: M/np.linalg.norm(M,axis=0)
        return {k:P[i] for k,i in nm.items()},{k:o(R[i]) for k,i in nm.items()}
    F=[world(lambda i,p,d,x=x:at(i,p,x,d)) for x in np.arange(0,end+1e-6,1/fps)]
    bind={}
    if g.get('skins'):
        s=g['skins'][0]; m=[] if 'MAT4' else 0
        for j,M in zip(s['joints'],m): I=np.linalg.inv(M); bind[N[j]['name']]=(I[:3,3],I[:3,:3]/np.linalg.norm(I[:3,:3],axis=0))
    return F,bind,world(lambda i,p,d:np.array(N[i].get(p,d),float))
