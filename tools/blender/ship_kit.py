"""造船工具：用截面、管狀物與裝甲板拼出船體。

座標一律採用遊戲座標（x 右、y 上、z 前），寫入 Blender 時才轉換。
每艘船會建兩次：一次是完整細節，一次是遠距離用的簡化版（省略裝甲板與小零件）。
"""
import math
import random
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Vector

HULL, GLOW, WINDOW = 0, 1, 2  # 材質編號：船體、引擎與砲口發光、舷窗
RING_TINT = (0.3, 0.12, 0.06)  # 噴嘴邊緣被高溫燒過的顏色
LAMP_TINT = (1.0, 0.7, 0.4)


def to_blender(point):
    return Vector((point[0], -point[2], point[1]))


def section(z, width, top, bottom, top_width=0.55, bottom_width=0.55, chamfer=0.25, x=0.0, y=0.0):
    """八邊形截面。width 是半寬；top_width、bottom_width 是上下平面佔半寬的比例。"""
    outline = (
        (width * top_width, top),
        (width, top * chamfer),
        (width, -bottom * chamfer),
        (width * bottom_width, -bottom),
        (-width * bottom_width, -bottom),
        (-width, -bottom * chamfer),
        (-width, top * chamfer),
        (-width * top_width, top),
    )
    return [Vector((x + px, y + py, z)) for px, py in outline]


def deck_height(sections, z):
    """某個 z 位置的甲板高度，用來把砲塔放在船體表面上。"""
    for front, back in zip(sections, sections[1:]):
        z0, z1 = front[0].z, back[0].z
        if min(z0, z1) <= z <= max(z0, z1):
            return front[0].y + (back[0].y - front[0].y) * (z - z0) / (z1 - z0)
    raise ValueError(f'z={z} 不在船體範圍內')


def average(points):
    return sum(points, Vector()) / len(points)


class Ship:
    def __init__(self, seed, detailed):
        self.detailed = detailed
        self.random = random.Random(seed)
        self.mesh = bmesh.new()
        self.tint_layer = self.mesh.loops.layers.float_color.new('tint')
        self.part_layer = self.mesh.faces.layers.int.new('part')
        self.parts = [('hull', Vector())]  # 砲塔會成為獨立零件，遊戲裡才能各自轉動
        self.current_part = 0
        self.marks = []  # 引擎、燈號、主砲的位置，遊戲會在這些點加上光效

    # ---------- 零件與掛點 ----------
    @contextmanager
    def part(self, name, pivot):
        self.parts.append((name, Vector(pivot)))
        self.current_part = len(self.parts) - 1
        yield
        self.current_part = 0

    def mark(self, kind, position, size):
        self.marks.append((kind, Vector(position), size))

    def sides(self, build):
        """左右對稱：build 會各用 1 和 -1 呼叫一次。"""
        build(1)
        build(-1)

    # ---------- 基本面 ----------
    def polygon(self, points, inside, tint, material=HULL, rough=0.5):
        """加入一個面，並依 inside（船體內側的一點）決定朝外的方向。"""
        normal = Vector()
        for i, point in enumerate(points):
            normal += (point - points[0]).cross(points[(i + 1) % len(points)] - points[0])
        if normal.length < 1e-7:
            return
        if normal.dot(average(points) - inside) < 0:
            points = list(reversed(points))
        face = self.mesh.faces.new([self.mesh.verts.new(to_blender(p)) for p in points])
        face.material_index = material
        face[self.part_layer] = self.current_part
        for loop in face.loops:
            loop[self.tint_layer] = (*tint, rough)

    def block(self, base, top, tint, material=HULL, rough=0.5, closed=True):
        """底面與頂面之間的柱體。"""
        center = average(base + top)
        self.polygon(top, center, tint, material, rough)
        if closed:
            self.polygon(base, center, tint, material, rough)
        for i in range(len(base)):
            j = (i + 1) % len(base)
            self.polygon([base[i], base[j], top[j], top[i]], center, tint, material, rough)

    def box(self, center, size, tint, material=HULL, rough=0.5, taper=1.0):
        center = Vector(center)
        half = Vector(size) / 2
        corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        base = [center + Vector((a * half.x, -half.y, b * half.z)) for a, b in corners]
        top = [center + Vector((a * half.x * taper, half.y, b * half.z * taper)) for a, b in corners]
        self.block(base, top, tint, material, rough)

    # ---------- 船體 ----------
    def loft(self, sections, tint, material=HULL, rough=0.5, plates=None):
        """把一連串截面接成船體。plates 有給的話，表面再鋪上裝甲板。"""
        count = len(sections[0])
        for front, back in zip(sections, sections[1:]):
            inside = average(front + back)
            for i in range(count):
                j = (i + 1) % count
                corners = [front[i], front[j], back[j], back[i]]
                self.polygon(corners, inside, tint, material, rough)
                if plates and self.detailed:
                    self.armor(corners, inside, tint, rough, **plates)
        self.polygon(sections[0], average(sections[1]), tint, material, rough)
        self.polygon(sections[-1], average(sections[-2]), tint, material, rough)

    def armor(self, corners, inside, tint, rough, size, length=1.7, gap=0.035, height=0.05,
              skip=0.12, accent=0.0, accent_tint=(1, 0, 0), greeble=0.0):
        """在四邊形表面鋪滿大小不一的裝甲板；板與板的縫隙就是看得到的接縫。"""
        a, b, c, d = corners
        normal = (b - a).cross(d - a) + (c - b).cross(d - c)
        if normal.length < 1e-6:
            return
        normal.normalize()
        if normal.dot(average(corners) - inside) < 0:
            normal = -normal
        across = ((b - a).length + (c - d).length) / 2
        along = ((d - a).length + (c - b).length) / 2
        columns = max(1, round(across / size))
        rows = max(1, round(along / (size * length)))
        gap_u = gap * size / max(across, 1e-6)
        gap_v = gap * size / max(along, 1e-6)
        rng = self.random
        used = set()

        def at(u, v):
            return a.lerp(b, u).lerp(d.lerp(c, u), v)

        for col in range(columns):
            for row in range(rows):
                if (col, row) in used:
                    continue
                wide = 2 if col + 1 < columns and (col + 1, row) not in used and rng.random() < 0.3 else 1
                tall = 2 if row + 1 < rows and rng.random() < 0.35 else 1
                used.update((col + i, row + j) for i in range(wide) for j in range(tall))
                if rng.random() < skip:
                    continue
                u0, u1 = col / columns + gap_u, min(1, (col + wide) / columns) - gap_u
                v0, v1 = row / rows + gap_v, min(1, (row + tall) / rows) - gap_v
                if u1 <= u0 or v1 <= v0:
                    continue
                lift = normal * height * size * rng.choice((0.6, 1, 1, 1.6))
                shade = rng.uniform(0.82, 1.14)
                plate_tint = tuple(min(1, value * shade) for value in tint)
                if rng.random() < accent:
                    plate_tint = accent_tint
                base = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
                middle = average(base)
                top = [point.lerp(middle, 0.03) + lift for point in base]
                self.block(base, top, plate_tint, rough=rough * rng.uniform(0.8, 1.2), closed=False)
                if rng.random() < greeble:
                    self.greebles(middle + lift, normal, (base[1] - base[0]).normalized(), size)

    def greebles(self, center, normal, u, size):
        """隨機的小型機械零件，增加尺度感。"""
        rng = self.random
        v = normal.cross(u)
        for _ in range(rng.randint(1, 4)):
            spot = center + u * rng.uniform(-0.25, 0.25) * size + v * rng.uniform(-0.4, 0.4) * size
            du = u * rng.uniform(0.06, 0.2) * size
            dv = v * rng.uniform(0.06, 0.35) * size
            base = [spot - du - dv, spot + du - dv, spot + du + dv, spot - du + dv]
            top = [point + normal * rng.uniform(0.05, 0.22) * size for point in (base[0],)]
            rise = top[0] - base[0]
            shade = rng.uniform(0.5, 0.9)
            self.block(base, [p + rise for p in base], (0.16 * shade, 0.17 * shade, 0.2 * shade), closed=False)

    def wing(self, stations, tint, **options):
        """翼面。stations 每項是 (x, y, 前緣 z, 後緣 z, 厚度)，剖面為菱形。"""
        sections = []
        for x, y, front, back, thick in stations:
            crest = front + (back - front) * 0.35
            tail = back + (front - back) * 0.12
            profile = ((y, front), (y + thick / 2, crest), (y + thick * 0.4, tail),
                       (y, back), (y - thick * 0.4, tail), (y - thick / 2, crest))
            sections.append([Vector((x, py, pz)) for py, pz in profile])
        self.loft(sections, tint, **options)

    def fin(self, root, tip, tint, **options):
        """垂直翼。root、tip 是 (x, y, 前緣 z, 後緣 z, 半厚度)。"""
        sections = []
        for x, y, front, back, half in (root, tip):
            crest = front + (back - front) * 0.35
            profile = ((0, front), (half, crest), (half * 0.6, back), (-half * 0.6, back), (-half, crest))
            sections.append([Vector((x + px, y, pz)) for px, pz in profile])
        self.loft(sections, tint, **options)

    # ---------- 管狀物 ----------
    def tube(self, center, rings, tint, sides=14, material=HULL, rough=0.4, caps=True, hollow=False, axis='z'):
        """沿 z 軸（或 y 軸）的管子。rings 每項是 (位置, 半徑)；hollow 代表面朝管內。"""
        center = Vector(center)
        if not self.detailed:
            sides = max(6, sides // 2)
        circles = []
        for offset, radius in rings:
            circle = []
            for i in range(sides):
                angle = (i + 0.5) / sides * math.tau
                a, b = math.cos(angle) * radius, math.sin(angle) * radius
                circle.append(center + Vector((a, b, offset) if axis == 'z' else (a, offset, b)))
            circles.append(circle)
        for front, back in zip(circles, circles[1:]):
            middle = average(front + back)
            for i in range(sides):
                j = (i + 1) % sides
                quad = [front[i], front[j], back[j], back[i]]
                inside = average(quad) * 2 - middle if hollow else middle
                # 環形平面（兩圈同位置）沒有內外之分，朝管口外側
                if (average(front) - average(back)).length < 1e-6:
                    inside = average(circles[0]) + (average(circles[0]) - middle) if len(circles) > 2 else center
                self.polygon(quad, inside, tint, material, rough)
        if caps:
            self.polygon(circles[0], average(circles[1]), tint, material, rough)
            self.polygon(circles[-1], average(circles[-2]), tint, material, rough)

    def engine(self, center, radius, length, tint, sides=20):
        """朝後的引擎噴嘴：外殼、燒灼的邊緣、內壁與發光面，並登記引擎光效位置。"""
        x, y, z = center
        shell = [(0, 0.86), (-0.25, 1), (-0.3, 1.06), (-0.5, 1.06), (-0.55, 1), (-1, 0.9)]
        self.tube(center, [(offset * length, r * radius) for offset, r in shell], tint, sides, caps=False, rough=0.35)
        rim = z - length
        self.tube((x, y, rim), [(0, radius * 0.9), (0.02 * length, radius * 0.78)], RING_TINT, sides, caps=False)
        dark = tuple(value * 0.6 for value in tint)
        self.tube((x, y, rim), [(0.02 * length, radius * 0.78), (0.36 * length, radius * 0.6)], dark, sides,
                  caps=False, hollow=True)
        self.tube((x, y, rim), [(0.34 * length, radius * 0.62), (0.4 * length, radius * 0.5)], (1, 0.45, 0.15),
                  sides, GLOW)
        self.mark('engine', (x, y, rim), radius)

    def gun(self, center, length, radius, tint, direction=1, sides=10):
        """砲管：粗的根部、細的砲身、砲口制退器與微微發光的砲口。"""
        shape = [(0, 2), (0.2, 2), (0.22, 1.25), (0.85, 1), (0.85, 1.6), (1, 1.6)]
        rings = [(at * length * direction, r * radius) for at, r in shape]
        self.tube(center, rings, tint, sides)
        tip = length * direction
        self.tube(center, [(tip, radius * 0.9), (tip + 0.03 * radius * direction, radius * 0.9)], (1, 0.3, 0.1),
                  sides, GLOW)

    def turret(self, x, y, z, scale, tint, base_tint, barrels=2, up=1):
        """可轉動的砲塔。一律朝 +z 建模，up=-1 裝在船底。"""
        index = sum(name.startswith('turret') for name, _ in self.parts)
        with self.part(f'turret_{index}', (x, y, z)):
            self.tube((x, y, z), [(-0.3 * scale * up, 1.45 * scale), (0.35 * scale * up, 1.45 * scale),
                                  (0.4 * scale * up, 1.25 * scale)], base_tint, 18, axis='y')

            def slab(offset, width, height):
                outline = ((-0.7, 1), (-1, 0.25), (-1, 0), (1, 0), (1, 0.25), (0.7, 1))
                return [Vector((x + a * width * scale, y + (0.4 + b * height) * up * scale, z + offset * scale))
                        for a, b in outline]

            self.loft([slab(1.5, 0.75, 0.5), slab(0.7, 1.15, 0.95), slab(-0.9, 1.2, 1.05), slab(-1.6, 0.85, 0.75)],
                      tint, rough=0.4, plates=dict(size=0.6 * scale, gap=0.05, greeble=0.12))
            spread = {1: (0,), 2: (-0.45, 0.45), 3: (-0.62, 0, 0.62)}[barrels]
            for offset in spread:
                self.gun((x + offset * scale, y + 0.8 * up * scale, z + scale), 4 * scale, 0.12 * scale, base_tint)

    def window_row(self, x, y, z_from, z_to, step, size):
        z = z_from
        while z <= z_to:
            self.box((x, y, z), size, LAMP_TINT, WINDOW)
            z += step
