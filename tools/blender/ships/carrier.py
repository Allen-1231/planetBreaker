"""航空母艦：寬平飛行甲板、右側艦島、艦首與兩舷發光機庫。"""
from ship_kit import GLOW, LAMP_TINT, WINDOW, section

SEED, TEXTURE = 44, 2048
STEEL, DECK, MID = (0.12, 0.125, 0.14), (0.045, 0.048, 0.056), (0.07, 0.075, 0.09)
RED, GUN, AMBER = (0.38, 0.03, 0.022), (0.085, 0.09, 0.1), (1, 0.55, 0.18)
PLATES = dict(size=2.6, length=1.6, accent=0.025, accent_tint=RED, greeble=0.1)


def build(ship):
    # 下層艦體，艦首收成船形
    ship.loft([section(58, 3.5, 1.2, 1.6, 0.8, y=-1), section(46, 11, 2.2, 4.0, 0.85, y=-1),
               section(20, 16, 2.6, 6.2, 0.9, 0.5, y=-1), section(-30, 17, 2.6, 6.8, 0.9, 0.5, y=-1),
               section(-46, 14, 2.4, 5.4, 0.9, 0.5, y=-1)], STEEL, rough=0.5, plates=PLATES)
    # 龍骨機庫
    ship.loft([section(34, 4, 1, 2.0, y=-6.6), section(24, 6.5, 1, 3.2, y=-6.8), section(-28, 7, 1, 3.6, y=-7),
               section(-38, 4, 1, 2.0, y=-6.6)], MID, plates=dict(PLATES, size=1.8, greeble=0.3))
    # 飛行甲板：略寬於艦體，邊緣有厚度
    deck = [section(63, 8, 0.5, 0.9, 0.96, 0.9, y=2.2), section(50, 15, 0.5, 1.1, 0.97, 0.92, y=2.2),
            section(10, 21, 0.5, 1.2, 0.97, 0.93, y=2.2), section(-36, 21, 0.5, 1.2, 0.97, 0.93, y=2.2),
            section(-50, 15, 0.5, 1.0, 0.97, 0.9, y=2.2)]
    ship.loft(deck, DECK, rough=0.75, plates=dict(size=3.4, length=1.3, gap=0.02, height=0.012, skip=0.05))
    # 跑道：中線燈、兩側邊線、彈射軌道
    for z in range(-44, 58, 6):
        ship.box((-4, 2.78, z), (0.5, 0.1, 2.6), AMBER, GLOW)
    for x in (-10.5, 2.5):
        ship.box((x, 2.76, 4), (0.28, 0.06, 98), (0.55, 0.55, 0.52))
    for x in (-7.2, -0.8):
        ship.box((x, 2.77, 34), (0.5, 0.1, 42), GUN)
        ship.box((x, 2.9, 15), (1.0, 0.25, 1.6), RED)
    for z in range(-34, -6, 9):  # 停機坪標線
        ship.box((-16, 2.76, z), (6.5, 0.05, 0.3), (0.45, 0.06, 0.04))
    # 艦島：階梯塔、艦橋窗、雷達
    ship.loft([section(6, 2.0, 2.6, 0.5, 0.7, x=14.5, y=2.8), section(2, 3.6, 3.6, 0.5, 0.75, x=14.5, y=2.8),
               section(-20, 3.8, 3.8, 0.5, 0.75, x=14.5, y=2.8), section(-25, 2.4, 2.4, 0.5, 0.7, x=14.5, y=2.8)],
              MID, plates=dict(PLATES, size=1.5, greeble=0.3))
    ship.loft([section(-1.5, 1.6, 4.6, 0.4, 0.66, x=14.5, y=6.4), section(-4, 2.5, 6.4, 0.4, 0.66, x=14.5, y=6.4),
               section(-12, 2.6, 6.2, 0.4, 0.66, x=14.5, y=6.4), section(-16, 1.6, 3.6, 0.4, 0.66, x=14.5, y=6.4)],
              STEEL, plates=dict(PLATES, size=1.1, greeble=0.25))
    ship.loft([section(-2.6, 3.0, 0.6, 0.5, 0.8, x=14.5, y=12.9), section(-4.2, 4.0, 0.8, 0.5, 0.8, x=14.5, y=12.9),
               section(-9, 4.0, 0.8, 0.5, 0.8, x=14.5, y=12.9), section(-11, 2.4, 0.6, 0.5, 0.8, x=14.5, y=12.9)],
              MID, plates=dict(PLATES, size=1.1))
    ship.box((14.5, 12.95, -2.66), (5.2, 0.34, 0.3), LAMP_TINT, WINDOW)
    for x, height, z in ((13, 5, -7), (15.6, 7, -8), (14.5, 3.5, -10)):
        ship.tube((x, 13.6, z), [(0, 0.16), (height * 0.6, 0.1), (height * 0.62, 0.05), (height, 0.03)], GUN, 6, axis='y')
    ship.tube((14.5, 10.4, -17.5), [(0, 0.3), (2.4, 0.3), (2.6, 2.2), (3.0, 2.4)], MID, 16, axis='y')
    ship.mark('light', (15.6, 20.8, -8), 5)
    for y in (4.6, 5.5, 8.4, 9.7):
        for z in (range(-20, 2, 3) if y < 6 else range(-12, -3, 2)):
            ship.box((11.3 if y < 6 else 12.35, y, z), (0.9, 0.22, 1.1), LAMP_TINT, WINDOW)
    # 艦首機庫口
    ship.box((0, -0.6, 57.9), (5.4, 1.3, 1.6), AMBER, GLOW)
    ship.box((0, -4.0, 44.4), (9, 1.6, 1.0), GUN)

    def side(s):
        # 兩舷機庫：深色門框內透出琥珀光
        for z in (30, 14, -2, -18):
            x = s * (14.9 if z == 30 else 16.45)
            ship.box((x, -1.1, z), (1.5, 2.7, 11.4), GUN)
            ship.box((x + s * 0.5, -1.1, z), (0.8, 1.9, 10), AMBER, GLOW)
            for rib in (-3.4, 0, 3.4):
                ship.box((x + s * 0.72, -1.1, z + rib), (0.6, 2.2, 0.5), GUN)
        ship.turret(s * 18.6, 2.6, 24, 1.15, RED, GUN)
        ship.turret(s * 18.6, 2.6, -31, 1.15, RED, GUN)
        ship.fin((s * 12, 2.4, -38, -50, 0.6), (s * 15, 9.5, -47, -54, 0.15), STEEL, plates=dict(PLATES, size=1.8))
        ship.mark('light', (s * 21.2, 2.2, -20), 4)
        ship.mark('light', (s * 15.1, 2.2, 50), 3)
        ship.engine((s * 4.4, -2.6, -45), 3.4, 5.2, GUN)
        ship.engine((s * 11.0, -2.4, -44.4), 2.5, 4.4, GUN)
        for z in range(-28, 20, 4):
            ship.box((s * 7.05, -7.0, z), (0.5, 0.25, 1.6), LAMP_TINT, WINDOW)

    ship.sides(side)
