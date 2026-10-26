"""Checks for the material and rider regressions reported in the web prototype."""
from pathlib import Path
import numpy as np
import trimesh

assets = Path(__file__).resolve().parents[1] / 'dist' / 'assets'
car = trimesh.load(assets / 'sedan.glb', force='scene')
for name in car.graph.nodes_geometry:
    mesh = car.geometry[car.graph[name][1]]
    material = mesh.visual.material
    if material.baseColorTexture is not None:
        image = np.asarray(material.baseColorTexture.convert('RGBA'))
        if image[..., 3].min() < 255:
            assert material.alphaMode != 'OPAQUE', f'{name}: transparent pixels exported opaque'
bike = trimesh.load(assets / 'motorcycle.glb', force='scene')
rider = next(bike.geometry[bike.graph[n][1]] for n in bike.graph.nodes_geometry if n.startswith('Biker_'))
body = next(bike.geometry[bike.graph[n][1]] for n in bike.graph.nodes_geometry if n.startswith('Bike_'))
assert abs(rider.bounds.mean(axis=0)[0] - body.bounds.mean(axis=0)[0]) < 0.55, 'Rider is beside the motorcycle'
assert rider.bounds[1,1] > body.bounds[1,1], 'Rider should sit above the motorcycle'
assert rider.visual.material.baseColorTexture is not None, 'Rider outfit texture is missing'
print('Asset checks passed: texture alpha, rider alignment, rider height.')
