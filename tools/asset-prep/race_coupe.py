"""Original GT coupe parts in Blender coordinates: X across, Y forward, Z up."""
import math

import bpy


FRONT_AXLE, REAR_AXLE, HUB_HEIGHT, HUB_X = 1.267, -1.241, .322, .865
TIRE_RADIUS, TIRE_WIDTH = .322, .255


def build(collection, mesh, box, material):
    rubber = material("Slick tire", (.061, .065, .072))
    alloy = material("Machined alloy", (.53, .58, .63))
    brake = material("Brake disc", (.22, .24, .26))
    carbon = material("Carbon splitter and diffuser", (.115, .127, .138))
    black = material("Radiator duct and lamp housing", (.045, .050, .058))
    enamel = material("GT team paint", (.48, .51, .54))
    glass = material("Tinted safety glass", (.12, .17, .22))
    white = material("White headlamp signature", (.89, .93, 1))
    red = material("Red tail lamp signature", (.92, .076, .028))
    silver = material("Brushed exhaust and lamp reflectors", (.51, .55, .58))
    parts = {kind: [] for kind in (0, 1, 2, 3, 5, 6, 7)}

    def surface(kind, name, verts, faces, mat, smooth=()):
        obj = mesh(name, verts, faces, collection, mat)
        for i in smooth:
            obj.data.polygons[i].use_smooth = True
        parts[kind].append(obj)
        return obj

    def block(kind, name, position, dimensions, mat, bevel=0):
        obj = box(name, position, dimensions, collection, mat, bevel=bevel)
        parts[kind].append(obj)
        return obj

    def loft(kind, name, rings, mat, faces_at_ends=True, smooth=False):
        size = len(rings[0])
        faces = [(r*size+i, r*size+(i+1)%size, (r+1)*size+(i+1)%size, (r+1)*size+i)
                 for r in range(len(rings)-1) for i in range(size)]
        if faces_at_ends:
            faces.extend((tuple(reversed(range(size))), tuple(range((len(rings)-1)*size, len(rings)*size))))
        return surface(kind, name, [v for ring in rings for v in ring], faces, mat,
                       range((len(rings)-1)*size) if smooth else ())

    def span(kind, name, left, right, outline, mat):
        area = sum(y1*z2-y2*z1 for (y1,z1),(y2,z2) in zip(outline, outline[1:] + outline[:1]))
        if area < 0:
            outline = outline[::-1]
        return loft(kind, name, [[(x,y,z) for y,z in outline] for x in (left,right)], mat)

    # Each cross section progresses from left sill, over the hood, to right sill.
    # Extra sections around each axle carve actual wheel openings into the body.
    body_profile = [
        (-2.223, .890, .707, .756), (-2.150, .961, .748, .773),
        (-1.88, 1.038, .755, .824), (-1.45, 1.048, .762, .847),
        (-1.05, 1.033, .750, .846), (-.70, .987, .737, .829),
        (-.32, .967, .720, .806), (.28, .961, .716, .790),
        (.61, .999, .708, .785), (.95, 1.034, .700, .770),
        (1.29, 1.041, .681, .741), (1.68, 1.013, .655, .707),
        (2.03, .977, .607, .680), (2.171, .934, .593, .657),
        (2.215, .900, .577, .631),
    ]

    def body_section(y):
        for a, b in zip(body_profile, body_profile[1:]):
            if a[0] <= y <= b[0]:
                t = (y-a[0])/(b[0]-a[0])
                w, shoulder, top = (u+(v-u)*t for u,v in zip(a[1:], b[1:]))
                break
        offset = min(abs(y-REAR_AXLE), abs(y-FRONT_AXLE))
        sill = .185
        if offset < .365:
            sill = HUB_HEIGHT + (.365**2-offset**2)**.5
        side_points = [(w-.055, sill), (w, max(sill+.018, shoulder-.117)),
                       (w-.028, max(sill+.040, shoulder)), (w-.148, top-.022)]
        return [(-x, y, z) for x,z in side_points] + [(0, y, top)] + \
            [(x, y, z) for x,z in reversed(side_points)]

    stations = {profile[0] for profile in body_profile}
    for axle in (REAR_AXLE, FRONT_AXLE):
        stations.update(axle + .365*math.cos(math.pi*i/14) for i in range(15))
    loft(1, "Wide-body shell with cut wheel arches", [body_section(y) for y in sorted(stations)], enamel, smooth=True)

    # Low greenhouse. Glass is inset between the roof, beltline, and painted pillars.
    cabin = [
        (-1.57, .660, .816, .557, .834, .18, .19),
        (-1.31, .669, .825, .548, .934, .11, .26),
        (-.66, .692, .826, .525, 1.183, .092, .86),
        (-.48, .704, .813, .540, 1.233, .078, .93),
        (-.421, .705, .811, .540, 1.236, .078, .93),
        (.04, .707, .798, .536, 1.242, .068, .93),
        (.29, .707, .787, .512, 1.216, .058, .92),
        (.705, .709, .775, .580, .939, .09, .40),
        (.91, .710, .769, .614, .802, .18, .19),
    ]
    cabin_verts, body_faces, window_faces = [], [], []
    for y, base_x, base_z, top_x, top_z, pane_low, pane_high in cabin:
        def edge(t):
            return (base_x + (top_x-base_x)*t, base_z + (top_z-.012-base_z)*t)
        side_points = [edge(t) for t in (0,pane_low,pane_high,1)] + [(top_x*.89,top_z)]
        cabin_verts.extend([(-x,y,z) for x,z in side_points] + [(0,y,top_z+.014)] +
                           [(x,y,z) for x,z in reversed(side_points)])
    for i in range(len(cabin)-1):
        for j in range(10):
            face = (i*11+j, i*11+j+1, (i+1)*11+j+1, (i+1)*11+j)
            windshield_or_hatch = i in (0,1,6,7) and j in (4,5)
            side_window = i != 3 and j in (1,8)
            if windshield_or_hatch or side_window:
                window_faces.append(face)
            else:
                body_faces.append(face)
    surface(1, "Painted roof, pillars and hatch frame", cabin_verts, body_faces, enamel)
    surface(2, "Windshield, rear screen and side glass", cabin_verts, window_faces, glass)

    def fascia(kind, name, outline, mat, side=1):
        points = [(x*side, y, z) for x,y,z in outline]
        if side < 0:
            points.reverse()
        return surface(kind, name, points, [tuple(range(len(points)))], mat)

    def band(y, left, right, bottom, top):
        return [(left, y, bottom), (right, y, bottom), (right, y, top), (left, y, top)]

    def end_panel(kind, name, verts, mat, front=True, side=1):
        return fascia(kind, name, verts[::-1] if front else verts, mat, side)

    for side in (-1, 1):
        end_panel(0, "Headlamp inset", [
            (.464,2.230,.482),(.813,2.230,.491),(.865,2.230,.523),
            (.865,2.230,.582),(.808,2.230,.601),(.505,2.230,.582)
        ], black, side=side)
        end_panel(5, "Headlamp white light bar", [
            (.506,2.239,.542),(.812,2.239,.552),(.847,2.239,.552),
            (.849,2.239,.570),(.807,2.239,.580),(.518,2.239,.569)
        ], white, side=side)
        end_panel(0, "Front inner projector", band(2.239,.551,.623,.508,.530), silver, side=side)
        end_panel(0, "Front outer projector", band(2.239,.642,.779,.508,.530), silver, side=side)
        end_panel(0, "Front brake cooling intake", [
            (.548,2.224,.246),(.799,2.224,.247),(.871,2.217,.313),
            (.833,2.225,.435),(.554,2.225,.399)
        ], black, side=side)
        for z in (.304,.342):
            end_panel(0, "Brake intake louvre", band(2.228,.572,.804,z,z+.010), carbon, side=side)
        end_panel(0, "Recessed tail lamp housing", [
            (.427,-2.230,.554),(.797,-2.230,.554),(.887,-2.222,.591),
            (.873,-2.229,.676),(.807,-2.232,.708),(.427,-2.230,.711)
        ], black, front=False, side=side)
        end_panel(6, "Horizontal red tail lamp", [
            (.447,-2.237,.641),(.797,-2.237,.641),(.863,-2.234,.616),
            (.861,-2.234,.658),(.800,-2.237,.675),(.447,-2.237,.675)
        ], red, front=False, side=side)
        end_panel(0, "Clear reverse-lamp segment", band(-2.237,.469,.600,.590,.608), silver, front=False, side=side)
        end_panel(0, "Rear bumper vent", band(-2.227,.608,.819,.338,.481), black, front=False, side=side)
        for z in (.380,.422):
            end_panel(0, "Rear vent louvre", band(-2.231,.632,.797,z,z+.012), carbon, front=False, side=side)
        block(0, "Flat rocker extension", (side*.932,-.005,.217), (.134,1.64,.077), carbon, .026)
        mirror_stem = block(0, "Side mirror mount", (side*.762,.496,.915), (.206,.077,.050), carbon, .013)
        mirror_stem.rotation_euler.y = side*.16
        block(1, "Side mirror cap", (side*.886,.472,.948), (.207,.236,.123), enamel, .042)
        block(0, "Side mirror glass", (side*.893,.358,.948), (.136,.020,.071), silver, .012)

    end_panel(0, "Main radiator grille", [
        (-.519,2.222,.255),(.519,2.222,.255),(.427,2.227,.458),(-.427,2.227,.458)
    ], black)
    for z in (.302,.351,.399):
        end_panel(0, "Radiator grille slat", band(2.231,-.43,.43,z,z+.010), carbon)
    block(0, "Front splitter", (0,2.073,.164), (1.892,.323,.064), carbon, .029)
    block(0, "Rear undertray", (0,-2.065,.169), (1.45,.359,.067), carbon, .022)
    end_panel(0, "Rear diffuser", [
        (-.659,-2.230,.182),(.659,-2.230,.182),(.587,-2.231,.337),(-.587,-2.231,.337)
    ], carbon, front=False)
    for x in (-.47,-.28,.28,.47):
        vane = block(0, "Rear diffuser vane", (x,-2.151,.214), (.032,.22,.115), carbon, .009)
        vane.rotation_euler.x = -.21
    block(0, "Rear number plate surround", (0,-2.230,.484), (.418,.028,.125), black, .014)
    block(0, "Rear number plate", (0,-2.248,.485), (.329,.010,.079), silver, .008)
    block(0, "Front badge", (0,2.222,.566), (.067,.013,.044), silver, .009)

    def annulus(kind, name, origin, profile, axis, mat, slices=24, close=False, smooth=False):
        x,y,z = origin
        rings = []
        for offset, radius in profile:
            ring = []
            for i in range(slices):
                angle = math.tau*i/slices
                u, v = radius*math.cos(angle), radius*math.sin(angle)
                ring.append((x+offset,y+u,z+v) if axis == 'x' else (x+u,y+offset,z-v))
            rings.append(ring)
        if close:
            rings.append(rings[0])
        return loft(kind, name, rings, mat, False, smooth)

    for side in (-1,1):
        annulus(0, "Rolled titanium exhaust tip", (side*.700,-2.206,.225),
                [(.04,.053),(-.035,.061),(-.052,.059),(-.053,.040),(.013,.040)],
                'y', silver, slices=16)
        annulus(0, "Exhaust bore", (side*.700,-2.206,.225),
                [(-.013,.041),(.043,.041),(.043,.001)], 'y', black, slices=16)

    # The profile is a tapered airfoil attached by two deck-mounted uprights.
    wing_profile = [(-1.982,1.127),(-2.013,1.108),(-2.115,1.092),
                    (-2.264,1.106),(-2.265,1.122),(-2.112,1.143),(-2.008,1.141)]
    span(0, "Single-element GT rear wing", -.924, .924, wing_profile, carbon)
    for side in (-1,1):
        mount = [(-1.946,.806),(-1.811,.821),(-1.899,.969),(-2.037,1.116),(-2.126,1.107),(-1.975,.955)]
        x = side*.594
        span(0, "Sculpted wing upright", x-.028, x+.028, mount, carbon)
        block(0, "Wing deck mounting foot", (x,-1.876,.823), (.135,.218,.048), carbon, .012)
        plate = [(-1.963,1.157),(-2.089,1.170),(-2.289,1.156),
                 (-2.292,1.060),(-2.229,1.043),(-1.997,1.068)]
        x = side*.935
        span(0, "Rear wing end plate", x-.012, x+.012, plate, carbon)

    for z in (REAR_AXLE, FRONT_AXLE):
        for side in (-1,1):
            origin = (side*HUB_X,z,HUB_HEIGHT)
            offsets = [(-TIRE_WIDTH/2,.233),(-.118,.286),(-.095,.313),(-.071,TIRE_RADIUS),
                       (.071,TIRE_RADIUS),(.105,.312),(.122,.286),(TIRE_WIDTH/2,.232)]
            annulus(3, "Rounded slick tire", origin, sorted((side*x,r) for x,r in offsets),
                    'x', rubber, slices=20, close=True, smooth=True)
            annulus(7, "Machined outer wheel rim", origin, sorted((side*x,r) for x,r in
                    [(.044,.213),(.116,.213),(.133,.223),(.129,.237)]),
                    'x', alloy, slices=20, close=True, smooth=True)
            annulus(3, "Inset brake rotor", origin, sorted((side*x,r) for x,r in
                    [(.049,.002),(.049,.185),(.067,.185)]), 'x', brake, slices=16, close=True)
            annulus(7, "Wheel center hub", origin, sorted((side*x,r) for x,r in
                    [(.093,.002),(.093,.070),(.133,.070),(.142,.003)]),
                    'x', alloy, slices=14, close=True)
            for i in range(5):
                angle = i*math.tau/5
                for branch in (-1,1):
                    profile = [(.051,-.017),(.105,branch*.008-.014),
                               (.222,branch*.056-.014),(.226,branch*.056+.013),
                               (.114,branch*.020+.012),(.053,.014)]
                    outline = [(z+r*math.cos(angle)-t*math.sin(angle),
                                HUB_HEIGHT+r*math.sin(angle)+t*math.cos(angle)) for r,t in profile]
                    left, right = sorted([side*.100,side*.132])
                    span(7, "Split alloy wheel spoke", origin[0]+left, origin[0]+right, outline, alloy)

    return parts
