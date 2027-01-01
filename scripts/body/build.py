# Run: extract @dagno/anatomy-model next to this folder (see load.py), then `python build.py 100000 && python export.py body.bin.gz`.
# Needs numpy, scipy, trimesh, embreex, fast-simplification, networkx.
import sys,time; from load import *; from out import save
import scipy.sparse as sp, scipy.sparse.linalg as sl
from scipy.spatial import cKDTree
import fast_simplification as fs
t0=time.time(); log=lambda *a:print(f'{time.time()-t0:5.1f}s',*a,flush=True)
REG=['other','chest','front_delts','side_delts','biceps','forearms','abs','obliques','quads','traps','rear_delts','lats','upper_back','lower_back','triceps','glutes','hamstrings','calves','skin','tendon']
RI={k:i for i,k in enumerate(REG)}
def region(n):
    n=n.lower().replace('right ','').replace('left ','')
    rules=[('pectoralis major','chest'),('clavicular part of deltoid','front_delts'),('acromial part of deltoid','side_delts'),('spinal part of deltoid','rear_delts'),
    ('biceps femoris','hamstrings'),('semitendinosus','hamstrings'),('semimembranosus','hamstrings'),('biceps brachii','biceps'),('brachialis','biceps'),('coracobrachialis','biceps'),
    ('triceps','triceps'),('anconeus','triceps'),('trapezius','traps'),('rhomboid','upper_back'),('infraspinatus','upper_back'),('supraspinatus','upper_back'),('teres','upper_back'),
    ('external oblique','obliques'),('linea alba','tendon'),('rectus femoris','quads'),('vastus','quads'),('sartorius','quads'),('gluteus','glutes'),('tensor fasciae','glutes'),
    ('gastrocnemius','calves'),('soleus','calves'),('fibularis','calves'),('plantaris','calves'),('calcaneal','tendon'),('iliotibial','tendon'),('patella','tendon'),
    ('iliocostalis','lower_back'),('longissimus thoracis','lower_back'),('spinalis thoracis','lower_back'),('serratus posterior inferior','lower_back'),
    ('pronator','forearms'),('brachioradialis','forearms'),('supinator','forearms'),('palmaris','forearms'),('carpi','forearms')]
    for k,r in rules:
        if k in n and not('teres' in k and 'pronator' in n): return r
    if ('digitorum' in n or 'pollicis' in n or 'indicis' in n or 'digiti' in n): return None
    return 'other'
skip=('ventricle','eye','platysma','rectus capitis','palat','arytenoid','aryepi','vocalis','uvul','glossus','sphincter','perineal','levator palp','intercostal','diaphragm','serratus posterior inferior','serratus posterior superior','costarum','thoracis v','rotator','hyoid','gastric','oblique part of crico','straight part','superior oblique','inferior oblique','superior rectus','inferior rectus','medial rectus','lateral rectus','intertrans','interspin','transversus thor','obturator','coccyg','puborect','lumbrical','interossei','interosseous','of foot','of hand','hallucis b','adductor hall','adductor poll','abductor poll','opponens','brevis of','flexor pollicis brevis','digitorum brevis','accessorius','abductor hall')
keep_exact=('abductor pollicis longus',)
def smooth_L(n,f):
    e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); e=np.vstack([e,e[:,::-1]])
    W=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)).tocsr(); W.data[:]=1; return sp.diags(1/np.maximum(W.sum(1).A1,1))@W
# ---- muscles
M=[]
for p in parts:
    n=p['name']; nl=n.lower().replace('right ','').replace('left ','')
    ok=(p['system']=='muscular' and (not any(s in nl for s in skip) or any(k in nl for k in keep_exact))) or (p['system'] in('skeletal','connective') and any(k in nl for k in('tibialis','fibularis','tensor fasciae','iliotibial','calcaneal tendon','patella','linea alba')) and 'ligament' not in nl)
    if not ok: continue
    r='skin' if nl in('sclera','cornea') else region(n)
    if r is None: r='forearms' if p['bounds'][1][1]>.95 else 'other'
    v,f=mesh(p); m=trimesh.Trimesh(v,f,process=True); 
    M.append([n,r,m])
log(len(M),'muscles',sum(len(x[2].faces) for x in M))
allm=trimesh.util.concatenate([x[2] for x in M])
# ---- skin, refined
sv,sf=mesh([x for x in parts if x['name']=='Skin'][0]); S=trimesh.Trimesh(sv,sf,process=True)
_ri=trimesh.ray.ray_pyembree.RayMeshIntersector(S); _r=np.random.default_rng(0); _e=np.zeros(len(S.faces)); _c=S.triangles_center; _n=S.face_normals
for _ in range(40):
    q=_r.normal(size=_c.shape); q/=np.linalg.norm(q,axis=1)[:,None]; q=q+_n*1.001; q/=np.linalg.norm(q,axis=1)[:,None]; _e+=~_ri.intersects_any(_c+_n*.0006,q)
S=trimesh.Trimesh(S.vertices,S.faces[_e>0],process=True); S=max(S.split(only_watertight=False,repair=False),key=lambda c:len(c.faces)); log('outer skin',len(S.faces),'vol',S.volume)
def fill(m):
    F=m.faces; e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); k=set(map(tuple,e)); b={a:c for a,c in k if (c,a) not in k}; V=[*m.vertices]; N=[]
    while b:
        s0=next(iter(b)); L_=[s0]; q=b.pop(s0)
        while q!=s0 and q in b: L_.append(q); q=b.pop(q)
        V.append(m.vertices[L_].mean(0)); c=len(V)-1
        for i in range(len(L_)): N.append([L_[(i+1)%len(L_)],L_[i],c])
    log('holes filled',len(N)); return trimesh.Trimesh(np.array(V),np.vstack([F,N]) if N else F,process=True)
S=fill(S)
v,f=trimesh.remesh.subdivide_to_size(S.vertices,S.faces,.0065,max_iter=14); S=trimesh.Trimesh(v,f,process=True); S.merge_vertices()
L=smooth_L(len(S.vertices),S.faces); log('skin',len(S.vertices))
v=S.vertices.copy()
x,y,z=v.T
# neutral groin: relax a local patch to a membrane
g=(np.abs(x)<.062)&(y>.745)&(y<.90)&(z>.0)
u=v.copy()
idx=np.where(g)[0]; A_=sp.eye(len(v)).tocsr()-L; Lg=A_[idx]; free=Lg[:,idx]; rest=np.setdiff1d(np.arange(len(v)),idx)
bb=(A_@A_).tocsr(); rhs=-(bb[idx][:,rest]@u[rest]); K=bb[idx][:,idx].tocsc()
sol=sl.splu(K).solve(np.asarray(rhs)); u[idx]=sol
hm=np.clip((u[:,1]-1.475)/.05,0,1)[:,None]
c0=u[u[:,1]>1.5].mean(0)
h_=np.where(u[:,1]>1.47)[0]; c0=np.array([0,1.60,-.005]); c0[0]=u[u[:,1]>1.55][:,0].mean(); w_=u[h_]-c0; rad=np.linalg.norm(w_,axis=1); dr=w_/rad[:,None]
_s=np.random.default_rng(5).choice(len(h_),2600,replace=False); _s=_s[(dr[_s,1]>-.75)]
K_=np.exp((dr@dr[_s].T-1)/(1-np.cos(np.radians(15)))); rs=(K_@rad[_s])/K_.sum(1)
t_=hm[h_]; u[h_]=u[h_]*(1-t_)+(c0+dr*rs[:,None])*t_
for k_ in range(60): u=u+hm*.5*(L@u-u)
hs=hm[:,0]>.99; 
S=trimesh.Trimesh(u,S.faces,process=False); nn_=S.vertex_normals; u=u+nn_*(hm*.001); S=trimesh.Trimesh(u,S.faces,process=False); v=S.vertices.copy()
n=S.vertex_normals.copy()
for _ in range(25): n=L@n
n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
# depth from skin to muscle along smoothed inward normal
ri=trimesh.ray.ray_pyembree.RayMeshIntersector(allm)
loc,ir,_=ri.intersects_location(v+n*.004,-n,multiple_hits=False)
d=np.full(len(v),np.nan); d[ir]=np.linalg.norm(loc-(v+n*.004)[ir],axis=1)-.004; d[d>.06]=np.nan
ok=~np.isnan(d); D=np.where(ok,d,0); w=ok.astype(float)
for _ in range(120): D=L@D; w=L@w
fill=D/np.maximum(w,1e-6); fill[w<1e-4]=.01
dd=np.where(ok,d,fill); ds=dd.copy()
for _ in range(6): ds=L@ds
log('depth med',np.nanmedian(d))
x,y,z=v.T; ax=np.abs(x)
# body-part weights (1=skin shown)
head=np.clip((y-(1.475-.42*np.clip(-z+.02,-.08,.12)+ .0))/.03,0,1)   # front lower, back higher handled below
head=np.clip((y-(1.49+np.clip(-(z-.02)*.55,-.03,.05)))/.035,0,1)
arm=ax>.2
hand=np.clip((.865-y)/.035,0,1)*arm*(y>.55); foot=np.clip((.085-y)/.03,0,1)
show=np.maximum.reduce([head,hand,foot])
core=v-n*(np.maximum(ds,0)+.0075)[:,None]
cover=v-n*(np.minimum(np.maximum(ds,0),.012)*(1-show)+ .0008)[:,None]
def sub(vv,mask,reg):
    F=S.faces[mask[S.faces].all(1)]; q=trimesh.Trimesh(vv,F,process=False); q.remove_unreferenced_vertices(); return [reg,RI_name(reg),q]
RI_name=lambda r:r
P=[]
P.append(['cover','skin',sub(cover,show>0.02,'skin')[2]])
P.append(['core','other',sub(core,show<.9,'other')[2]])
gp=(np.abs(x)<.085)&(y>.775)&(y<.895)&(z>.01)&(y>.79+.55*(ax-.02))
be=np.minimum.reduce([(.088-np.abs(x))/.025,(y-.772)/.02,(.905-y)/.02,(y-(.783+1.35*np.maximum(ax-.018,0)))/.02]); be=np.clip(be,0,1)
gp=(be>0)&(z>.01)
P.append(['brief','skin',sub(v-n*(.006+.016*(1-be))[:,None],gp,'skin')[2]])
# ---- lats: sheet over the smoothed muscle surface
torso=~((ax>.165+.0*y)&(y<1.30)) & (ax<.20)
zf=-.012+.05*(np.clip((y-1.0)/.3,0,1))-.0      # front border
med=np.interp(y,[.95,1.0,1.10,1.19,1.25],[.085,.062,.030,.004,.07])
top=np.interp(ax,[0,.07,.12,.17],[1.205,1.205,1.235,1.30]); bot=np.interp(ax,[.05,.10,.15],[.985,.975,1.0])
def ramp(a,w): return np.clip(a/w,0,1)
lat=np.minimum.reduce([ramp(top-y,.032),ramp(y-bot,.03),ramp(zf-z,.022)])*torso*(z<.045)
dl=dd.copy()
for _ in range(28): dl=L@dl
ds2=dl.copy()
for _ in range(110): ds2=L@ds2
mw=np.clip((ax-med)/.03,0,1); dl=dl*(1-mw)+ds2*mw
th=(.002+.0015*mw+.0075*np.clip((y-1.02)/.2,0,1)*np.clip((ax-.05)/.07,0,1))
e=lat*(2-lat)
ang=np.arctan2(y-1.33,(ax-.17)); stri=.00045*np.sin(ang*150)
latv=v-n*(np.maximum(dl,0)-th*e+.011*(1-e)-stri*e*mw)[:,None]
for s in(1,-1): P.append([f'lat{s}','lats',sub(latv,(lat>.0)&(x*s>0),'lats')[2]])
log('lat faces',len(P[-1][2].faces))
# ---- abs: split external oblique by position
Q=[]
Q=M
# cut muscles inside shown skin
tree=cKDTree(v)
out=[]
for nme,r,m in Q:
    c=m.triangles_center; _,i=tree.query(c); k=(show[i]<.93)|(r=='skin')
    if k.sum()<20: continue
    q=trimesh.Trimesh(m.vertices,m.faces[k],process=False); q.remove_unreferenced_vertices(); out.append([nme,r,q])
ALL=out+P
# ---- visibility cull
scene=trimesh.util.concatenate([x[2] for x in ALL]); ri=trimesh.ray.ray_pyembree.RayMeshIntersector(scene)
rng=np.random.default_rng(3)
def vis(o,nn,k):
    esc=np.zeros(len(o))
    for _ in range(k):
        r=rng.normal(size=(len(o),3)); r/=np.linalg.norm(r,axis=1)[:,None]; r=r+nn*1.001; r/=np.linalg.norm(r,axis=1)[:,None]
        esc+=~ri.intersects_any(o+nn*.0009,r)
    return esc/k
tc=scene.triangles_center; tn=scene.face_normals; V_=vis(tc,tn,14); log('vis',(V_>0).mean(),len(tc))
own=np.concatenate([np.full(len(x[2].faces),i) for i,x in enumerate(ALL)]); import collections
oo=np.array([[sx*a,yy,-.4] for sx in(1,-1) for a in(.08,.1,.12) for yy in(1.25,1.28,1.31)]); h=ri.intersects_first(oo,np.tile([0,0,1.],(len(oo),1))); print(collections.Counter((ALL[own[q]][0],ALL[own[q]][1]) for q in h))
o=0; res=[]; area=[]
for nme,r,m in ALL:
    nf=len(m.faces); k=V_[o:o+nf]>0; o+=nf
    # dilate one ring
    vk=np.zeros(len(m.vertices),bool); vk[m.faces[k]]=True; k2=vk[m.faces].any(1)
    if k.sum()<12: continue
    q=trimesh.Trimesh(m.vertices,m.faces[k2],process=False); q.remove_unreferenced_vertices(); res.append([nme,r,q]); area.append(q.area)
tot=sum(len(x[2].faces) for x in res); log('kept',tot,len(res))
TARGET=int(sys.argv[1]) if len(sys.argv)>1 else 84000
fin=[]; A_=np.array(area); wt=A_**.8; wt/=wt.sum()
for (nme,r,q),w in zip(res,wt):
    boost={'cover':1.5,'core':.35}.get(nme,1.0); tgt=max(60,int(TARGET*w*boost))
    if len(q.faces)>tgt:
        a,b=fs.simplify(q.vertices.astype('f4'),q.faces.astype('i4'),target_count=tgt,agg=4); q=trimesh.Trimesh(a,b,process=True)
    fin.append([nme,r,q])
def split(r,nme,V):
    a=np.abs(V[:,0]); yy=V[:,1]
    if 'external oblique' in nme.lower():
        hw=np.interp(yy,[.86,.95,1.05,1.15,1.25],[.026,.060,.070,.074,.072]); return np.clip(.5+(hw-a)/.03,0,1)*(V[:,2]>.0)
    if nme.startswith('lat'): return np.clip(.5+(np.interp(yy,[.95,1.0,1.10,1.19,1.25],[.085,.062,.032,.002,-.05])-a)/.03,0,1)
    return np.zeros(len(V))
alt=np.concatenate([split(r,nm,q.vertices) for nm,r,q in fin])
vv=np.vstack([q.vertices for _,_,q in fin]); rr=np.concatenate([np.full(len(q.vertices),RI[r]) for _,r,q in fin]); nn=np.vstack([q.vertex_normals for *_,q in fin])
ff=[];o=0
for *_,q in fin: ff.append(q.faces+o); o+=len(q.vertices)
ff=np.vstack(ff); mz=np.isfinite(nn).all(1); nn[~mz]=[0,1,0]
final=trimesh.Trimesh(vv,ff,process=False); ri=trimesh.ray.ray_pyembree.RayMeshIntersector(final)
ao=vis(vv,nn,160); log('final',len(vv),len(ff))
np.savez('body/final.npz',v=vv,f=ff,n=nn,r=rr,ao=ao,alt=alt,names=np.array(REG))
pal=np.array([[150,160,155],[226,120,80],[240,170,80],[200,140,60],[90,160,200],[120,190,160],[230,200,90],[170,120,200],[110,140,220],[200,90,110],[90,200,120],[60,150,140],[190,160,110],[230,130,160],[140,100,70],[210,90,60],[120,120,200],[80,180,220],[214,206,196],[225,220,205]])
rc=rr.copy(); rc[(rr==RI['obliques'])&(alt>.5)]=RI['abs']; rc[(rr==RI['lats'])&(alt>.5)]=RI['lower_back']
c=pal[rc]*(0.25+.75*ao[:,None]**.8); save('body/f_reg.bin',vv,ff,nn,np.c_[c,np.full(len(c),255)])
c=np.array([205,196,186])*(0.2+.8*ao[:,None]**.9); save('body/f_clay.bin',vv,ff,nn,np.c_[c,np.full(len(c),255)])
