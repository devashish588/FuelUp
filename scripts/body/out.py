import numpy as np,struct
def save(path,v,f,n,c):
    with open(path,'wb') as h:
        h.write(struct.pack('<II',len(v),len(f)));h.write(v.astype('<f4').tobytes());h.write(n.astype('<f4').tobytes());h.write(c.astype('u1').tobytes());h.write(f.astype('<u4').tobytes())
