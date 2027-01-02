"""在 Blender 內執行：blender -b -P build.py -- <船名> <輸出資料夾>"""
import importlib
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bake import export  # noqa: E402
from ship_kit import Ship  # noqa: E402

name, folder = sys.argv[sys.argv.index('--') + 1:]
design = importlib.import_module(f'ships.{name}')
bpy.ops.wm.read_factory_settings(use_empty=True)

versions = []
for detailed in (True, False):
    ship = Ship(design.SEED, detailed)
    design.build(ship)
    versions.append(ship)
export(name, *versions, design.TEXTURE, os.path.join(folder, f'{name}.glb'))
