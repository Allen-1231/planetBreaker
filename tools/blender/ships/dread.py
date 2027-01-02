"""巨型戰艦：箭頭形要塞、艦首主砲、雙塔城堡。尺寸是其他船的數倍，所以細節也更小更密。"""
from ship_kit import GLOW, LAMP_TINT, WINDOW, deck_height, section

SEED, TEXTURE = 66, 2048
STEEL, MID = (0.07, 0.075, 0.09), (0.042, 0.045, 0.056)
RED, GUN = (0.34, 0.022, 0.018), (0.075, 0.08, 0.09)
PLATES = dict(size=1.25, length=1.6, height=0.04, accent=0.02, accent_tint=RED, greeble=0.1)


def build(ship):
    # 箭頭形主艦體，側緣壓扁成刀鋒
    upper = [section(34, 0.8, 0.5, 0.3, 0.6, 0.6, 0.15, y=0.3), section(22, 4.6, 1.5, 0.5, 0.6, 0.8, 0.12, y=0.3),
             section(4, 10.0, 2.7, 0.6, 0.6, 0.85, 0.1, y=0.3), section(-16, 15.0, 3.5, 0.7, 0.6, 0.85, 0.1, y=0.3),
             section(-25, 13.6, 3.2, 0.7, 0.6, 0.85, 0.1, y=0.3)]
    ship.loft(upper, STEEL, rough=0.48, plates=PLATES)
    ship.loft([section(33, 0.7, 0.2, 0.6, 0.8, 0.5, y=-0.5), section(22, 4.2, 0.3, 1.9, 0.9, 0.5, y=-0.6),
               section(4, 9.4, 0.3, 3.3, 0.9, 0.5, y=-0.6), section(-16, 14.2, 0.3, 4.4, 0.9, 0.5, y=-0.6),
               section(-25, 12.8, 0.3, 3.8, 0.9, 0.5, y=-0.6)], STEEL, rough=0.48, plates=PLATES)
    # 上下艦體之間的側面凹槽，填滿管線與舷窗
    ship.loft([section(31, 1.1, 0.2, 0.2, y=-0.15), section(4, 9.5, 0.35, 0.35, y=-0.15),
               section(-16, 14.4, 0.4, 0.4, y=-0.15), section(-24, 13.0, 0.4, 0.4, y=-0.15)],
              MID, plates=dict(PLATES, size=1.0, greeble=0.4))
    # 艦首主砲
    ship.tube((0, -2.2, 0), [(6, 1.9), (26, 1.7), (26.3, 2.2), (30, 2.2), (30.6, 1.7)], GUN, 20, caps=False)
    for z in (12, 15, 18, 21, 24):
        ship.tube((0, -2.2, z), [(0, 1.8), (0.1, 2.25), (1.0, 2.25), (1.1, 1.8)], MID, 20, caps=False)
        ship.tube((0, -2.2, z), [(0.4, 2.3), (0.7, 2.3)], (1, 0.3, 0.1), 20, GLOW, caps=False)
    ship.tube((0, -2.2, 30.6), [(0, 1.7), (-4, 1.2)], (0.05, 0.05, 0.06), 20, caps=False, hollow=True)
    ship.tube((0, -2.2, 27.2), [(0, 1.25), (-0.4, 1.1)], (1, 0.45, 0.15), 20, GLOW)
    ship.mark('cannon', (0, -2.2, 31.5), 5)
    # 城堡：三層平台
    first = [section(12, 2.2, 0.7, 0.4, 0.8, y=2.3), section(6, 4.0, 1.2, 0.4, 0.8, y=2.6),
             section(-19, 8.0, 1.6, 0.4, 0.8, y=3.5), section(-23, 6.2, 1.1, 0.4, 0.8, y=3.4)]
    ship.loft(first, MID, plates=dict(PLATES, size=0.9, greeble=0.25))
    second = [section(0, 2.0, 0.9, 0.4, 0.8, y=4.2), section(-5, 3.6, 1.5, 0.4, 0.8, y=4.4),
              section(-18, 5.2, 1.8, 0.4, 0.8, y=4.9), section(-21, 4.0, 1.2, 0.4, 0.8, y=4.8)]
    ship.loft(second, STEEL, plates=dict(PLATES, size=0.8, greeble=0.25))
    ship.loft([section(-9, 1.5, 1.0, 0.4, 0.7, y=6.6), section(-11, 2.6, 1.5, 0.4, 0.7, y=6.6),
               section(-17, 2.9, 1.6, 0.4, 0.7, y=6.6), section(-19, 2.0, 1.0, 0.4, 0.7, y=6.6)],
              MID, plates=dict(PLATES, size=0.6, greeble=0.3))
    # 連接雙塔的艦橋
    ship.loft([section(-12.4, 2.6, 0.3, 0.3, 0.85, y=10.3), section(-13.2, 3.4, 0.45, 0.4, 0.85, y=10.3),
               section(-15.2, 3.4, 0.45, 0.4, 0.85, y=10.3), section(-16, 2.4, 0.3, 0.3, 0.85, y=10.3)],
              STEEL, plates=dict(PLATES, size=0.5))
    ship.box((0, 10.32, -12.48), (4.4, 0.16, 0.24), LAMP_TINT, WINDOW)
    ship.turret(0, deck_height(upper, 17), 17, 0.85, RED, GUN, barrels=3)
    ship.turret(0, deck_height(first, 7.4), 7.4, 0.95, RED, GUN, barrels=3)
    ship.turret(0, deck_height(second, -2.9), -2.9, 0.9, RED, GUN, barrels=3)
    ship.engine((0, -0.4, -24.6), 2.5, 3.4, GUN)

    def side(s):
        def tower(z, width, top):
            return section(z, width, top, 0.4, 0.6, x=s * 1.9, y=7.9)

        ship.loft([tower(-11.6, 0.6, 2.2), tower(-12.8, 0.95, 4.2), tower(-15.6, 1.0, 4.4), tower(-17.4, 0.6, 2.6)],
                  STEEL, plates=dict(PLATES, size=0.45, greeble=0.25))
        for height, z in ((3.0, -14), (2.0, -15)):
            ship.tube((s * 1.9, 12.2, z), [(0, 0.06), (height * 0.6, 0.045), (height * 0.62, 0.02), (height, 0.012)], GUN, 6, axis='y')
        ship.mark('light', (s * 1.9, 15.3, -14), 2)
        # 側舷砲塔群
        for x, z, scale in ((4.0, 10, 0.7), (6.0, 1, 0.8), (7.6, -7, 0.8)):
            ship.turret(s * x, deck_height(upper, z) - 0.25, z, scale, RED, GUN)
        # 紅色識別斜紋、舷窗帶
        for z in range(-21, 22, 2):
            edge = 4.6 + (22 - z) * 0.3 if z > 4 else 10 + (4 - z) * 0.25
            ship.box((s * (min(edge, 15) * 0.95 + 0.05), -0.15, z), (0.3, 0.13, 0.9), LAMP_TINT, WINDOW)
        for z in range(-18, 6, 2):
            ship.box((s * (4.04 + (6 - z) * 0.158), 2.95 + (6 - z) * 0.036, z), (0.3, 0.1, 0.9), LAMP_TINT, WINDOW)
        for z in range(-17, -5, 2):
            ship.box((s * (3.66 + (-5 - z) * 0.121), 4.85 + (-5 - z) * 0.038, z), (0.3, 0.09, 0.8), LAMP_TINT, WINDOW)
        # 下垂的側翼，讓輪廓更凶
        ship.wing([(s * 12.6, -0.2, -9, -25, 1.0), (s * 16.5, -2.8, -17, -28, 0.6), (s * 18.5, -7, -25, -30.5, 0.15)],
                  STEEL, plates=dict(PLATES, size=1.1, accent=0.04))
        ship.wing([(s * 14.8, -1.68, -13.6, -26.8, 0.86), (s * 15.6, -2.2, -15.2, -27.3, 0.76)], RED)
        ship.mark('light', (s * 18.6, -7.1, -27.5), 2)
        ship.fin((s * 9, 3.0, -17, -25, 0.3), (s * 12, 9.0, -24.5, -28.5, 0.08), STEEL, plates=dict(PLATES, size=0.9))
        ship.engine((s * 5.2, -0.5, -24.5), 2.1, 3.0, GUN)
        ship.engine((s * 9.6, -0.5, -24.2), 1.5, 2.4, GUN)

    ship.sides(side)
