"""巡洋艦：音叉形雙艦首，中間是貫穿艦身的主砲。"""
from ship_kit import GLOW, LAMP_TINT, WINDOW, deck_height, section

SEED, TEXTURE = 33, 2048
STEEL, MID = (0.075, 0.085, 0.13), (0.045, 0.05, 0.078)
RED, GUN = (0.38, 0.028, 0.022), (0.08, 0.085, 0.1)
PLATES = dict(size=2.0, length=1.8, accent=0.03, accent_tint=RED, greeble=0.1)


def build(ship):
    # 後段主艦體
    hull = [section(14, 3.6, 2.2, 2.4), section(6, 6.5, 3.2, 3.4), section(-20, 7.6, 3.8, 3.8),
            section(-34, 6.6, 3.3, 3.2)]
    ship.loft(hull, STEEL, rough=0.45, plates=PLATES)
    # 貫穿主砲：砲管、加速環、發光砲口
    ship.tube((0, 0, 0), [(10, 2.0), (16, 2.0), (16.4, 1.5), (38, 1.3), (38.2, 1.8), (41, 1.8), (41.4, 1.35)],
              GUN, 18, caps=False)
    for z in (19, 23, 27, 31, 35):
        ship.tube((0, 0, z), [(0, 1.4), (0.1, 2.0), (1.1, 2.0), (1.2, 1.4)], MID, 18, caps=False)
        ship.tube((0, 0, z), [(0.45, 2.04), (0.75, 2.04)], (1, 0.3, 0.1), 18, GLOW, caps=False)
    ship.tube((0, 0, 41.4), [(0, 1.35), (-3, 0.95)], (0.05, 0.05, 0.06), 18, caps=False, hollow=True)
    ship.tube((0, 0, 38.9), [(0, 1.0), (-0.4, 0.9)], (1, 0.45, 0.15), 18, GLOW)
    ship.mark('cannon', (0, 0, 42), 4.5)
    # 艦橋：兩層加塔
    lower = [section(4, 2.4, 1.0, 0.5, 0.75, y=3.3), section(0, 3.6, 1.7, 0.5, 0.75, y=3.5),
             section(-24, 4.0, 2.0, 0.5, 0.75, y=3.8), section(-29, 2.8, 1.2, 0.5, 0.75, y=3.5)]
    ship.loft(lower, MID, plates=dict(PLATES, size=1.4, greeble=0.25))
    ship.loft([section(-9, 1.3, 3.0, 0.5, 0.55, y=5.6), section(-12, 2.0, 4.4, 0.5, 0.55, y=5.6),
               section(-18, 2.1, 4.0, 0.5, 0.55, y=5.6), section(-22, 1.2, 2.2, 0.5, 0.55, y=5.6)],
              STEEL, plates=dict(PLATES, size=0.95, greeble=0.2))
    ship.loft([section(-10.5, 2.6, 0.45, 0.4, 0.8, y=10.1), section(-12, 3.6, 0.6, 0.45, 0.8, y=10.1),
               section(-15, 3.4, 0.6, 0.45, 0.8, y=10.1), section(-16.6, 2.0, 0.4, 0.4, 0.8, y=10.1)],
              MID, plates=dict(PLATES, size=0.9))
    ship.box((0, 10.12, -10.6), (4.4, 0.26, 0.3), LAMP_TINT, WINDOW)
    for x, height in ((-1.4, 3.6), (1.4, 5.0), (0, 2.6)):
        ship.tube((x, 10.5, -14), [(0, 0.12), (height * 0.6, 0.08), (height * 0.62, 0.04), (height, 0.02)], GUN, 6, axis='y')
    ship.mark('light', (1.4, 15.6, -14), 4)
    ship.turret(0, deck_height(lower, -1.5), -2.2, 1.25, RED, GUN, barrels=3)
    ship.turret(0, deck_height(lower, -25.5), -25.6, 1.2, RED, GUN, barrels=3)
    ship.engine((0, 0, -33.4), 2.7, 4.4, GUN)

    def side(s):
        # 長艦首：從主艦體外側往前伸
        def prong(z, width, top, bottom, x, y=0):
            return section(z, width, top, bottom, 0.6, 0.6, x=s * x, y=y)

        fork = [prong(52, 0.3, 0.8, 0.9, 4.9), prong(42, 1.5, 1.7, 1.9, 5.3), prong(20, 2.5, 2.5, 2.7, 6.4),
                prong(-2, 3.1, 2.9, 3.0, 8.2), prong(-22, 2.9, 2.6, 2.7, 9.0), prong(-30, 1.9, 1.8, 1.8, 8.8)]
        ship.loft(fork, STEEL, rough=0.45, plates=PLATES)
        ship.loft([prong(53, 0.1, 1.5, 1.7, 4.9), prong(40, 0.4, 2.3, 2.6, 5.35), prong(30, 0.35, 2.3, 2.5, 5.85)],
                  RED, rough=0.38)
        for z in (24, 32):  # 叉臂與主砲之間的支架
            ship.box((s * 3.3, 0, z), (3.0, 0.9, 1.4), MID)
        ship.turret(s * 6.3, deck_height(fork, 21.5), 21.5, 0.95, RED, GUN)
        ship.turret(s * 7.5, deck_height(fork, 7), 7, 1.05, RED, GUN)
        ship.turret(s * 8.3, deck_height(fork, -8), -8, 1.05, RED, GUN)
        for z in range(-20, 34, 3):
            x = 6.4 + (20 - z) * 0.081 if z < 20 else 6.4 - (z - 20) * 0.05
            width = 2.5 + (20 - z) * 0.027 if z < 20 else 2.5 - (z - 20) * 0.045
            ship.box((s * (min(x, 9) + min(width, 3.1) + 0.04), 0, z), (0.34, 0.24, 1.3), LAMP_TINT, WINDOW)
        for z in range(-22, 1, 3):
            ship.box((s * (3.68 - z * 0.014), 4.05, z), (0.34, 0.18, 1.4), LAMP_TINT, WINDOW)
        ship.wing([(s * 11, -0.4, -10, -27, 1.2), (s * 17, -2.4, -22, -32, 0.3)], STEEL, plates=dict(PLATES, size=1.7))
        ship.wing([(s * 14, -1.4, -16, -29.5, 0.78), (s * 14.9, -1.7, -17.8, -30.2, 0.64)], RED)
        ship.mark('light', (s * 17.1, -2.4, -27), 4)
        ship.fin((s * 6, 3.2, -20, -33, 0.4), (s * 9.5, 9.6, -31, -37, 0.1), STEEL, plates=dict(PLATES, size=1.5))
        ship.engine((s * 4.6, -0.2, -33.2), 1.9, 3.6, GUN)
        ship.engine((s * 8.8, 0, -29.6), 1.5, 3.2, GUN)

    ship.sides(side)
