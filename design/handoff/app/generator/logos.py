"""Timezone Pie logo directions. Each function returns SVG inner markup for a 512x512 viewBox centred at 256,256.
Palette B sky stops; noon at the top, midnight at the bottom, afternoon clockwise (as on a clock face)."""
import math, colorsys
SKY = [(0,'#141B3D'),(4.5,'#1A2454'),(5.6,'#25356F'),(6.3,'#4C64A8'),(6.8,'#A9A2C9'),(7.3,'#F3D27C'),(8.3,'#F8E2A2'),(9.5,'#F3E6D6'),(10.4,'#DCE6F3'),(12,'#A9D3F2'),(14.5,'#9CCAEE'),(15.8,'#DCE3F1'),(16.6,'#F7D3A1'),(17.4,'#F4A462'),(18.1,'#E9725A'),(18.9,'#B4507F'),(19.8,'#6A4598'),(21,'#34307A'),(22.5,'#1B2150'),(24,'#141B3D')]
def hx(c): return tuple(int(c[i:i+2],16) for i in (1,3,5))
def sky(h):
    h%=24
    for (a,ca),(b,cb) in zip(SKY,SKY[1:]):
        if a<=h<=b:
            t=(h-a)/(b-a) if b>a else 0; A,B=hx(ca),hx(cb)
            return '#%02X%02X%02X'%tuple(round(A[i]+(B[i]-A[i])*t) for i in range(3))
def vivid(c,lift=0):
    r,g,b=[v/255 for v in hx(c)]; h,l,s=colorsys.rgb_to_hls(r,g,b)
    if s<0.12: h=0.58
    s=min(1,s*1.5+.35); l=min(max(l+.08,.60),.74)+lift
    r,g,b=colorsys.hls_to_rgb(h,min(l,.95),s); return '#%02X%02X%02X'%(round(r*255),round(g*255),round(b*255))
C=256
def ang(h): return math.radians((h-12)*15)          # 0 = top, clockwise
def P(a,r,cx=C,cy=C): return (cx+r*math.sin(a), cy-r*math.cos(a))
def wedge(a0,a1,r0,r,cx=C,cy=C):
    p=[P(a0,r,cx,cy),P(a1,r,cx,cy),P(a1,r0,cx,cy),P(a0,r0,cx,cy)]; big=1 if a1-a0>math.pi else 0
    if r0<=0: return f'M{cx:.2f},{cy:.2f}L{p[0][0]:.2f},{p[0][1]:.2f}A{r},{r} 0 {big} 1 {p[1][0]:.2f},{p[1][1]:.2f}Z'
    return f'M{p[0][0]:.2f},{p[0][1]:.2f}A{r},{r} 0 {big} 1 {p[1][0]:.2f},{p[1][1]:.2f}L{p[2][0]:.2f},{p[2][1]:.2f}A{r0},{r0} 0 {big} 0 {p[3][0]:.2f},{p[3][1]:.2f}Z'
def smooth_pie(R, n=96, mono=None):
    out=''
    for i in range(n):
        h0=24*i/n; a0=ang(h0)-0.004; a1=ang(h0+24/n)+0.004
        out+=f'<path d="{wedge(a0,a1,0,R)}" fill="{mono or sky(h0+12/n)}"/>'
    return out
def sun(a,dist,r=22,rays=True,col='#F3D27C',ring='#0D1530'):
    x,y=P(a,dist); s=f'<g>'
    if rays:
        for k in range(8):
            t=k*math.pi/4; x0,y0=x+(r+9)*math.cos(t),y+(r+9)*math.sin(t); x1,y1=x+(r+20)*math.cos(t),y+(r+20)*math.sin(t)
            s+=f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{col}" stroke-width="8" stroke-linecap="round"/>'
    return s+f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{col}" stroke="{ring}" stroke-width="{6 if ring!="none" else 0}"/></g>'

def sun_at(x,y,r=20,rays=True,col='#F3D27C',ring='#0D1530'):
    s=''
    if rays:
        for k in range(8):
            t=k*math.pi/4; s+=f'<line x1="{x+(r+9)*math.cos(t):.1f}" y1="{y+(r+9)*math.sin(t):.1f}" x2="{x+(r+19)*math.cos(t):.1f}" y2="{y+(r+19)*math.sin(t):.1f}" stroke="{col}" stroke-width="8" stroke-linecap="round"/>'
    return s+f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{col}" stroke="{ring}" stroke-width="6"/>'

# A. Served slice: a pie of 12 two-hour slices with thin gutters; the sunset slice is pulled out with a white outline, like a zone you've added
def served(bg='#0D1530', R=168, pull=26, n=12, pick=8.5, mono=None, gut=None):
    gut = gut or bg; out=''; w=24/n
    sx,sy=0,0  # round 22: the pie's circle is centred (David); the served slice pokes out to the right
    out+=f'<g transform="translate({sx:.1f},{sy:.1f})">'
    for k in range(n):
        if k==int(pick): continue
        h0=k*w; a0,a1=ang(h0),ang(h0+w)
        # each slice keeps its own little gradient of the hours it covers
        for j in range(8):
            hh=h0+w*j/8; out+=f'<path d="{wedge(ang(hh)-0.004,ang(hh+w/8)+0.004,0,R)}" fill="{mono or sky(hh+w/16)}"/>'
    for k in range(n):
        x,y=P(ang(k*w),R+2); out+=f'<line x1="{C}" y1="{C}" x2="{x:.1f}" y2="{y:.1f}" stroke="{gut}" stroke-width="7" stroke-linecap="round"/>'
    out+=f'<circle cx="{C}" cy="{C}" r="12" fill="{gut}"/>'
    h0=int(pick)*w; mid=ang(h0+w/2); dx,dy=pull*math.sin(mid),-pull*math.cos(mid)
    d=wedge(ang(h0),ang(h0+w),0,R+6,C+dx,C+dy)
    if mono: out+=f'<path d="{d}" fill="{mono}" stroke="{gut}" stroke-width="10" stroke-linejoin="round"/></g>'; return out
    else:
        out+=f'<path d="{d}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="22" stroke-linejoin="round"/>'
        for j in range(8):
            hh=h0+w*j/8; out+=f'<path d="{wedge(ang(hh)-0.004,ang(hh+w/8)+0.004,0,R+6,C+dx,C+dy)}" fill="{vivid(sky(hh+w/16))}"/>'
    return out+'</g>'

# B. Pie and sun: smooth sky pie, the sun just outside the rim at the afternoon
def pie_sun(bg='#0D1530', R=150, mono=None):
    out=f'<g transform="translate(-14,14)">'+smooth_pie(R, mono=mono)+'</g>'
    out+=f'<circle cx="{C}" cy="{C}" r="{R}" fill="none" stroke="{bg}" stroke-width="0"/>'
    x,y=P(ang(13.5),R+36,C-14,C+14); out+=sun_at(x,y,20,col=(mono or '#F3D27C'),ring=bg)
    return out

# C. Crust: a scalloped golden crust round the sky wheel; a literal pie seen from above
def crust(bg='#0D1530', R=150, mono=None):
    n=20; Rc=R+30; bump=15; pts=[]
    for i in range(n*12):
        t=2*math.pi*i/(n*12); r=Rc+bump*abs(math.cos(n*t/2))**0.6
        pts.append(P(t,r))
    d='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts)+'Z'
    out=f'<path d="{d}" fill="{mono or "#E3A857"}" stroke="{mono and "none" or "#B9773A"}" stroke-width="5" stroke-linejoin="round"/>'
    if mono:
        out+=f'<circle cx="{C}" cy="{C}" r="{R+6}" fill="{bg}"/>'
        for k in range(12):
            out+=f'<path d="{wedge(ang(2*k)+0.03,ang(2*k+2)-0.03,0,R)}" fill="{mono}"/>'
        return out
    out+=f'<circle cx="{C}" cy="{C}" r="{R+6}" fill="#B9773A"/>'
    out+=smooth_pie(R)
    for k in range(12):
        a=ang(2*k); x,y=P(a,R); out+=f'<line x1="{C}" y1="{C}" x2="{x:.1f}" y2="{y:.1f}" stroke="#B9773A" stroke-opacity=".55" stroke-width="4"/>'
    return out

# D. Refined wheel (today's logo): 96 smooth wedges, a thin light rim
def wheel(bg='#0D1530', R=190, mono=None):
    if mono: return f'<circle cx="{C}" cy="{C}" r="{R}" fill="{mono}"/><path d="{wedge(ang(10.5),ang(13.5),0,R-34)}" fill="{bg}"/>'
    return smooth_pie(R)+f'<circle cx="{C}" cy="{C}" r="{R-4}" fill="none" stroke="#EAF1FF" stroke-opacity=".9" stroke-width="8"/>'

# E. One slice: a single pie slice, its filling the day's sky from dawn to dusk, with a golden crust along the arc
def one_slice(bg='#0D1530', mono=None, uid='e'):
    cx,cy,R=136,392,292; a0,a1=math.radians(6),math.radians(70)
    def at(t,r): return (cx+r*math.sin(t),cy-r*math.cos(t))
    d=lambda r: f'M{cx},{cy} L{at(a0,r)[0]:.1f},{at(a0,r)[1]:.1f} A{r},{r} 0 0 1 {at(a1,r)[0]:.1f},{at(a1,r)[1]:.1f} Z'
    if mono:
        return f'<path d="{d(R)}" fill="{mono}" stroke="{mono}" stroke-width="24" stroke-linejoin="round"/><path d="M{at(a0+.02,R-34)[0]:.1f},{at(a0+.02,R-34)[1]:.1f} A{R-34},{R-34} 0 0 1 {at(a1-.02,R-34)[0]:.1f},{at(a1-.02,R-34)[1]:.1f}" fill="none" stroke="{bg}" stroke-width="9" stroke-linecap="round"/>'
    out=f'<path d="{d(R)}" fill="#B9773A" stroke="#B9773A" stroke-width="24" stroke-linejoin="round"/>'
    n=48; Rf=R-30
    for j in range(n):
        t0=a0+(a1-a0)*j/n; t1=a0+(a1-a0)*(j+1)/n+.004
        q0,q1=at(t0,Rf),at(t1,Rf)
        out+=f'<path d="M{cx},{cy} L{q0[0]:.1f},{q0[1]:.1f} A{Rf},{Rf} 0 0 1 {q1[0]:.1f},{q1[1]:.1f} Z" fill="{sky(5+14*j/n)}"/>'
    c0,c1=at(a0,R-12),at(a1,R-12)
    out+=f'<path d="M{c0[0]:.1f},{c0[1]:.1f} A{R-12},{R-12} 0 0 1 {c1[0]:.1f},{c1[1]:.1f}" fill="none" stroke="#E3A857" stroke-width="26" stroke-linecap="round"/>'
    for k in range(1,9):
        t=a0+(a1-a0)*k/9; p,q=at(t,R-24),at(t,R)
        out+=f'<line x1="{p[0]:.1f}" y1="{p[1]:.1f}" x2="{q[0]:.1f}" y2="{q[1]:.1f}" stroke="#B9773A" stroke-width="4" stroke-linecap="round"/>'
    return out

CONCEPTS=[('A','Served slice',served,'The day as a pie of 12 slices, one served out with a white outline, like a zone you’ve added on the map. Says pie, time zones and picking in one shape.'),
          ('B','Pie and sun',pie_sun,'The day wrapped round a pie, with the sun just outside the rim, as on the app’s map.'),
          ('C','Crust',crust,'A real pie from above: a crimped golden crust round a sky-coloured filling. The most playful; the most literal.'),
          ('D','The wheel (today)',wheel,'Today’s logo, kept: the smooth sky wheel with a light rim. Safe, but doesn’t say “pie”.'),
          ('E','One slice',one_slice,'Just one slice: dawn to dusk in the filling, a golden crust along the edge. The friendliest, and the simplest at tiny sizes.')]

def tile(fn, bg='#0D1530', size=512, scale=1.0, radius=0.2237, mono=None, shape='squircle', inner_bg=None, **kw):
    k=fn.__name__
    inner=fn(bg=inner_bg or bg, mono=mono, **({'uid':kw.get('uid','e')} if k=='one_slice' else {}))
    s=scale; t=f'translate({256-256*s:.1f},{256-256*s:.1f}) scale({s})'
    if shape=='none': back=''
    elif shape=='circle': back=f'<circle cx="256" cy="256" r="256" fill="{bg}"/>'
    else: back=f'<rect width="512" height="512" rx="{512*radius:.1f}" fill="{bg}"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="{size}" height="{size}">{back}<g transform="{t}">{inner}</g></svg>'
