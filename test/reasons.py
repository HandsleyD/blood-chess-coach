"""The reasons to like a position that `judge` in src/engine.blood counts, for make-scores.py to fit their values.

Both must count exactly the same things, in the same order."""
FULLB=(1<<64)-1
A=0x0101010101010101; NOTA=FULLB^A; NOTH=FULLB^(A<<7)
def step_set(sq,ds):
    r,f=divmod(sq,8); o=0
    for df,dr in ds:
        if 0<=f+df<8 and 0<=r+dr<8: o|=1<<((r+dr)*8+f+df)
    return o
KN=[step_set(s,[(1,2),(2,1),(-1,2),(-2,1),(1,-2),(2,-1),(-1,-2),(-2,-1)]) for s in range(64)]
KI=[step_set(s,[(a,b) for a in(-1,0,1) for b in(-1,0,1) if a or b]) for s in range(64)]
DIR={3:[(1,1),(1,-1),(-1,1),(-1,-1)],4:[(1,0),(-1,0),(0,1),(0,-1)]}; DIR[5]=DIR[3]+DIR[4]
def slide(sq,k,occ):
    r,f=divmod(sq,8); o=0
    for df,dr in DIR[k]:
        a,b=f+df,r+dr
        while 0<=a<8 and 0<=b<8:
            x=1<<(b*8+a); o|=x
            if occ&x: break
            a+=df;b+=dr
    return o
pc=int.bit_count
def flip(b): return int.from_bytes(b.to_bytes(8,'little'),'big')
def bits(b):
    while b: x=b&-b; yield x.bit_length()-1; b^=x
def up(b):
    b|=b<<8; b|=b<<16; b|=b<<32; return b&FULLB
def down(b):
    b|=b>>8; b|=b>>16; b|=b>>32; return b
def sides(b): return ((b&NOTH)<<1)|((b&NOTA)>>1)
def patt(p): return (((p&NOTH)<<9)|((p&NOTA)<<7))&FULLB
def dist(a,b): return max(abs(a%8-b%8),abs(a//8-b//8))
# Where each reason starts, as in src/engine.blood.
MN,MB,MR,MQ,KD=0,9,23,38,66; PA,PB=82,90
ISO,DBL,SUP,PAIR,OPEN,HALF,SHIELD,KHALF,KOPEN,PTHR,LOOSE,LOOSEP,MINMAJ,KDIST=range(98,112); N=112
UNIT={2:2,3:2,4:2,5:3}
def side(o,t):
    """One side by itself. `o` and `t` are its and the other's bit sets by kind, seen from its own first rank."""
    F=[0]*N; occ=0
    for k in range(1,7): occ|=o[k]|t[k]
    mine=o[1]|o[2]|o[3]|o[4]|o[5]|o[6]
    tp=flip(patt(flip(t[1])))
    tk=t[6].bit_length()-1; ok=o[6].bit_length()-1
    ring=KI[tk]|t[6]; allatt=0; danger=0; minor=0
    for k in (2,3,4,5):
        for s in bits(o[k]):
            a=KN[s] if k==2 else slide(s,k,occ)
            allatt|=a
            if k<4: minor|=a
            m=pc(a&~mine&~tp&FULLB); F[{2:MN,3:MB,4:MR,5:MQ}[k]+m]+=1
            h=pc(a&ring)
            if h: danger+=UNIT[k]+h
            if k==4:
                file=A<<(s%8)
                if not file&o[1]: F[HALF if file&t[1] else OPEN]+=1
    F[KD+min(danger,15)]+=1
    p=o[1]; pa=patt(p)
    front=down((t[1]>>8)|0); front|=sides(front)   # squares with an enemy pawn ahead on this or a neighbouring file
    passed=p&~front&~down(p>>8)
    for s in bits(passed):
        r=s//8; F[PA+r]+=1
        if occ>>(s+8)&1: F[PB+r]+=1
        if r>=3: F[KDIST]+=(dist(tk,s+8)-dist(ok,s+8))*(r-2)
    files=up(down(p)); near=sides(files)
    F[ISO]+=pc(p&~near); F[DBL]+=pc(p&down(p>>8)); F[SUP]+=pc(p&(pa|sides(p)))
    F[PAIR]+=pc(o[3])>=2
    kz=(o[6]|sides(o[6])); z=((kz<<8)|(kz<<16))&FULLB
    F[SHIELD]+=pc(z&p)
    kf=up(down(kz))&0xff
    F[KHALF]+=pc(kf&~files&up(down(t[1]))); F[KOPEN]+=pc(kf&~files&~up(down(t[1])))
    return F,allatt,minor,pa
def reasons(fen):
    """How often each reason applies to White, less how often it applies to Black."""
    b=[[0]*7,[0]*7]; r,f=7,0
    for c in fen.split(' ')[0]:
        if c=='/': r-=1;f=0
        elif c<'9': f+=int(c)
        else: b[c>'a']['.pnbrqk'.index(c.lower())]|=1<<(r*8+f); f+=1
    w,k=b; W=[flip(x) for x in w]; K=[flip(x) for x in k]
    f1,a1,m1,p1=side(w,k); f2,a2,m2,p2=side(K,W)
    def cross(F,o,t,a,m,p,ta,tp):
        big=t[2]|t[3]|t[4]|t[5]; guard=ta|tp|KI[t[6].bit_length()-1]
        F[PTHR]+=pc(p&big); F[LOOSE]+=pc(big&a&~guard); F[LOOSEP]+=pc(t[1]&a&~guard); F[MINMAJ]+=pc((t[4]|t[5])&m)
    cross(f1,w,k,a1,m1,p1,flip(a2),flip(p2)); cross(f2,K,W,a2,m2,p2,flip(a1),flip(p1))
    return [x-y for x,y in zip(f1,f2)]
