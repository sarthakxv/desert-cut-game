"""Detect overlapping road layers and gaps in the exported highway geometry."""
from pathlib import Path
import numpy as np
import trimesh

path = Path(__file__).resolve().parents[1] / 'dist/assets/desert-highway.glb'
scene = trimesh.load(path, force='scene')
triangles, names = [], []
for name in scene.graph.nodes_geometry:
    transform, geometry = scene.graph[name]
    mesh = scene.geometry[geometry].copy()
    mesh.apply_transform(transform)
    t = mesh.triangles
    flat = (np.ptp(t[:, :, 1], axis=1) < 0.025) & (np.abs(t[:, :, 1].mean(axis=1) + 4.998) < 0.08)
    triangles.extend(t[flat])
    names.extend([name] * int(flat.sum()))
t = np.asarray(triangles)
assert len(t), 'No road-height surfaces found'
a, b, c = (t[:, i][:, [0, 2]] for i in range(3))
v0, v1 = c - a, b - a
den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]
good = np.abs(den) > 1e-8
checks = 0
for x in [-10.37, -3.43, 3.43, 10.37]:
    for z in np.linspace(2.3, 932.1, 85):
        v2 = np.array([x, z]) - a
        u = np.divide(v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1], den, out=np.zeros_like(den), where=good)
        v = np.divide(v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1], den, out=np.zeros_like(den), where=good)
        hits = np.flatnonzero(good & (u > 1e-6) & (v > 1e-6) & (u + v < 1 - 1e-6))
        assert len(hits) == 1, f'Road at x={x:.2f}, z={z:.2f} has {len(hits)} surfaces: {[names[i] for i in hits]}'
        checks += 1
print(f'Road geometry checks passed: one surface at all {checks} lane samples, no overlaps or gaps.')
