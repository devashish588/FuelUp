# Packs final.npz as: u32 magic 'BODY', u32 nv, u32 ni, f32 min[3], f32 size[3];
# u16x4 per vertex (x,y,z quantised, w = region | split<<8); i8x4 (normal, occlusion 0..127); u16 indices. Gzipped.
import numpy as np,struct,gzip,sys
d=np.load('body/final.npz'); v,f,n,r,ao,alt=[d[k] for k in('v','f','n','r','ao','alt')]
# reorder triangles then vertices for locality (better gzip + vertex cache)
c=v[f].mean(1); key=np.lexsort((c[:,0],(c[:,1]*60).astype(int),r[f[:,0]])); f=f[key]
_,first=np.unique(f.ravel(),return_index=True); order=f.ravel()[np.sort(first)]; inv=np.full(len(v),-1); inv[order]=np.arange(len(order)); f=inv[f]; v,n,r,ao,alt=v[order],n[order],r[order],ao[order],alt[order]
assert len(v)<65536
mn=v.min(0); sz=v.max(0)-mn; q=np.round((v-mn)/sz*65535).astype('<u2'); w=(r.astype('u2')|(np.round(alt*255).astype('u2')<<8)).astype('<u2')
ln=np.linalg.norm(n,axis=1); n[~(ln>1e-6)]=[0,1,0]; nn=n/np.linalg.norm(n,axis=1)[:,None]; b=struct.pack('<4sII6f',b'BODY',len(v),f.size,*mn,*sz)+np.c_[q,w].astype('<u2').tobytes()+np.c_[np.round(nn*127),np.round(np.clip(ao**.85,0,1)*127)].astype('i1').tobytes()+f.astype('<u2').tobytes()
z=gzip.compress(b,9,mtime=0); open(sys.argv[1],'wb').write(z); print(len(v),len(f),'raw',len(b),'gz',len(z),list(d['names']))
