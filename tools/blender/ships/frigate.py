"""護衛艦：細長針狀艦身、兩側懸臂艙、艦首雙長砲，速度最快的主力艦。"""
from ship_kit import LAMP_TINT, WINDOW, deck_height, section

SEED, TEXTURE = 5, 1024
STEEL, MID = (0.085, 0.12, 0.14), (0.05, 0.065, 0.078)
RED, GUN = (0.4, 0.035, 0.022), (0.085, 0.09, 0.1)
PLATES = dict(size=0.95, length=1.9, accent=0.035, accent_tint=RED, greeble=0.1)


def build(ship):
    hull = [
        section(25, 0.15, 0.12, 0.15), section(19, 0.8, 0.5, 0.65), section(10, 1.6, 1.05, 1.3),
        section(0, 2.1, 1.4, 1.6), section(-9, 2.4, 1.6, 1.7), section(-13, 2.0, 1.3, 1.4),
    ]
    ship.loft(hull, STEEL, rough=0.42, plates=PLATES)
    ship.loft([section(21, 0.16, 0.25, 0.1, y=0.35), section(11, 0.45, 0.4, 0.1, y=1.0)], RED, rough=0.35)
    # 後掠艦橋
    ship.loft([section(-1, 0.6, 0.5, 0.3, 0.6, y=1.6), section(-3.4, 1.1, 1.7, 0.3, 0.6, y=1.6),
               section(-7.5, 1.15, 1.9, 0.3, 0.6, y=1.6), section(-10, 0.7, 1.0, 0.3, 0.6, y=1.6)],
              MID, plates=dict(PLATES, size=0.6, greeble=0.25))
    ship.box((0, 3.02, -3.0), (1.1, 0.12, 0.3), LAMP_TINT, WINDOW)
    ship.tube((0, 3.3, -6.6), [(0, 0.06), (1.6, 0.045), (1.62, 0.02), (2.6, 0.015)], GUN, 6, axis='y')
    ship.turret(0, deck_height(hull, 6.5), 6.5, 0.62, RED, GUN)
    ship.turret(0, -1.5, 1.5, 0.55, RED, GUN, up=-1)
    ship.engine((0, 0, -12.7), 1.15, 2.2, GUN)

    def side(s):
        # 懸臂連到外側的長艙
        ship.wing([(s * 1.9, 0, -1.5, -10, 0.7), (s * 5.2, -0.5, -3.5, -10.5, 0.4)], STEEL, plates=PLATES)

        def boom(z, width, height):
            return section(z, width, height, height, 0.6, 0.6, x=s * 5.9, y=-0.55)

        ship.loft([boom(8, 0.2, 0.2), boom(4, 0.6, 0.6), boom(-9, 0.95, 0.95), boom(-11.5, 0.75, 0.75)],
                  STEEL, plates=dict(PLATES, size=0.8, accent=0.07))
        ship.loft([boom(1.2, 0.79, 0.79), boom(0.2, 0.82, 0.82)], RED)
        ship.gun((s * 5.9, -0.55, 7.4), 7.5, 0.13, GUN)
        ship.engine((s * 5.9, -0.55, -11.2), 0.8, 1.9, GUN)
        ship.fin((s * 5.9, 0.3, -5, -11, 0.16), (s * 6.9, 3.2, -9.6, -12.6, 0.05), STEEL, plates=dict(PLATES, size=0.7))
        ship.fin((s * 5.9, -1.4, -6, -11, 0.14), (s * 6.7, -3.4, -9.8, -12.2, 0.05), RED)
        ship.mark('light', (s * 6.9, 3.3, -11.2), 1.8)
        for z in (-3.5, -5, -6.5):
            ship.box((s * 1.14, 2.25, z), (0.14, 0.11, 0.7), LAMP_TINT, WINDOW)
        for z in (8, 5.5, 3, 0.5):
            ship.box((s * (1.72 + (8 - z) * 0.05), 0.02, z), (0.16, 0.12, 0.8), LAMP_TINT, WINDOW)

    ship.sides(side)
