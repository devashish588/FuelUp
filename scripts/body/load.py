import json,gzip,numpy as np,trimesh,os
R=os.path.join(os.path.dirname(__file__),'../dl/_dagno_anatomy-model/package/model/')
A=json.load(open(R+'atlas.json')); _c={}
def chunk(i):
    if i not in _c: _c[i]=gzip.open(R+A['chunks'][i]['gzip']).read()
    return _c[i]
def mesh(p):
    b=chunk(p['chunk'])
    v=np.frombuffer(b,'<f4',p['vertexCount']*3,p['positions']).reshape(-1,3).astype(float)
    f=np.frombuffer(b,'<u4',p['indexCount'],p['indices']).reshape(-1,3).astype(int)
    return v,f
parts=A['parts']
