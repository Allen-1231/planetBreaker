"""敵方戰鬥機：前掠翼、雙引擎、翼尖長砲。"""
from ship_kit import GLOW, section

SEED, TEXTURE = 7, 1024
STEEL, DARK, RED, GUN = (0.085, 0.1, 0.13), (0.05, 0.055, 0.07), (0.42, 0.03, 0.025), (0.1, 0.1, 0.12)
PLATES = dict(size=0.62, gap=0.04, accent=0.05, accent_tint=RED, greeble=0.05)


def build(ship):
    # 機身：細長機鼻 → 座艙 → 引擎段
    ship.loft([
        section(7.6, 0.10, 0.06, 0.06, y=-0.18), section(6.2, 0.34, 0.2, 0.22, y=-0.14),
        section(4.2, 0.62, 0.42, 0.38, y=-0.06), section(2.0, 0.9, 0.66, 0.52), section(-0.4, 1.15, 0.8, 0.6),
        section(-3.0, 1.2, 0.78, 0.58), section(-5.0, 0.95, 0.58, 0.46),
    ], STEEL, rough=0.42, plates=PLATES)
    ship.loft([section(7.0, 0.13, 0.05, 0.03, y=-0.02), section(4.3, 0.3, 0.1, 0.03, y=0.36)], RED, rough=0.35)
    # 座艙罩與兩道框
    ship.loft([
        section(3.9, 0.16, 0.04, 0.1, y=0.4), section(3.0, 0.4, 0.34, 0.1, y=0.5),
        section(1.7, 0.5, 0.52, 0.1, y=0.62), section(0.3, 0.42, 0.36, 0.1, y=0.72),
        section(-0.9, 0.2, 0.1, 0.1, y=0.78),
    ], (0.012, 0.014, 0.02), rough=0.06)
    for z, width, height, y in ((2.55, 0.47, 0.44, 0.55), (1.1, 0.5, 0.5, 0.67)):
        ship.loft([section(z + 0.05, width, height, 0.1, y=y), section(z - 0.05, width, height, 0.1, y=y)], GUN)
    # 背部機械脊
    ship.loft([
        section(-0.6, 0.3, 0.26, 0.1, y=0.76), section(-2.6, 0.34, 0.34, 0.1, y=0.76),
        section(-4.8, 0.14, 0.12, 0.1, y=0.56),
    ], DARK, plates=dict(size=0.4, height=0.06, gap=0.05, greeble=0.35))

    def side(s):
        def pod(z, width, top, bottom, x, y=-0.05):
            return section(z, width, top, bottom, 0.7, 0.7, x=s * x, y=y)

        # 進氣道與引擎艙
        ship.loft([pod(2.5, 0.42, 0.42, 0.46, 1.42), pod(1.2, 0.6, 0.52, 0.54, 1.5),
                   pod(-2, 0.66, 0.56, 0.56, 1.55, -0.02), pod(-4.6, 0.56, 0.5, 0.5, 1.5, 0)],
                  STEEL, rough=0.4, plates=PLATES)
        ship.loft([pod(2.54, 0.34, 0.34, 0.37, 1.42), pod(2.5, 0.34, 0.34, 0.37, 1.42)], (0.004, 0.004, 0.006), rough=0.9)
        ship.box((s * 1.42, 0.42, 2.35), (0.9, 0.06, 0.9), RED, rough=0.35)
        ship.box((s * 1.99, 0.02, -0.4), (0.04, 0.07, 2.2), (1, 0.3, 0.1), GLOW)
        ship.engine((s * 1.5, 0, -4.5), 0.56, 1.25, GUN)
        # 前掠主翼
        ship.wing([(s * 1.9, -0.1, 1.1, -3.6, 0.34), (s * 3.6, -0.28, 1.5, -2.6, 0.22), (s * 5.6, -0.55, 2.9, -0.9, 0.1)],
                  STEEL, rough=0.42, plates=dict(PLATES, size=0.8, accent=0.08))
        ship.wing([(s * 4.55, -0.395, 2.32, -1.76, 0.2), (s * 5.0, -0.46, 2.62, -1.4, 0.17)], RED, rough=0.35)
        # 翼尖砲與識別燈
        ship.tube((s * 5.7, -0.56, 0), [(-1.3, 0.1), (-1.1, 0.2), (1.6, 0.2), (1.9, 0.13)], DARK, 10)
        ship.gun((s * 5.7, -0.56, 1.5), 3.2, 0.065, GUN, sides=8)
        ship.mark('light', (s * 5.7, -0.5, -1.4), 1.0)
        # 翼下飛彈
        for x, y in ((2.7, -0.55), (3.5, -0.66)):
            ship.box((s * x, y + 0.18, -0.6), (0.07, 0.2, 1.2), DARK)
            ship.tube((s * x, y - 0.02, -0.5), [(-1.2, 0.1), (-1.1, 0.13), (1.0, 0.13), (1.35, 0.07), (1.5, 0.01)],
                      (0.4, 0.4, 0.38), 10)
            ship.tube((s * x, y - 0.02, -0.5), [(0.72, 0.136), (0.9, 0.136)], RED, 10, caps=False)
        # 外傾雙垂尾、前翼、機腹砲
        ship.fin((s * 1.55, 0.42, -1.6, -4.6, 0.1), (s * 2.75, 2.4, -4.2, -5.8, 0.03), STEEL, rough=0.4,
                 plates=dict(PLATES, size=0.55))
        ship.fin((s * 2.48, 1.95, -3.6, -5.53, 0.06), (s * 2.66, 2.25, -4.0, -5.71, 0.05), RED)
        ship.wing([(s * 0.62, -0.2, 5.1, 4.1, 0.08), (s * 1.5, -0.3, 4.5, 3.9, 0.03)], RED, rough=0.35)
        ship.tube((s * 0.42, -0.55, 2.6), [(-1.2, 0.1), (0.4, 0.12), (0.5, 0.07), (1.9, 0.055)], GUN, 8)

    ship.sides(side)
