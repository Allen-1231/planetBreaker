"""戰艦：長楔形艦首、階梯式上層結構、五座砲塔、五具引擎。"""
from ship_kit import WINDOW, LAMP_TINT, deck_height, section

SEED, TEXTURE = 21, 2048
STEEL, MID = (0.1, 0.115, 0.145), (0.055, 0.065, 0.085)
RED, GUN = (0.36, 0.028, 0.022), (0.085, 0.09, 0.1)
PLATES = dict(size=1.5, length=1.9, accent=0.03, accent_tint=RED, greeble=0.1)


def build(ship):
    hull = [
        section(33, 0.5, 0.35, 0.5, y=-0.2), section(27, 2.1, 1.1, 1.5), section(16, 3.9, 1.9, 2.4),
        section(4, 5.1, 2.5, 2.9), section(-9, 5.5, 2.8, 3.1), section(-20, 6.2, 3.1, 3.2), section(-26, 5.6, 2.8, 2.8),
    ]
    ship.loft(hull, STEEL, rough=0.45, plates=PLATES)
    # 艦首衝角與龍骨
    ship.loft([section(34.5, 0.12, 1.1, 1.2, 0.5, 0.5, y=-0.2), section(25, 0.5, 1.5, 2.2, 0.6),
               section(15, 0.7, 2.3, 2.9, 0.6)], RED, rough=0.38)
    ship.loft([section(14, 0.6, 0.8, 1.0, y=-3), section(2, 1.5, 1, 1.9, y=-3.2), section(-14, 1.7, 1, 2.2, y=-3.3),
               section(-22, 0.9, 0.8, 1.0, y=-3)], MID, plates=dict(PLATES, size=1.1, greeble=0.25))
    # 上層結構：兩層階梯
    lower = [section(12, 1.6, 0.5, 0.4, 0.75, y=2.5), section(8, 2.7, 1.0, 0.5, 0.78, y=2.6),
             section(-19, 3.3, 1.3, 0.6, 0.78, y=3.0), section(-23, 2.4, 0.8, 0.6, 0.78, y=3.0)]
    ship.loft(lower, MID, plates=dict(PLATES, size=1.15, greeble=0.22))
    ship.loft([section(-3, 1.5, 0.8, 0.4, 0.7, y=4.6), section(-6, 2.1, 1.3, 0.4, 0.72, y=4.7),
               section(-17, 2.3, 1.5, 0.4, 0.72, y=4.7), section(-20, 1.6, 0.8, 0.4, 0.7, y=4.6)],
              STEEL, plates=dict(PLATES, size=0.9, greeble=0.3))
    # 艦橋塔與瞭望台
    ship.loft([section(-7.2, 0.9, 1.7, 0.5, 0.6, y=6.9), section(-9, 1.25, 2.1, 0.5, 0.66, y=6.9),
               section(-13.5, 1.3, 1.9, 0.5, 0.66, y=6.9), section(-15.5, 0.8, 1.2, 0.5, 0.6, y=6.7)],
              STEEL, plates=dict(PLATES, size=0.65, greeble=0.2))
    ship.loft([section(-7.9, 1.5, 0.35, 0.3, 0.8, y=9.2), section(-8.6, 2.3, 0.5, 0.35, 0.8, y=9.2),
               section(-11.2, 2.3, 0.5, 0.35, 0.8, y=9.2), section(-12.4, 1.3, 0.35, 0.3, 0.8, y=9.2)],
              MID, plates=dict(PLATES, size=0.6))
    ship.box((0, 9.24, -7.98), (2.7, 0.2, 0.3), LAMP_TINT, WINDOW)
    # 天線與雷達
    for x, height, z in ((0, 4.2, -11.4), (-0.9, 2.6, -11), (0.9, 2.9, -11.9), (1.5, 1.5, -10)):
        ship.tube((x, 9.6, z), [(0, 0.09), (height * 0.6, 0.06), (height * 0.62, 0.03), (height, 0.02)], GUN, 6, axis='y')
    ship.box((0, 11.6, -11.4), (1.7, 0.08, 0.1), GUN)
    ship.box((0, 10.9, -11.4), (1.1, 0.5, 0.08), GUN)
    ship.tube((0, 10, -13.2), [(0, 0.12), (0.5, 0.12), (0.6, 0.75), (0.72, 0.8)], MID, 14, axis='y')
    ship.mark('light', (0, 13.9, -11.4), 3)

    ship.turret(0, deck_height(hull, 17.5), 17.5, 0.85, RED, GUN)
    ship.turret(0, deck_height(lower, 8.5), 8.8, 1, RED, GUN)
    ship.turret(0, deck_height(lower, 1.8), 1.8, 1, RED, GUN)
    ship.turret(0, deck_height(lower, -21.4), -21.4, 0.85, RED, GUN)
    ship.turret(0, -4.9, 6, 0.8, RED, GUN, up=-1)
    ship.engine((0, 0.3, -25.6), 2.0, 3.4, GUN)
    ship.engine((0, -2.4, -24.6), 0.95, 2.2, GUN)

    def side(s):
        def armor_belt(z, width, top, bottom, x):
            return section(z, width, top, bottom, 0.6, 0.6, x=s * x, y=-0.3)

        ship.loft([armor_belt(12, 0.4, 0.5, 0.5, 4.6), armor_belt(8, 1.2, 1.1, 1.2, 5.5),
                   armor_belt(-14, 1.5, 1.4, 1.5, 6.8), armor_belt(-19, 0.9, 0.9, 0.9, 6.9)],
                  STEEL, rough=0.45, plates=dict(PLATES, size=1.25))
        for z in range(-12, 8, 2):
            ship.box((s * (6.74 + (8 - z) * 0.072), 0.02, z + 0.4), (0.3, 0.16, 0.9), LAMP_TINT, WINDOW)
        for z in (5, -1.5, -8):  # 側舷副砲
            x = s * (5.9 + (8 - z) * 0.06)
            ship.tube((x, 0.7, z), [(0, 0.6), (0.6, 0.6), (0.8, 0.42)], GUN, 12, axis='y')
            ship.box((x + s * 0.1, 1.6, z), (0.9, 0.55, 1.1), RED, taper=0.75)
            for offset in (-0.18, 0.18):
                ship.gun((x + offset + s * 0.1, 1.62, z + 0.4), 2.4, 0.06, GUN, sides=8)
        # 艦尾穩定翼與垂尾
        ship.wing([(s * 6.6, -0.4, -11, -24, 0.9), (s * 9.5, -1.3, -16, -25.5, 0.55), (s * 13.5, -2.6, -21.5, -27.5, 0.16)],
                  STEEL, plates=dict(PLATES, size=1.3, accent=0.05))
        ship.wing([(s * 10.9, -1.755, -17.9, -26.2, 0.5), (s * 11.7, -2.02, -19, -26.6, 0.42)], RED)
        ship.mark('light', (s * 13.6, -2.6, -24), 3)
        ship.fin((s * 4.2, 2.6, -16, -25, 0.3), (s * 6.7, 7.0, -23, -27.5, 0.08), STEEL, plates=dict(PLATES, size=1.1))
        ship.engine((s * 3.6, -0.2, -25.6), 1.75, 3.0, GUN)
        ship.engine((s * 6.9, -0.3, -18.6), 0.85, 1.9, GUN)
        # 上層結構舷窗
        for z in range(-16, 7, 3):
            ship.box((s * (2.52 + (8 - z) * 0.018), 3.2 + (8 - z) * 0.014, z), (0.3, 0.13, 1.1), LAMP_TINT, WINDOW)

    ship.sides(side)
