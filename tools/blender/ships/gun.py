"""第一人稱看得到的機炮（右側）。左側在遊戲中鏡射同一個模型。
砲管是獨立零件，開火時才能單獨後座，過熱時才能單獨發紅。"""
from ship_kit import GLOW, section

SEED, TEXTURE = 11, 1024
WHITE, GRAY, ORANGE, GUN = (0.42, 0.45, 0.5), (0.12, 0.13, 0.155), (0.85, 0.2, 0.03), (0.05, 0.054, 0.065)
PLATES = dict(size=0.3, length=1.6, gap=0.02, height=0.03, accent=0.06, accent_tint=GRAY, greeble=0.12)


def build(ship):
    # 砲座：前窄後寬的裝甲外殼
    ship.loft([section(1.15, 0.2, 0.17, 0.2), section(0.8, 0.32, 0.26, 0.28), section(-0.6, 0.38, 0.32, 0.32),
               section(-2.2, 0.44, 0.34, 0.36), section(-3.4, 0.3, 0.26, 0.3)], WHITE, rough=0.38, plates=PLATES)
    ship.loft([section(0.55, 0.345, 0.285, 0.3), section(0.3, 0.355, 0.295, 0.305)], ORANGE, rough=0.3)
    # 頂部散熱鰭片與瞄準導軌
    for i in range(6):
        ship.box((0, 0.34, -0.25 - i * 0.24), (0.17, 0.085, 0.07), GUN, rough=0.45, taper=0.85)
    ship.box((0, 0.3, -1.0), (0.05, 0.05, 1.9), GRAY)
    ship.box((-0.4, 0.05, -0.5), (0.02, 0.035, 0.9), (0.3, 0.8, 1), GLOW)
    # 供彈管
    ship.tube((0.33, -0.2, -0.9), [(-1.2, 0.075), (0.9, 0.075), (1.1, 0.05)], GUN, 10)
    # 砲管：雙管加套環
    with ship.part('turret', (0, 0, 0.9)):
        for x in (-0.085, 0.085):
            ship.tube((x, 0, 0.9), [(-0.5, 0.07), (0.1, 0.07), (0.12, 0.05), (2.0, 0.046), (2.02, 0.07),
                                    (2.45, 0.07)], GUN, 14, rough=0.3)
            ship.tube((x, 0, 3.36), [(-0.25, 0.042), (0.0, 0.05)], (0.01, 0.01, 0.012), 14, hollow=True, caps=False)
        for z in (1.35, 1.9, 2.45):
            ship.box((0, 0, z), (0.17, 0.085, 0.075), GRAY, rough=0.35)
