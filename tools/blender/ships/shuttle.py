"""武裝運輸艇：短胖機身、鈍鼻駕駛艙、高翼與翼端引擎艙。"""
from ship_kit import GLOW, LAMP_TINT, WINDOW, section

SEED, TEXTURE = 11, 1024
SAND, DARK, RED, GUN = (0.2, 0.185, 0.16), (0.05, 0.055, 0.065), (0.42, 0.04, 0.025), (0.09, 0.09, 0.1)
PLATES = dict(size=1.0, length=1.4, accent=0.04, accent_tint=RED, greeble=0.1)


def build(ship):
    body = [
        section(8.4, 0.9, 0.3, 0.7, 0.7, 0.7, y=-0.5), section(7.2, 1.7, 0.9, 1.3, 0.7, 0.7, y=-0.3),
        section(5.2, 2.2, 1.9, 1.7, 0.66, 0.72), section(-4.5, 2.5, 2.1, 1.8, 0.66, 0.72),
        section(-7.6, 2.1, 1.6, 1.0, 0.66, 0.72, y=0.3),
    ]
    ship.loft(body, SAND, rough=0.55, plates=PLATES)
    # 駕駛艙窗帶：深色玻璃加暖色儀表燈
    ship.loft([section(7.0, 1.15, 0.5, 0.1, 0.75, y=0.62), section(5.5, 1.5, 0.75, 0.1, 0.75, y=1.35),
               section(4.6, 1.3, 0.5, 0.1, 0.75, y=1.75)], (0.012, 0.014, 0.02), rough=0.08)
    ship.box((0, 1.02, 6.95), (1.5, 0.07, 0.16), LAMP_TINT, WINDOW)
    # 背部設備艙與砲塔
    ship.loft([section(2.0, 1.0, 0.5, 0.3, y=2.1), section(0.5, 1.4, 0.9, 0.3, y=2.1),
               section(-5, 1.4, 0.9, 0.3, y=2.1), section(-6.6, 0.8, 0.4, 0.3, y=2.0)],
              DARK, plates=dict(PLATES, size=0.7, greeble=0.4))
    ship.turret(0, 3.0, -0.8, 0.62, RED, GUN)
    # 尾部貨艙門
    ship.box((0, 0.3, -7.66), (2.4, 1.6, 0.16), DARK)
    ship.box((0, 1.02, -7.76), (2.0, 0.08, 0.06), (1, 0.3, 0.1), GLOW)

    def side(s):
        # 高翼，翼端掛引擎艙
        ship.wing([(s * 2.0, 1.3, 2.6, -4.4, 0.6), (s * 5.6, 0.9, 1.3, -3.9, 0.36)], SAND, rough=0.55, plates=PLATES)
        ship.wing([(s * 3.9, 1.085, 1.95, -4.15, 0.5), (s * 4.5, 1.02, 1.72, -4.06, 0.47)], RED)

        def pod(z, width, height):
            return section(z, width, height, height, 0.6, 0.6, x=s * 6.4, y=0.75)

        ship.loft([pod(3.4, 0.6, 0.6), pod(2.2, 1.0, 1.0), pod(-3.2, 1.05, 1.05), pod(-4.2, 0.8, 0.8)],
                  DARK, plates=dict(PLATES, size=0.75, greeble=0.2))
        ship.loft([pod(3.45, 0.42, 0.42), pod(3.4, 0.42, 0.42)], (0.004, 0.004, 0.006), rough=0.9)
        ship.engine((s * 6.4, 0.75, -4.1), 0.85, 1.5, GUN)
        ship.fin((s * 6.4, 1.7, -0.6, -4.2, 0.13), (s * 6.9, 3.9, -3.2, -5.2, 0.05), RED)
        ship.mark('light', (s * 6.9, 4.0, -4.6), 1.4)
        # 前部機砲、側舷窗、起落架艙
        ship.gun((s * 1.75, -1.0, 5.4), 3.4, 0.1, GUN, sides=8)
        for z in (3.4, 2.2, 1.0):
            ship.box((s * 2.36, 0.15, z), (0.16, 0.3, 0.5), LAMP_TINT, WINDOW)
        ship.loft([section(2.5, 0.5, 0.4, 0.5, x=s * 1.9, y=-1.6), section(1.5, 0.75, 0.5, 0.8, x=s * 1.9, y=-1.6),
                   section(-3.5, 0.75, 0.5, 0.8, x=s * 1.9, y=-1.6), section(-4.5, 0.5, 0.4, 0.5, x=s * 1.9, y=-1.6)],
                  DARK, plates=dict(PLATES, size=0.6, greeble=0.25))

    ship.sides(side)
