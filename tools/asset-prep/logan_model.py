"""Build the original Balkan Bullet sedan and pack two WebGL 1 detail levels.

Run: python tools/asset-prep/logan_model.py
The game coordinate system is X across, Y up, Z forward.
"""
import base64
import json
import math
import struct
from pathlib import Path


UNITS = 2048
VERTEX = struct.Struct("<3h3b4B2h")
OUTPUT = Path(__file__).resolve().parents[2] / "app/js/logan-asset.js"
# Keep the wheel circles intact and narrow the sedan to its reference proportions.
WIDTH_SCALE = .905
LENGTH_SCALE = .95  # Also scales height and wheel radius.
SCALE = (WIDTH_SCALE, LENGTH_SCALE, LENGTH_SCALE)

PAINT = (1, (116, 121, 127))
GLASS = (2, (40, 54, 72))
TRIM = (0, (37, 43, 52))
GRILLE = (0, (24, 29, 34))
SLAT = (0, (81, 89, 98))
PLATE = (0, (187, 198, 208))
PLATE_EDGE = (0, (53, 78, 118))
LAMP = (5, (216, 226, 231))
TAIL = (6, (205, 26, 19))
REVERSE = (0, (184, 176, 172))
AMBER = (0, (201, 111, 34))
RUBBER = (3, (31, 33, 37))
ALLOY = (7, (166, 173, 180))
HUB = (7, (88, 98, 109))

WHEEL_RADIUS = .317
HUB_X = .761
AXLES = (-1.298, 1.356)
EXHAUST = (.411, .265, -2.171, .037)

# Station, half width, shoulder, centre of the hood or boot.
BODY = [
    (-2.15, .790, .838, .866), (-2.08, .867, .874, .895),
    (-1.88, .907, .889, .912), (-1.45, .920, .901, .927),
    (-1.05, .909, .901, .931), (-.70, .893, .889, .916),
    (.26, .889, .882, .909), (.78, .902, .863, .905),
    (1.36, .920, .811, .871), (1.73, .908, .784, .835),
    (1.99, .868, .754, .804), (2.15, .788, .717, .762),
]

# The cabin shares one surface. Glass, seals and paint occupy discrete faces.
# Station, sill half width and height, roof half width and height.
CABIN = [
    (-1.67, .686, .878, .565, .902),
    (-.86, .745, .883, .590, 1.381),
    (-.64, .754, .881, .617, 1.426),
    (-.18, .759, .876, .638, 1.435),
    (-.096, .760, .875, .639, 1.434),
    (.24, .756, .872, .633, 1.426),
    (.54, .749, .873, .610, 1.389),
    (1.10, .709, .852, .577, .894),
]
ROOF_CROWN = .018


def sub(a, b):
    return tuple(x-y for x, y in zip(a, b))


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def unit(vector):
    length = math.sqrt(dot(vector, vector))
    if length <= 0:
        raise ValueError("Degenerate surface")
    return tuple(x/length for x in vector)


def lerp(a, b, t):
    return tuple(x+(y-x)*t for x, y in zip(a, b))


class Mesh:
    def __init__(self):
        self.vertices = bytearray()
        self.indices = bytearray()
        self.seen = {}

    def face(self, points, material, outward, axle=(0, 0), normals=None):
        facing = cross(sub(points[1], points[0]), sub(points[2], points[0]))
        if dot(facing, outward) < 0:
            points = points[::-1]
            normals = normals[::-1] if normals is not None else None
            facing = tuple(-n for n in facing)
        normals = normals if normals is not None else [unit(facing)]*len(points)
        kind, color = material
        indices = []
        for point, normal in zip(points, normals):
            normal = unit(tuple(n/scale for n,scale in zip(normal,SCALE)))
            packed = VERTEX.pack(
                *(round(p*scale*UNITS) for p,scale in zip(point,SCALE)),
                *(round(n*127) for n in normal), *color, kind,
                *(round(p*LENGTH_SCALE*UNITS) for p in axle),
            )
            if packed not in self.seen:
                self.seen[packed] = len(self.seen)
                self.vertices.extend(packed)
            indices.append(self.seen[packed])
        for i in range(1, len(indices)-1):
            self.indices.extend(struct.pack("<3H", indices[0], indices[i], indices[i+1]))

    def packed(self):
        return [base64.b64encode(data).decode("ascii") for data in (self.vertices, self.indices)]


def body_dimensions(z):
    first, last = next((a,b) for a,b in zip(BODY, BODY[1:]) if a[0] <= z <= b[0])
    return lerp(first[1:], last[1:], (z-first[0])/(last[0]-first[0]))


def body_ring(z):
    width, shoulder, deck = body_dimensions(z)
    distance = min(abs(z-axle) for axle in AXLES)
    arch = .373
    sill = .231
    if distance < arch:
        sill = max(sill, WHEEL_RADIUS + math.sqrt(arch**2-distance**2)
                   - .100*(distance/arch)**10)
    side = [
        (-width+.053, sill, z),
        (-width, sill+(shoulder-sill)*.34, z),
        (-width+.014, shoulder-.044, z),
        (-width+.092, shoulder, z),
        (0, deck, z),
    ]
    return side+[(-x,y,z) for x,y,z in side[-2::-1]]


def build_body(mesh, near):
    # Extra cross sections form actual arches instead of covering the wheels.
    arc_steps = 16 if near else 10
    stations = {profile[0] for profile in BODY}
    for axle in AXLES:
        stations.update(round(axle+.373*math.cos(math.pi*i/arc_steps),6)
                        for i in range(arc_steps+1))
        stations.update((axle-.396, axle+.396))
    rings = list(map(body_ring, sorted(stations)))
    normals = []
    for i, ring in enumerate(rings):
        before, after = rings[max(i-1,0)], rings[min(i+1,len(rings)-1)]
        row = []
        for j in range(len(ring)):
            across = sub(ring[min(j+1,len(ring)-1)],ring[max(j-1,0)])
            along = sub(after[j],before[j])
            row.append(unit(cross(along,across)))
        normals.append(row)
    for i, (a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(len(a)-1):
            mesh.face([a[j],b[j],b[j+1],a[j+1]], PAINT, normals[i][j],
                      normals=[normals[i][j],normals[i+1][j],normals[i+1][j+1],normals[i][j+1]])
        mesh.face([a[0],a[-1],b[-1],b[0]], TRIM, (0,-1,0))
    for sign, ring in ((-1,rings[0]),(1,rings[-1])):
        center = (0, .52, ring[0][2])
        for a,b in zip(ring,ring[1:]+ring[:1]):
            mesh.face([center,a,b], PAINT, (0,0,sign))


def cabin_ring(section):
    z, base_x, base_y, roof_x, roof_y = section
    base, roof = (-base_x, base_y, z), (-roof_x, roof_y, z)
    side = [base, lerp(base,roof,.21), lerp(base,roof,.84), roof]
    return side+[(0, roof_y+ROOF_CROWN, z)]+[(-x,y,z) for x,y,z in reversed(side)]


def build_cabin(mesh):
    rings = []
    band = []
    for i, (a,b) in enumerate(zip(CABIN,CABIN[1:])):
        if not rings:
            rings.append(cabin_ring(a))
        if i in (0, len(CABIN)-2):
            for t, material in ((.14,PAINT),(.20,TRIM),(.85,GLASS),(.91,TRIM),(1,PAINT)):
                rings.append(cabin_ring(lerp(a,b,t)))
                band.append((material,None))
        else:
            rings.append(cabin_ring(b))
            band.append((PAINT,TRIM if i==3 else GLASS))
    for i, (a,b) in enumerate(zip(rings,rings[1:])):
        end_material, side_material = band[i]
        for j in range(8):
            material = (side_material or PAINT) if j in (1,6) else end_material if j in (3,4) else PAINT
            # The left and right rails are mirrored, including their window points.
            outward = (-1,.18,0) if j<3 else (1,.18,0) if j>4 else (0,1,0)
            mesh.face([a[j], b[j], b[j+1], a[j+1]], material, outward)
    for sign, ring in ((-1,rings[0]),(1,rings[-1])):
        center = (0,min(point[1] for point in ring)-.007,ring[0][2])
        for a,b in zip(ring,ring[1:]):
            mesh.face([center,a,b],PAINT,(0,0,sign))


def side_trim(mesh, side, near):
    def body_point(y, z, offset):
        flank = body_ring(z)[:4]
        a,b = next((a,b) for a,b in zip(flank,flank[1:]) if a[1] <= y <= b[1])
        x = lerp(a,b,(y-a[1])/(b[1]-a[1]))[0]
        return (side*(-x+offset),y,z)

    def strip(first, last, y, height, material):
        # Sample each station on the shell to follow its taper.
        stations = [first, first+.027, (first+last)/2, last-.027, last]
        rows = []
        for i,z in enumerate(stations):
            half = height*(.24 if i in (0,4) else .5)
            rows.append([body_point(y-half,z,.014),body_point(y+half,z,.014)])
        for a,b in zip(rows,rows[1:]):
            mesh.face([a[0],b[0],b[1],a[1]],material,(side,0,0))

    strip(-.74,-.13,.550,.045,TRIM)
    strip(-.09,.86,.550,.045,TRIM)
    if near:
        strip(-.66,-.53,.780,.033,TRIM)
        strip(.12,.25,.782,.033,TRIM)

    # A short mount joins the mirror cap to the A-pillar.
    def mirror_ring(x, y, z, width, height):
        return [(side*x,y+v*height,z+u*width) for u,v in
                [(-.72,-1),(.67,-1),(1,-.38),(1,.42),
                 (.70,1),(-.70,1),(-1,.37),(-1,-.39)]]
    rings = [mirror_ring(.727,.998,.449,.042,.024),
             mirror_ring(.802,1.016,.456,.063,.029),
             mirror_ring(.833,1.022,.461,.107,.049),
             mirror_ring(.928,1.020,.457,.093,.042),
             mirror_ring(.955,1.019,.455,.060,.029)]
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(len(a)):
            k = (j+1)%len(a)
            outward = (0,(a[j][1]+a[k][1])*.5-1.02,(a[j][2]+a[k][2])*.5-.456)
            mesh.face([a[j],b[j],b[k],a[k]],TRIM if i==0 else PAINT,outward)
    mesh.face(rings[-1],PAINT,(side,0,0))


def end_panel(mesh, side, depth, outline, material):
    mesh.face([(x,y,side*(2.15+depth)) for x,y in outline], material, (0,0,side))


def rect(left, right, bottom, top):
    return [(left,bottom),(right,bottom),(right,top),(left,top)]


def fascia(mesh, near):
    # All geometry on the fascia extends outward from a planar body cap.
    # Details sit on separate planes with clearance from the trim beneath.
    end_panel(mesh, 1, .009, [(-.738,.468),(.738,.468),(.761,.534),(-.761,.534)], TRIM)
    end_panel(mesh, -1, .009, rect(-.746,.746,.475,.553), TRIM)
    end_panel(mesh, 1, .012, [(-.374,.565),(.374,.565),(.440,.696),(-.440,.696)], GRILLE)
    end_panel(mesh, 1, .012, [(-.396,.282),(.396,.282),(.466,.357),(-.466,.357)], GRILLE)
    if near:
        for y, edge in ((.602,.378),(.639,.394),(.674,.413)):
            end_panel(mesh, 1, .019, rect(-edge,edge,y,y+.009), SLAT)
    for side in (-1,1):
        def lamp(end, depth, outline, material):
            end_panel(mesh,end,depth,[(side*x,y) for x,y in outline],material)
        lamp(1,.011,[(.421,.555),(.753,.559),(.774,.614),(.716,.707),(.469,.721)],TRIM)
        lamp(1,.020,[(.448,.571),(.727,.573),(.754,.618),(.730,.685),(.481,.702)],LAMP)
        if near:
            lamp(1,.028,rect(.712,.736,.605,.650),AMBER)
            lamp(1,.028,[(.482,.582),(.703,.583),(.716,.600),(.490,.600)],SLAT)
        lamp(-1,.011,[(.558,.563),(.759,.563),(.779,.626),(.752,.776),(.698,.828),(.587,.827)],TRIM)
        lamp(-1,.020,[(.580,.579),(.743,.579),(.760,.629),(.731,.772),(.690,.809),(.601,.808)],TAIL)
        if near:
            lamp(-1,.028,[(.594,.620),(.742,.620),(.747,.644),(.596,.644)],REVERSE)
            lamp(-1,.028,[(.601,.665),(.746,.665),(.740,.686),(.603,.686)],AMBER)
    for side,y in ((1,.435),(-1,.398)):
        end_panel(mesh,side,.010,rect(-.256,.256,y-.052,y+.052),GRILLE)
        end_panel(mesh,side,.023,rect(-.233,.233,y-.040,y+.040),PLATE)
        if near:
            edge = -.231*side
            inner = edge+.037*side
            end_panel(mesh,side,.029,rect(min(edge,inner),max(edge,inner),y-.037,y+.037),PLATE_EDGE)


def wheel(mesh, side, z, slices):
    axle = (WHEEL_RADIUS,z)
    profile = [(.641,.246),(.640,.290),(.659,.310),(.681,.317),
               (.828,.317),(.852,.308),(.866,.293),(.869,.236)]
    angles = [math.tau*i/slices for i in range(slices)]

    def ring(x, radius):
        return [(side*x, WHEEL_RADIUS+radius*math.cos(a), z+radius*math.sin(a)) for a in angles]

    for (x,r), (outer,r2) in zip(profile,profile[1:]):
        a,b = ring(x,r),ring(outer,r2)
        dx, dr = outer-x,r2-r
        ns=[unit((-side*dr,dx*math.cos(t),dx*math.sin(t))) for t in angles]
        for i in range(slices):
            j=(i+1)%slices
            mesh.face([a[i],b[i],b[j],a[j]], RUBBER, ns[i], axle, [ns[i],ns[i],ns[j],ns[j]])
    for inner, rim, material in ((ring(.641,.246),None,RUBBER),
                                 (ring(.874,.192),ring(.869,.236),ALLOY),
                                 (ring(.857,.058),ring(.874,.192),HUB),
                                 (ring(.879,.058),None,ALLOY)):
        outward = (-side,0,0) if material==RUBBER else (side,0,0)
        center = (inner[0][0],WHEEL_RADIUS,z)
        for i in range(slices):
            j=(i+1)%slices
            points = [center,inner[i],inner[j]] if rim is None else [inner[i],rim[i],rim[j],inner[j]]
            face_material = ALLOY if material==HUB and i%2==0 else material
            mesh.face(points,face_material,outward,axle)
    # Continuous step around protruding centre cap.
    a,b=ring(.857,.058),ring(.879,.058)
    for i in range(slices):
        j=(i+1)%slices
        mesh.face([a[i],b[i],b[j],a[j]], ALLOY, (0,math.cos(angles[i]),math.sin(angles[i])), axle)


def exhaust(mesh):
    x,y,z,radius=EXHAUST
    # Alloy lip and dark bore sit inside the rear bumper silhouette.
    for i in range(12):
        def point(r, depth, step):
            angle=math.tau*step/12
            return (x+r*math.cos(angle),y+r*math.sin(angle),z+depth)
        mesh.face([point(r,.0,k) for r,k in ((radius+.011,i),(radius,i),(radius,i+1),(radius+.011,i+1))],
                  SLAT,(0,0,-1))
        mesh.face([(x,y,z+.012),point(radius,0,i),point(radius,0,i+1)],GRILLE,(0,0,-1))


def bake(near):
    mesh = Mesh()
    build_body(mesh, near)
    build_cabin(mesh)
    fascia(mesh, near)
    for side in (-1,1):
        side_trim(mesh, side, near)
        for z in AXLES:
            wheel(mesh,side,z,20 if near else 12)
    exhaust(mesh)
    print(f"{len(mesh.seen)} vertices, {len(mesh.indices)//6} triangles")
    return mesh.packed()


if __name__ == "__main__":
    spec = dict(height=(max(section[-1] for section in CABIN)+ROOF_CROWN)*LENGTH_SCALE,
                wheelRadius=WHEEL_RADIUS*LENGTH_SCALE, rearWheelX=HUB_X*WIDTH_SCALE,
                rearWheelZ=AXLES[0]*LENGTH_SCALE,
                exhaust=[x*scale for x,scale in zip(EXHAUST,(*SCALE,WIDTH_SCALE))])
    output = "// Generated by tools/asset-prep/logan_model.py.\n"
    output += "BSR.loganSpec=" + json.dumps(spec, separators=(",",":")) + ";\n"
    output += "BSR.loganArt=" + json.dumps([bake(True),bake(False)], separators=(",",":")) + ";\n"
    OUTPUT.write_text(output,encoding="utf-8")
