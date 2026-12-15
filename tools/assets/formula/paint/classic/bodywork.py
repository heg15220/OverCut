"""Formas y accesorios de las primeras generaciones.

Metros en el sistema local X-derecha, Y-hacia el morro, Z-altura. Las filas
conservan el orden del perfil de flanks para compartir el cierre, el radiador
y el tensado de las UV con el resto de la carrocería.
"""
from math import sqrt


def _ease(value):
    t = min(1., max(0., value))
    return t*t*(3.-2.*t)


def shape_cooling(d, side, rings, stations):
    """Perfila las dos aristas del conducto sobre la superficie de cada pontón.

    Cada terna define avance desde la cola, borde superior e inferior. Ambos
    bordes se miden desde el techo dentro del segmento portSpan. Mantener el
    primer y el último anillo de la caja evita costuras en el resto del casco.
    """
    from flanks import land, pod_section
    profile = d.form['portShape']
    left, right = [value*d.podY for value in d.form['sidePort'][:2]]
    first, last = d.form.get('portSpan', (11, 15))
    if not (10 <= first < last <= 16 and left < right and len(profile) > 1
            and profile[0][0] == 0 and profile[-1][0] == 1
            and all(a[0] < b[0] for a, b in zip(profile, profile[1:]))
            and all(0 <= top < bottom <= 1 for _, top, bottom in profile)):
        raise ValueError(f'{d.id}: portShape no es un perfil ordenado')

    # Los dos costados comparten estaciones. Introducir cada cambio de
    # tangente una sola vez, incluso en LOD 2, sin pregenerar un segundo casco.
    for k, _, _ in profile[1:-1]:
        target = left+k*(right-left)
        for index, (a, b) in enumerate(zip(stations, stations[1:])):
            if a[0]+.002 < target < b[0]-.002:
                f = (target-a[0])/(b[0]-a[0])
                station = tuple(u+(v-u)*f for u,v in zip(a,b))
                stations.insert(index+1, station)
                rings.insert(index+1, land(d, pod_section(d, side, station)))
                break

    for st, row in zip(stations, rings):
        if not left-.001 <= st[0] <= right+.001:
            continue
        t = min(1., max(0., (st[0]-left)/(right-left)))
        a,b = next((a,b) for a,b in zip(profile,profile[1:]) if a[0]<=t<=b[0])
        f = (t-a[0])/(b[0]-a[0])
        top, bottom = (u+f*(v-u) for u,v in zip(a[1:],b[1:]))
        initial = row[first:last+1]
        # Desplazar los puntos a lo largo de la superficie y no solo en altura.
        # Así el estrechamiento de la boca respeta la sección cóncava del piso.
        for j in range(last-first+1):
            u = top*(last-first)+(bottom-top)*j
            i = min(int(u), last-first-1)
            row[first+j] = tuple(x+(u-i)*(y-x) for x,y in zip(initial[i],initial[i+1]))


def modena_section(d, side, station):
    """El Lamborghini de Forghieri ensancha el pontón hacia el piso.

    El extremo trasero se cierra cerca de la salida de los colectores. La
    envolvente se estrecha al avanzar, con la boca en diagonal. En la mitad
    exterior, los carriles 10 a 16 siguen la silueta del radiador inclinado.
    """
    y, outer, lower, upper, _, inner, _ = station
    a, b = [v*d.podY for v in d.form['sidePort']]
    run = (y-a)/(b-a)
    # El recorte sube casi vertical en el primer tercio y baja formando
    # una curva amplia hacia el borde delantero del radiador.
    arch = sqrt(max(0., 1.-((run-.32)/.72)**2))
    out = max(_ease(-run/.18), _ease((run-1.)/.37))
    spring = .177 + .49*arch*(1.-out) + .49*out
    sweep = d.form['inletSweep']*_ease((y-.691)/(d.podY-.688))
    profile = [
        (.027, .048), (-.009, .524), (-.018, .932), (.031, .985),
        (.118, 1.), (.224, .986), (.333, .947), (.45, .885),
        (.525, .828), (.591, .761),
    ]
    for j in range(7):
        height = spring+(.076-spring)*j/6.
        u = .645+.354*(.693-height)/.62
        profile.append((u, height))
    profile.extend([(.887, .014), (.129, 0.)])
    return [(side*(inner+u*(outer-inner)), y-sweep*u**1.12 if u>0 else y,
             lower+v*(upper-lower)) for u, v in profile]


def _modena_radiator(d, skin):
    """Moldura vertical y travesaño entre las dos hileras del núcleo."""
    from flanks import pod_stations
    stations = pod_stations(d)
    for side in (-1, 1):
        a,b = d.form['sidePort']
        depth = d.form['portDepth']
        def core(t):
            y = d.podY*(a+(b-a)*t)
            p,q = next((p,q) for p,q in zip(stations,stations[1:]) if p[0]<=y<=q[0])
            r = (y-p[0])/(q[0]-p[0])
            st = tuple(u+(v-u)*r for u,v in zip(p,q))
            pts = modena_section(d,side,st)[10:17]
            return [(x+side*(.004-depth*(.67+.421*t)),y+.003,z) for x,y,z in pts]
        skin.hose('brushed',core(.441),.008,steps=8)
        if not d.lod:
            for index in (1,3,5):
                skin.hose('steel',[core(j/18.)[index] for j in range(1,18)],.0019,steps=5)


def _ligier_plumbing(d, part):
    """JS31. El lateral permanece abierto entre el radiador y la caja."""
    # La sección del pontón se mantiene alta en este tramo. Las dos líneas
    # de retorno discurren delante del colector, la superior con su abrazadera.
    for side in (-1, 1):
        for j, colour in enumerate(('brushed', 'blueSteel')):
            y0, x0, z0 = 1.074, .584 - j*.046, .159 + j*.059
            path = [(x0, y0, z0), (x0, .978, z0), (x0-.031, .902, z0-.018),
                    (x0-.158, .53, z0-.036), (.341, .39, z0-.014),
                    (.278, .319, z0+.04), (.192, .249, .213)]
            path = [(x*side, y, z) for x,y,z in path]
            part.hose(colour, path, .019 if not j else .016, steps=d.level(12, 8, 5))
            if not d.lod:
                part.rod('alloy', path[1], (side*x0, .996, z0), .024, steps=10)
                part.rod('matte', path[1], (side*x0, .965, z0-.003), .022, steps=10)
        part.box('graphite', (side*.238,.674,.229), (.137,.604,.207), .021)
        part.box('steel', (side*.302,.658,.294), (.022,.537,.062), .007)
        for k in range(4):
            y = .477 + .12*k
            path = [(.296,y,.279), (.34,y,.269), (.38,y-.024,.249),
                    (.399,y-.084,.208), (.387,y-.129,.172),
                    (.228+.021*k,.349,.144), (.144,.191,.21)]
            part.hose('burnt' if k%2 else 'brushed', [(side*x,b,z) for x,b,z in path],
                      .021, steps=d.level(10, 7, 5))
            if not d.lod:
                part.rod('alloy', (side*.31,y,.278), (side*.327,y,.272), .025, steps=10)
                for dy in (-.039, .039):
                    part.rod('steel', (side*.31,y+dy,.282), (side*.319,y+dy,.282), .005, steps=6)
        if not d.lod:
            for y,x in ((.464,.439),(.683,.536),(.901,.593)):
                part.rod('steel',(side*x,y,.117),(side*(x-.027),y,.329),.007,steps=8)
                part.box('graphite',(side*(x-.026),y,.319),(.076,.045,.025),.006)

def _rear_gills(d, part):
    """ER188. Cinco ranuras verticales detrás del dorsal, con el labio curvo."""
    from flanks import land, pod_section, pod_stations
    stations = pod_stations(d)
    for side in (-1,1):
        def wall(y, index, stand):
            a,b = next((a,b) for a,b in zip(stations,stations[1:]) if a[0]<=y<=b[0])
            ratio = (y-a[0])/(b[0]-a[0])
            station = tuple(u+(v-u)*ratio for u,v in zip(a,b))
            x,ty,z = land(d,pod_section(d,side,station))[index]
            return x+side*stand,ty,z
        for k in range(5):
            y = .619 + k*.069
            blade, hole = [], []
            for j in range(10, 17):
                h = .021 * min(1., (j-10)*.86, (16-j)*.86)
                a = y+.004*(j-13)
                nose = wall(a+.014,j,h+.001)
                blade.append([nose,wall(a+.04,j,h*.53+.001),wall(a+.059,j,.0009)])
                hole.append([wall(a,j,.001),wall(a+.012,j,.001),nose])
            part.grid('shadow',hole,flip=side>0)
            part.grid('pod',blade,flip=side>0)
            if not d.lod:
                part.hose('pod',[r[0] for r in blade],.0018,steps=6)


def _camera(d):
    """Pequeños equipos de televisión por encima de la toma, sin la T moderna."""
    p = d.part('Power unit • cowl')
    x = d.backY
    z = d.backbone
    if d.id == '1989-dallara-f189':
        p.box('cover',(0,x-.114,z+.015),(.064,.094,.069),.008)
        p.rod('visor',(0,x-.07,z+.026),(0,x-.058,z+.026),.019,steps=d.level(12,8,6))
    elif d.id == '1995-jordan-195':
        # La cápsula blanca de Barrichello en Spa va adelantada e inclinada.
        # La tapa superior tiene una junta oscura y un cable negro en la cola.
        def pt(y,h):
            return 0,x-.062+y*.907+h*.421,z+.056-y*.421+h*.907
        p.box('red',(0,x-.081,z+.004),(.048,.116,.085),.01)
        # El aro fija la cota superior en los tres niveles de detalle.
        p.rod('white',pt(-.066,0),pt(.065,0),.044,.039,steps=14)
        p.rod('graphite',pt(.064,0),pt(.072,0),.032,.028,steps=d.level(14,9,6))
        p.rod('visor',pt(.071,0),pt(.075,0),.022,steps=d.level(14,9,6))
        if not d.lod:
            for side in (-1,1):
                line = [(side*radius,*pt(y,0)[1:]) for y,radius in
                        ((-.065,.044),(-.035,.043),(.022,.041),(.063,.039))]
                p.hose('steel',line,.003,steps=6)
            p.hose('matte',[pt(-.061,0),pt(-.088,-.005),pt(-.091,-.029),
                            pt(-.066,-.061),(0,x-.127,z-.015)],.003,steps=6)


def build(d):
    if d.id in ('1989-dallara-f189','1995-jordan-195'):
        _camera(d)
    if d.lod == 2:
        return
    if d.form.get('deltaRoof'):
        _modena_radiator(d,d.part('Flanks • radiators'))
    elif d.id == '1988-ligier-js31':
        _ligier_plumbing(d,d.part('Transmission • exhaust'))
    elif d.id == '1988-eurobrun-er188':
        _rear_gills(d,d.part('Flanks • radiators'))
