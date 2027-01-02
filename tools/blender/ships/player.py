"""玩家戰機：白橘塗裝的三角翼機，和深灰紅的敵軍明顯區分。"""
from ship_kit import GLOW, section

SEED, TEXTURE = 3, 1024
WHITE, GRAY, ORANGE, GUN = (0.48, 0.51, 0.56), (0.2, 0.22, 0.26), (0.85, 0.2, 0.03), (0.07, 0.075, 0.09)
PLATES = dict(size=0.42, length=1.9, gap=0.03, height=0.035, accent=0.05, accent_tint=GRAY)


def build(ship):
    ship.loft([
        section(4.3, 0.05, 0.04, 0.04, y=-0.1), section(3.4, 0.2, 0.13, 0.13, y=-0.08),
        section(2.2, 0.42, 0.28, 0.25, y=-0.03), section(0.8, 0.6, 0.42, 0.34), section(-1.0, 0.75, 0.48, 0.38),
        section(-2.5, 0.66, 0.4, 0.34),
    ], WHITE, rough=0.35, plates=PLATES)
    ship.loft([section(3.9, 0.11, 0.08, 0.07, y=-0.08), section(3.45, 0.2, 0.15, 0.14, y=-0.08)], ORANGE, rough=0.3)
    # 座艙罩
    ship.loft([section(2.2, 0.1, 0.03, 0.08, y=0.27), section(1.6, 0.26, 0.24, 0.08, y=0.33),
               section(0.8, 0.33, 0.36, 0.08, y=0.4), section(-0.1, 0.28, 0.26, 0.08, y=0.44),
               section(-0.8, 0.14, 0.08, 0.08, y=0.47)], (0.01, 0.05, 0.075), rough=0.05)
    ship.loft([section(0.68, 0.34, 0.36, 0.08, y=0.41), section(0.6, 0.34, 0.36, 0.08, y=0.41)], GRAY)
    ship.loft([section(-0.6, 0.18, 0.14, 0.08, y=0.46), section(-2.4, 0.12, 0.1, 0.08, y=0.38)], GRAY,
              plates=dict(size=0.25, height=0.06, greeble=0.3))

    def side(s):
        def pod(z, width, height, x=0.95, y=-0.06):
            return section(z, width, height, height, 0.7, 0.7, x=s * x, y=y)

        ship.loft([pod(1.1, 0.24, 0.26, 0.86), pod(0.3, 0.34, 0.33), pod(-1.6, 0.4, 0.36), pod(-2.7, 0.34, 0.32)],
                  WHITE, rough=0.35, plates=PLATES)
        ship.loft([pod(1.13, 0.18, 0.2, 0.86), pod(1.1, 0.18, 0.2, 0.86)], (0.004, 0.004, 0.006), rough=0.9)
        ship.engine((s * 0.95, -0.06, -2.6), 0.34, 0.75, GUN)
        # 切角三角翼，外段橘色
        ship.wing([(s * 1.2, -0.08, 0.7, -2.3, 0.2), (s * 3.2, -0.2, -1.3, -2.5, 0.07)], WHITE, rough=0.35, plates=PLATES)
        ship.wing([(s * 2.35, -0.149, -0.43, -2.4, 0.15), (s * 2.75, -0.173, -0.83, -2.45, 0.13)], ORANGE, rough=0.3)
        ship.tube((s * 3.22, -0.2, -1.6), [(-0.8, 0.03), (-0.7, 0.07), (0.9, 0.07), (1.3, 0.02)], GRAY, 10)
        ship.gun((s * 1.55, -0.26, -0.3), 1.7, 0.035, GUN, sides=8)
        # 前翼與外傾垂尾
        ship.wing([(s * 0.42, 0.02, 2.0, 1.3, 0.06), (s * 1.15, 0.06, 1.45, 1.15, 0.02)], ORANGE, rough=0.3)
        ship.fin((s * 0.95, 0.26, -0.9, -2.6, 0.06), (s * 1.45, 1.35, -2.1, -3.0, 0.02), WHITE, rough=0.35,
                 plates=dict(PLATES, size=0.35))
        ship.fin((s * 1.27, 0.95, -1.62, -2.86, 0.055), (s * 1.39, 1.22, -1.94, -2.96, 0.045), ORANGE, rough=0.3)
        ship.box((s * 1.36, -0.04, -0.8), (0.03, 0.04, 1.3), (1, 0.3, 0.1), GLOW)

    ship.sides(side)
