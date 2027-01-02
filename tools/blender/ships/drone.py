"""浮游砲：強化取得後漂浮在玩家兩側、會自動射擊的小型無人機。"""
from ship_kit import GLOW, section

SEED, TEXTURE = 7, 512
WHITE, GRAY, ORANGE, GUN = (0.46, 0.49, 0.54), (0.16, 0.175, 0.21), (0.85, 0.2, 0.03), (0.06, 0.064, 0.078)
PLATES = dict(size=0.3, length=1.5, gap=0.025, height=0.03, accent=0.08, accent_tint=GRAY)


def build(ship):
    ship.loft([section(1.5, 0.08, 0.06, 0.06), section(0.7, 0.3, 0.2, 0.18), section(-0.6, 0.42, 0.26, 0.22),
               section(-1.3, 0.28, 0.18, 0.16)], WHITE, rough=0.35, plates=PLATES)
    ship.tube((0, -0.02, 0.9), [(0, 0.1), (0.9, 0.09), (0.92, 0.13), (1.15, 0.13)], GUN, 12)
    ship.box((0, 0.26, 0.15), (0.1, 0.03, 0.45), (0.3, 0.8, 1), GLOW)
    ship.engine((0, 0, -1.2), 0.2, 0.45, GUN)

    def side(s):
        # 四片斜翼，正面看是 X 形
        for up in (1, -1):
            ship.wing([(s * 0.3, up * 0.1, 0.3, -1.1, 0.08), (s * 1.25, up * 0.75, -0.5, -1.6, 0.03)], WHITE, rough=0.35,
                      plates=PLATES)
            ship.wing([(s * 1.0, up * 0.58, -0.28, -1.48, 0.06), (s * 1.16, up * 0.69, -0.42, -1.55, 0.05)], ORANGE)

    ship.sides(side)
