"""Livre 3D Kelasi 360 — rendu Blender.

Séquences :
  hero : 48 images (orbe caméra), 960x960 — livre fermé, pour le héros.
  open : 44 images (ouverture de la couverture, scrub au scroll), 1100x800.
  still: 2 images fixes haute qualité (hero + open) pour posters / fallback.

Lancement :
  blender -b -P scripts/book3d/book.py -- test eevee
  blender -b -P scripts/book3d/book.py -- hero eevee
  blender -b -P scripts/book3d/book.py -- open eevee
  blender -b -P scripts/book3d/book.py -- still cycles

Sortie : %TEMP%/opencode/book3d/<seq>/<seq>_0001.png ...
"""
import bpy
import math
import sys
import time
from mathutils import Vector, Matrix
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOGO = ROOT / "public" / "edugest-logo-mark.png"
OUT_BASE = Path.home() / "AppData" / "Local" / "Temp" / "opencode" / "book3d"

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["test"]
mode = argv[0]
engine_pref = argv[1] if len(argv) > 1 else "eevee"

FONT_SERIF = "C:/Windows/Fonts/palab.ttf"     # Palatino Linotype Bold
FONT_SMALL = "C:/Windows/Fonts/pala.ttf"      # Palatino Linotype
if not Path(FONT_SERIF).exists():
    FONT_SERIF = "C:/Windows/Fonts/georgiab.ttf"
    FONT_SMALL = "C:/Windows/Fonts/georgia.ttf"

# ── Scène vierge ────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

engines = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
eng_eevee = next((e for e in engines if "EEVEE" in e), None)
eng_cycles = next((e for e in engines if "CYCLES" in e), None)

if engine_pref == "cycles" and eng_cycles:
    scene.render.engine = eng_cycles
    scene.cycles.device = "CPU"
    scene.cycles.samples = 28
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 2
elif eng_eevee:
    scene.render.engine = eng_eevee
    ee = scene.eevee
    for attr, val in (("taa_render_samples", 32), ("use_raytracing", True),
                      ("use_shadows", True), ("use_gtao", True)):
        if hasattr(ee, attr):
            try:
                setattr(ee, attr, val)
            except Exception:
                pass
    try:
        ee.ray_tracing_options.resolution_scale = "1"
    except Exception:
        pass
    scene.render.resolution_percentage = 100

scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
scene.render.image_settings.compression = 80
scene.render.film_transparent = True
scene.render.fps = 30
try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.15
except Exception:
    pass

world = bpy.data.worlds.new("BookWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
# Monde légèrement lumineux : sert surtout aux reflets des dorures (film transparent).
bg.inputs[0].default_value = (0.060, 0.085, 0.075, 1.0)
bg.inputs[1].default_value = 0.9


# ── Matériaux ───────────────────────────────────────────────────────────────
def principled(name, color, metallic=0.0, roughness=0.5, coat=0.0, sheen=0.0,
               emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in b.inputs:
        b.inputs["Coat Weight"].default_value = coat
    if "Sheen Weight" in b.inputs:
        b.inputs["Sheen Weight"].default_value = sheen
    if emission is not None:
        b.inputs["Emission Color"].default_value = (*emission, 1.0)
        b.inputs["Emission Strength"].default_value = emission_strength
    return mat


CLOTH = principled("ClothGreen", (0.0025, 0.048, 0.027), roughness=0.60, sheen=0.10, coat=0.06)
GOLD = principled("Gold", (1.0, 0.66, 0.20), metallic=1.0, roughness=0.22,
                  emission=(1.0, 0.56, 0.12), emission_strength=0.22)
GOLD_SOFT = principled("GoldSoft", (0.94, 0.58, 0.14), metallic=0.92, roughness=0.30,
                       emission=(0.9, 0.46, 0.08), emission_strength=0.12)
PAPER = principled("Paper", (0.80, 0.75, 0.62), roughness=0.86)
PAPER_TOP = principled("PaperTop", (0.86, 0.82, 0.71), roughness=0.84)
ENDPAPER = principled("Endpaper", (0.58, 0.54, 0.42), roughness=0.88)
RIBBON = principled("Ribbon", (0.72, 0.30, 0.04), roughness=0.42, sheen=0.5)

# légère texture tissée sur la couverture
nt = CLOTH.node_tree
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 480.0
noise.inputs["Detail"].default_value = 2.0
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.14
nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])


def emblem_material():
    mat = bpy.data.materials.new("GoldFoilCrest")
    mat.use_nodes = True
    t = mat.node_tree
    t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputMaterial")
    tex = t.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(LOGO))
    img.colorspace_settings.name = "Non-Color"
    tex.image = img
    tex.interpolation = "Cubic"
    tex.extension = "CLIP"
    transp = t.nodes.new("ShaderNodeBsdfTransparent")
    foil = t.nodes.new("ShaderNodeBsdfPrincipled")
    foil.inputs["Base Color"].default_value = (1.0, 0.68, 0.20, 1.0)
    foil.inputs["Metallic"].default_value = 1.0
    foil.inputs["Roughness"].default_value = 0.22
    foil.inputs["Emission Color"].default_value = (1.0, 0.56, 0.12, 1.0)
    foil.inputs["Emission Strength"].default_value = 0.22
    mix = t.nodes.new("ShaderNodeMixShader")
    t.links.new(tex.outputs["Alpha"], mix.inputs["Fac"])
    t.links.new(transp.outputs["BSDF"], mix.inputs[1])
    t.links.new(foil.outputs["BSDF"], mix.inputs[2])
    t.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


CREST = emblem_material()

# ── Dimensions du livre ─────────────────────────────────────────────────────
W = 2.15           # largeur (x)
H = 2.95           # hauteur (y)
COVER_T = 0.065    # épaisseur carton
COVER_Z = 0.47     # dessus du bloc de pages / axe de charnière
HINGE_X = -W / 2.0


# ── Helpers ─────────────────────────────────────────────────────────────────
def add_box(name, size, loc, mat, bevel=0.0, parent=None, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    ob = bpy.context.object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        ob.data.materials.append(mat)
    if bevel > 0:
        m = ob.modifiers.new("Bevel", "BEVEL")
        m.width = bevel
        m.segments = 3
        try:
            m.limit_method = "ANGLE"
        except Exception:
            pass
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    ob.rotation_euler = (0, 0, rot_z)
    return ob


def add_flat(name, size, loc, mat, parent=None, rot_z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=1)
    ob = bpy.context.object
    ob.name = name
    ob.scale = (size[0], size[1], 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    ob.rotation_euler = (0, 0, rot_z)
    return ob


def add_text(name, body, size, loc, mat, parent=None, font_path=FONT_SERIF,
             spacing=1.0, extrude=0.0045, bevel=0.0018, align_y="CENTER"):
    curve = bpy.data.curves.new(name + "Curve", "FONT")
    curve.body = body
    try:
        curve.font = bpy.data.fonts.load(font_path)
    except Exception:
        pass
    curve.size = size
    curve.space_character = spacing
    curve.extrude = extrude
    curve.bevel_depth = bevel
    curve.bevel_resolution = 2
    curve.align_x = "CENTER"
    curve.align_y = align_y
    ob = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    return ob


def add_area(name, loc, target, energy, size, color):
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.size = size
    data.color = color
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob


# ── Construction du livre ───────────────────────────────────────────────────
# Dos (spine)
add_box("Spine", (0.11, H, 0.57), (HINGE_X - 0.02, 0, 0.285), CLOTH, bevel=0.045)

# Contre-plat arrière
add_box("BackCover", (W, H, COVER_T), (0.0, 0, COVER_T / 2.0), CLOTH, bevel=0.018)

# Bloc de pages
add_box("PageBlock", (W - 0.14, H - 0.13, 0.385), (0.035, 0, 0.065 + 0.1925), PAPER, bevel=0.022)

# Tranche dorée (feuille supérieure)
add_box("GildedTop", (W - 0.16, H - 0.15, 0.012), (0.035, 0, 0.457), GOLD_SOFT, bevel=0.004)
add_box("TopSheet", (W - 0.22, H - 0.2, 0.008), (0.045, 0.012, 0.463), PAPER_TOP, bevel=0.002, rot_z=math.radians(-1.4))

# Signet qui dépasse
add_box("Ribbon", (0.085, 1.0, 0.01), (0.42, -H / 2.0 - 0.36, 0.018), RIBBON, bevel=0.003, rot_z=math.radians(4))
add_box("RibbonTail", (0.085, 0.22, 0.01), (0.39, -H / 2.0 - 0.93, 0.018), RIBBON, bevel=0.003, rot_z=math.radians(-26))

# Couverture avant (origine sur la charnière, s'étend vers +x)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
cover = bpy.context.object
cover.name = "FrontCover"
cover.scale = (W, H, COVER_T)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
cover.data.transform(Matrix.Translation(Vector((W / 2.0, 0, 0))))
cover.data.materials.append(CLOTH)
m = cover.modifiers.new("Bevel", "BEVEL")
m.width = 0.018
m.segments = 3
cover.location = (HINGE_X, 0, COVER_Z)
cover.rotation_euler = (0, 0, 0)

# Doublure intérieure (endpaper) sous la couverture
add_flat("InsideCover", (W - 0.07, H - 0.07), (W / 2.0, 0, -COVER_T / 2.0 - 0.002), ENDPAPER, parent=cover)
# Filet doré discret sur la doublure (visible livre ouvert)
for fi, (fx0, fx1, fy0, fy1, fth) in enumerate(((0.26, W - 0.26, -H / 2.0 + 0.26, H / 2.0 - 0.26, 0.010),)):
    fz = -COVER_T / 2.0 - 0.004
    add_flat("InFrameT", (fx1 - fx0, fth), ((fx0 + fx1) / 2.0, fy1, fz), GOLD, parent=cover)
    add_flat("InFrameB", (fx1 - fx0, fth), ((fx0 + fx1) / 2.0, fy0, fz), GOLD, parent=cover)
    add_flat("InFrameL", (fth, fy1 - fy0), (fx0, (fy0 + fy1) / 2.0, fz), GOLD, parent=cover)
    add_flat("InFrameR", (fth, fy1 - fy0), (fx1, (fy0 + fy1) / 2.0, fz), GOLD, parent=cover)

# Décor or : cadre double
TOP = COVER_T / 2.0 + 0.0025
INSET = 0.17
for i, (inset, thick) in enumerate(((0.17, 0.030), (0.245, 0.009))):
    x0, x1 = inset, W - inset
    y0, y1 = -H / 2.0 + inset, H / 2.0 - inset
    z = TOP + i * 0.001
    add_flat("FrameT%d" % i, (x1 - x0, thick), ((x0 + x1) / 2.0, y1, z), GOLD, parent=cover)
    add_flat("FrameB%d" % i, (x1 - x0, thick), ((x0 + x1) / 2.0, y0, z), GOLD, parent=cover)
    add_flat("FrameL%d" % i, (thick, y1 - y0), (x0, (y0 + y1) / 2.0, z), GOLD, parent=cover)
    add_flat("FrameR%d" % i, (thick, y1 - y0), (x1, (y0 + y1) / 2.0, z), GOLD, parent=cover)

# Ornements d'angle (losanges)
for cx, cy in ((0.30, H / 2.0 - 0.30), (W - 0.30, H / 2.0 - 0.30),
               (0.30, -H / 2.0 + 0.30), (W - 0.30, -H / 2.0 + 0.30)):
    add_flat("Corner", (0.055, 0.055), (cx, cy, TOP + 0.0015), GOLD, parent=cover, rot_z=math.radians(45))

# Écu (logo) en dorure
bpy.ops.mesh.primitive_plane_add(size=1)
crest = bpy.context.object
crest.name = "Crest"
crest.scale = (0.98, 0.98, 1.0)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
crest.data.materials.append(CREST)
crest.parent = cover
crest.location = (W / 2.0, 0.50, TOP + 0.002)

# Titre en dorure (vrais objets texte)
add_text("Title", "KELASI 360", 0.235, (W / 2.0, -0.16, TOP + 0.003), GOLD, parent=cover,
         spacing=1.04, extrude=0.006, bevel=0.0022)
add_text("Subtitle", "GESTION SCOLAIRE", 0.074, (W / 2.0, -0.44, TOP + 0.002), GOLD, parent=cover,
         font_path=FONT_SMALL, spacing=1.42, extrude=0.003, bevel=0.0012)
# Filet + losange sous le sous-titre
add_flat("RuleL", (0.36, 0.010), (W / 2.0 - 0.27, -0.62, TOP + 0.0015), GOLD, parent=cover)
add_flat("RuleR", (0.36, 0.010), (W / 2.0 + 0.27, -0.62, TOP + 0.0015), GOLD, parent=cover)
add_flat("RuleDiamond", (0.062, 0.062), (W / 2.0, -0.62, TOP + 0.0018), GOLD, parent=cover, rot_z=math.radians(45))
# Devise bas de couverture
add_text("Device", "ÉCOLE · ÉLÈVES · PAIEMENTS", 0.058, (W / 2.0, -1.02, TOP + 0.002), GOLD, parent=cover,
         font_path=FONT_SMALL, spacing=1.22, extrude=0.002, bevel=0.0009)

# ── Attrape-ombre (Cycles uniquement — EEVEE ne gère pas shadow catcher) ────
if scene.render.engine == eng_cycles:
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    catcher = bpy.context.object
    catcher.name = "ShadowCatcher"
    catcher.is_shadow_catcher = True

# ── Lumières ────────────────────────────────────────────────────────────────
add_area("SoftboxTop", (0.6, -0.4, 8.2), (0.0, 0, 0.3), 430, 7.0, (1.0, 0.93, 0.82))
add_area("KeyWarm", (4.0, -3.4, 5.0), (0.1, 0, 0.3), 400, 4.6, (1.0, 0.82, 0.60))
add_area("RimEmerald", (-4.4, 2.8, 3.0), (-0.4, 0, 0.3), 300, 3.2, (0.40, 0.96, 0.74))
add_area("LeftWarm", (-4.2, -3.2, 4.2), (-0.9, 0, 0.2), 260, 4.2, (1.0, 0.86, 0.68))
add_area("GoldKick", (4.8, 2.8, 2.4), (0.4, 0, 0.4), 260, 2.4, (1.0, 0.66, 0.28))

# ── Caméra ──────────────────────────────────────────────────────────────────
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 58
cam_data.sensor_width = 36
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam


def place_camera(az_deg, el_deg, dist, target, lens=None):
    if lens is not None:
        cam_data.lens = lens
    az = math.radians(az_deg)
    el = math.radians(el_deg)
    tx, ty, tz = target
    cam.location = (
        tx + dist * math.cos(el) * math.sin(az),
        ty - dist * math.cos(el) * math.cos(az),
        tz + dist * math.sin(el),
    )
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def render_to(path):
    scene.render.filepath = str(path)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print("RENDERED %s in %.1fs" % (Path(path).name, time.time() - t0))


def open_cover(e):
    """e ∈ [0,1] : ouverture de la couverture autour de la charnière."""
    drop = max(0.0, (e - 0.56) / 0.44)
    drop = drop * drop * (3 - 2 * drop)
    cover.rotation_euler = (0, math.radians(-178.0 * e), 0)
    cover.location = (HINGE_X - 0.02 * drop, 0, COVER_Z - (COVER_Z - 0.105) * drop)


# ── Modes ───────────────────────────────────────────────────────────────────
if mode == "test":
    OUT_BASE.mkdir(parents=True, exist_ok=True)
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    place_camera(-22, 36, 7.7, (0.0, -0.05, 0.20))
    render_to(OUT_BASE / ("test_hero_%s.png" % engine_pref))
    open_cover(0.55)
    place_camera(18, 47, 7.9, (-0.55, 0, 0.25), lens=46)
    render_to(OUT_BASE / ("test_open_mid_%s.png" % engine_pref))
    open_cover(1.0)
    place_camera(20, 52, 7.3, (-1.02, -0.05, 0.12), lens=46)
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 800
    render_to(OUT_BASE / ("test_open_end_%s.png" % engine_pref))
    print("TEST_DONE")

elif mode == "hero":
    out = OUT_BASE / "hero"
    out.mkdir(parents=True, exist_ok=True)
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    N = 48
    for i in range(N):
        t = i / N
        az = -22.0 + 9.0 * math.sin(math.tau * t)
        el = 36.0 + 1.5 * math.sin(2 * math.tau * t)
        dist = 7.7 + 0.10 * math.sin(2 * math.tau * t + 0.6)
        place_camera(az, el, dist, (0.0, -0.05, 0.20))
        render_to(out / ("hero_%04d.png" % (i + 1)))
    print("HERO_DONE")

elif mode == "open":
    out = OUT_BASE / "open"
    out.mkdir(parents=True, exist_ok=True)
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 800
    N = 44
    for i in range(N):
        t = i / (N - 1)
        e = 4 * t * t * t if t < 0.5 else 1 - pow(-2 * t + 2, 3) / 2
        open_cover(e)
        place_camera(16 + 4 * e, 44 + 8 * e, 8.2 - 0.9 * e, (-1.02 * e, -0.05 * e, 0.25 - 0.13 * e), lens=46)
        render_to(out / ("open_%04d.png" % (i + 1)))
    print("OPEN_DONE")

elif mode == "still":
    OUT_BASE.mkdir(parents=True, exist_ok=True)
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 1400
    place_camera(-22, 36, 7.7, (0.0, -0.05, 0.20))
    render_to(OUT_BASE / "still_hero.png")
    open_cover(1.0)
    scene.render.resolution_x = 1650
    scene.render.resolution_y = 1200
    place_camera(20, 52, 7.3, (-1.02, -0.05, 0.12), lens=46)
    render_to(OUT_BASE / "still_open.png")
    print("STILL_DONE")
