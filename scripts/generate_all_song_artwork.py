#!/usr/bin/env python3
"""
QCoach Studio — UAT Correction 04 R1 Semantic Per-Song Artwork Generator & Auditor
Generates 221 meaningfully distinct, thematically grounded local artworks (WebP + PNG),
explicit art_concepts.json and art_concepts.csv mapping songId -> title -> visualConcept -> assetPath,
validates 100% uniqueness (paths + WebP/PNG SHA-256 hashes), preserves 3 flagship AI artworks
and 4 category artworks, and renders 7 readable contact sheets.
"""
import csv
import hashlib
import json
import math
import os
import re
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PACKS_DIR = os.path.join(ROOT, 'packs')
ART_DIR = os.path.join(ROOT, 'assets', 'artwork')
EV_DIR = os.path.join(ROOT, 'UAT_CORRECTION_04_R1_VISUAL_EVIDENCE')
LEGACY_C04_EV_DIR = os.path.join(ROOT, 'UAT_CORRECTION_04_VISUAL_EVIDENCE')
os.makedirs(ART_DIR, exist_ok=True)
os.makedirs(EV_DIR, exist_ok=True)
os.makedirs(LEGACY_C04_EV_DIR, exist_ok=True)

PRESERVED_SONGS = {
    'xmas-o-holy-night': {
        'assetId': 'song_o_holy_night',
        'webp': './assets/artwork/song_o_holy_night.webp',
        'png': './assets/artwork/song_o_holy_night.png',
        'alt': 'O Holy Night — serene radiant star over quiet Bethlehem rooftops',
        'theme': 'nativity_starlight',
        'artConcept': 'Serene midnight sky over quiet Bethlehem stone rooftops illuminated by a single radiant golden star',
        'isSacred': True
    },
    'xmas-first-noel': {
        'assetId': 'song_the_first_noel',
        'webp': './assets/artwork/song_the_first_noel.webp',
        'png': './assets/artwork/song_the_first_noel.png',
        'alt': 'The First Noel — starlight over peaceful Bethlehem shepherds and flock',
        'theme': 'shepherds_starlight',
        'artConcept': 'Peaceful shepherds and resting sheep on a Bethlehem hillside gazing up at the guiding star',
        'isSacred': True
    },
    'xmas-angels-from-realms': {
        'assetId': 'song_angels_from_the_realms_of_glory',
        'webp': './assets/artwork/song_angels_from_the_realms_of_glory.webp',
        'png': './assets/artwork/song_angels_from_the_realms_of_glory.png',
        'alt': 'Angels from the Realms of Glory — dignified celestial angels heralding over twilight hills',
        'theme': 'celestial_herald',
        'artConcept': 'Dignified celestial angels heralding from luminous amber clouds above quiet twilight hills',
        'isSacred': True
    }
}

EMBEDDED_STARTER_SONGS = [
    {'id': 'song-where-can-i-go-001', 'title': 'Where Can I Go', 'artist': 'Sword of the Spirit Worship', 'category': 'English Worship'},
    {'id': 'song-amazing-grace-waltz-002', 'title': 'Amazing Grace (3/4 Waltz)', 'artist': 'Traditional Acoustic', 'category': 'English Hymn'},
    {'id': 'song-island-breeze-68-003', 'title': 'Morning Lighthouse (6/8)', 'artist': 'QCoach Island Sessions', 'category': 'Acoustic Folk'},
    {'id': 'sots-holy-holy-holy-lord', 'title': 'Holy, Holy, Holy Lord (All Hail)', 'artist': 'Sword of the Spirit Worship', 'category': 'English Worship'},
    {'id': 'sots-create-in-me-psalm51', 'title': 'Create in Me (Psalm 51)', 'artist': 'Sword of the Spirit Worship', 'category': 'English Worship'}
]

# 24 semantically distinct visual scenes with clear sacred vs non-sacred separation
SCENE_CATALOGUE = [
    # (scene_id, sacred_only, keywords, concept_template)
    ('lighthouse_beacon', False, ['lighthouse', 'beacon', 'harbor', 'port', 'island', 'breeze', 'sail', 'anchor'], 'Coastal lighthouse beam sweeping over twilight harbor waters'),
    ('star_bethlehem', True, ['noel', 'bethlehem', 'manger', 'christmas', 'navidad', 'silent night', 'holy night', 'little town'], 'Radiant winter star shining down on quiet stone village hills'),
    ('shepherd_pasture', False, ['shepherd', 'flock', 'sheep', 'pasture', 'meadow', 'field', 'green', 'valley'], 'Quiet sunlit pasture hillside with winding creek and cypress silhouettes'),
    ('calvary_sunrise', True, ['cross', 'krus', 'calvary', 'golgotha', 'blood', 'lahu', 'kurbaan', 'sacrament', 'passion'], 'Dignified wooden cross silhouetted against a warm breaking dawn'),
    ('living_river', False, ['river', 'stream', 'water', 'fountain', 'well', 'rain', 'flow', 'dariya', 'brook'], 'Flowing moonlit river winding through terraced valley banks'),
    ('ocean_waves', False, ['ocean', 'sea', 'wave', 'sagar', 'lehron', 'shore', 'deep', 'tide', 'storm'], 'Layered rolling ocean swells under a luminous horizon moon'),
    ('mountain_peak', False, ['mountain', 'hill', 'rock', 'chattan', 'fortress', 'tower', 'refuge', 'uncha', 'peak', 'summit'], 'Sunlit alpine granite peaks rising above mist-filled ridges'),
    ('soaring_dove', False, ['dove', 'spirit', 'aatma', 'atmya', 'wings', 'eagle', 'bird', 'soar', 'wind', 'breath', 'saans'], 'Graceful white wings soaring across an expansive twilight sky'),
    ('golden_diya', False, ['diya', 'lamp', 'lantern', 'candle', 'light', 'prakash', 'roshan', 'shine', 'fire', 'flame', 'glow'], 'Warm clay oil lamp casting concentric golden ripples of light'),
    ('bread_and_wheat', False, ['bread', 'wheat', 'harvest', 'vine', 'vineyard', 'grain', 'table', 'feast', 'cup'], 'Golden wheat sheaves arching beneath a warm harvest moon'),
    ('lotus_pond', False, ['lotus', 'bloom', 'flower', 'rose', 'lily', 'garden', 'spring', 'blossom', 'pushpa'], 'Opening lotus petals resting on calm reflective pond water'),
    ('cathedral_bell', True, ['bell', 'chime', 'cathedral', 'sanctuary', 'altar', 'ave', 'maria', 'mauli', 'hymn', 'psalm'], 'Bronze sanctuary bell framed inside an arched stone belfry'),
    ('acoustic_ukulele', False, ['ukulele', 'guitar', 'strum', 'chord', 'strings', 'harp', 'lyre', 'music', 'song', 'geet', 'gaan', 'melody', 'sing'], 'Warm acoustic wooden soundhole with vibrating golden strings'),
    ('open_psalter', False, ['book', 'word', 'scripture', 'psalm', 'story', 'voice', 'speak', 'proclaim', 'tell', 'truth', 'name', 'naam'], 'Open illuminated songbook with curved musical staff ribbons rising'),
    ('cedar_forest', False, ['tree', 'cedar', 'forest', 'wood', 'oak', 'branch', 'olive', 'leaf', 'shade', 'shelter'], 'Layered evergreen cedar silhouettes against an amber evening mist'),
    ('compass_journey', False, ['way', 'path', 'road', 'marg', 'rasta', 'walk', 'guide', 'lead', 'follow', 'journey', 'home', 'go', 'step'], 'Golden trail winding toward a glowing distant horizon pass'),
    ('dawn_sunburst', False, ['morning', 'dawn', 'sunrise', 'day', 'new', 'arise', 'awake', 'joy', 'anand', 'glory', 'mahima', 'hosanna', 'hallelujah', 'praise', 'stuti'], 'Warm sunburst breaking over layered terracotta horizon ridges'),
    ('night_constellation', False, ['night', 'star', 'sky', 'heaven', 'swarg', 'aakash', 'moon', 'dream', 'sleep', 'peace', 'shanti', 'still', 'rest', 'vishram'], 'Crescent moon and serene constellation arc over peaceful hills'),
    ('royal_diadem', True, ['king', 'raja', 'crown', 'throne', 'majesty', 'reign', 'almighty', 'sovereign', 'victor', 'conqueror', 'mahan'], 'Dignified royal diadem resting inside a luminous warm medallion'),
    ('temple_courtyard', True, ['aradhana', 'prarthana', 'bhajan', 'worship', 'devotion', 'charan', 'charani', 'namo', 'vandana', 'guru'], 'Ornate Indian sanctuary archway glowing with warm courtyard light'),
    ('campfire_folk', False, ['folk', 'friend', 'together', 'bind', 'welcome', 'gather', 'community', 'circle', 'love', 'pyaar', 'prem', 'heart', 'dil', 'hruday'], 'Warm glowing hearth embers rising into a starry evening sky'),
    ('rain_rainbow', False, ['grace', 'krupa', 'mercy', 'blessing', 'aashish', 'promise', 'hope', 'aasha', 'heal', 'changai', 'forgive', 'kshama'], 'Luminous prism arc spanning gentle rain-washed valley hills'),
    ('stone_bridge', False, ['bridge', 'door', 'gate', 'open', 'near', 'beside', 'with', 'always', 'forever', 'sada', 'sarvada'], 'Arched stone footbridge reflected in still golden twilight water'),
    ('drummer_rhythm', False, ['drum', 'drummer', 'march', 'chant', 'shout', 'dance', 'clap', 'taalya', 'beat', 'rhythm', 'victory', 'jai'], 'Concentric acoustic percussion rings radiating warm amber resonance')
]

PALETTES = [
    ((20, 26, 48), (58, 46, 76), (245, 178, 52), (182, 114, 58), (22, 18, 16), (250, 238, 214)),
    ((40, 22, 16), (118, 58, 28), (246, 168, 56), (212, 108, 48), (26, 16, 12), (252, 236, 206)),
    ((16, 40, 50), (46, 88, 96), (242, 180, 68), (114, 174, 168), (14, 26, 32), (244, 240, 224)),
    ((44, 20, 32), (114, 50, 58), (246, 186, 80), (204, 124, 96), (30, 15, 22), (252, 238, 220)),
    ((22, 38, 26), (62, 94, 60), (240, 176, 60), (142, 178, 114), (16, 26, 18), (246, 242, 224)),
    ((30, 24, 48), (80, 56, 98), (248, 196, 88), (172, 130, 188), (20, 16, 34), (250, 240, 226)),
    ((52, 32, 18), (138, 82, 38), (250, 204, 94), (216, 142, 74), (34, 20, 12), (254, 244, 222)),
    ((14, 30, 48), (36, 74, 108), (244, 188, 72), (112, 168, 206), (12, 22, 34), (242, 244, 250)),
    ((46, 26, 22), (124, 68, 44), (242, 174, 62), (190, 128, 88), (28, 18, 14), (250, 236, 212)),
    ((26, 36, 44), (72, 96, 110), (238, 184, 76), (154, 178, 186), (18, 24, 30), (246, 242, 232)),
]


def is_sacred_song(song):
    hay = f"{song.get('id', '')} {song.get('title', '')} {song.get('artist', '')} {song.get('category', '')} {song.get('mediaFormat', '')}".lower()
    return any(k in hay for k in (
        'worship', 'gospel', 'hymn', 'christmas', 'xmas', 'catholic', 'sots', 'christian',
        'jesus', 'yeshu', 'christ', 'khrist', 'prabhu', 'lord', 'god', 'psalm', 'maria',
        'hosanna', 'hallelujah', 'krus', 'cross', 'grace', 'aatma', 'aradhana', 'stuti'
    ))


def assign_scene_and_concept(song):
    sacred = is_sacred_song(song)
    title_l = str(song.get('title', '')).lower()
    digest = hashlib.sha256((song['id'] + '|' + title_l).encode('utf-8')).digest()

    eligible = [sc for sc in SCENE_CATALOGUE if (sacred or not sc[1])]
    matched = [sc for sc in eligible if any(kw in title_l for kw in sc[2])]
    chosen = matched[digest[0] % len(matched)] if matched else eligible[digest[0] % len(eligible)]
    scene_id, _, _, base_concept = chosen
    concept = f"{song.get('title', song['id'])}: {base_concept}"
    return scene_id, concept, sacred


def lerp(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))


def draw_star(draw, cx, cy, outer_r, inner_r, pts_n, fill):
    pts = []
    for i in range(pts_n * 2):
        a = -math.pi / 2 + i * math.pi / pts_n
        r = outer_r if i % 2 == 0 else inner_r
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    draw.polygon(pts, fill=fill)


def render_scene_image(song, scene_id):
    S = 512
    digest = hashlib.sha256((song['id'] + '|' + scene_id + '|' + song.get('title', '')).encode('utf-8')).digest()
    pal = PALETTES[digest[1] % len(PALETTES)]
    sr, sg, sb = (digest[2] % 19) - 9, (digest[3] % 19) - 9, (digest[4] % 19) - 9
    def tw(c, m=1.0):
        return tuple(max(8, min(248, int(c[i] + [sr, sg, sb][i] * m))) for i in range(3))

    sky_top, sky_bot, accent, sec, fg, hi = tw(pal[0], .8), tw(pal[1]), tw(pal[2], .5), tw(pal[3], .7), tw(pal[4], .5), tw(pal[5], .4)
    img = Image.new('RGB', (S, S), sky_top)
    draw = ImageDraw.Draw(img, 'RGBA')

    for y in range(S):
        draw.line([(0, y), (S, y)], fill=lerp(sky_top, sky_bot, y / (S - 1)))

    gx = int(S * (0.26 + (digest[5] / 255.0) * 0.48))
    gy = int(S * (0.18 + (digest[6] / 255.0) * 0.24))
    for r in range(210, 12, -16):
        a = int(32 * (1 - r / 220.0) ** 1.4)
        draw.ellipse([gx - r, gy - r, gx + r, gy + r], fill=(accent[0], accent[1], accent[2], a))

    # Subtle stars/particles
    for m in range(10 + (digest[7] % 14)):
        mx = int(((digest[(8 + m) % 32] * 37 + m * 71) % (S - 50)) + 25)
        my = int(((digest[(12 + m) % 32] * 29 + m * 43) % int(S * 0.52)) + 20)
        draw.ellipse([mx - 2, my - 2, mx + 2, my + 2], fill=(hi[0], hi[1], hi[2], 135))

    cx = int(S * (0.44 + (digest[14] / 255.0) * 0.12))
    cy = int(S * (0.46 + (digest[15] / 255.0) * 0.08))
    hy = int(S * (0.68 + (digest[10] / 255.0) * 0.06))
    phase = (digest[11] / 255.0) * math.tau

    # Horizon terrain base (customized per scene)
    hill = [(0, S)] + [(x, hy + int(math.sin(x / 105.0 + phase) * 20)) for x in range(0, S + 16, 16)] + [(S, S)]
    draw.polygon(hill, fill=(fg[0], fg[1], fg[2], 235))

    if scene_id == 'lighthouse_beacon':
        draw.polygon([(cx - 8, cy - 86), (0, cy - 150), (0, cy - 20)], fill=(accent[0], accent[1], accent[2], 95))
        draw.polygon([(cx + 8, cy - 86), (S, cy - 150), (S, cy - 20)], fill=(accent[0], accent[1], accent[2], 95))
        draw.polygon([(cx - 26, hy + 20), (cx - 14, cy - 72), (cx + 14, cy - 72), (cx + 26, hy + 20)], fill=hi)
        draw.rectangle([cx - 18, cy - 96, cx + 18, cy - 72], fill=accent)
        draw.polygon([(cx - 22, cy - 96), (cx, cy - 118), (cx + 22, cy - 96)], fill=sec)
        for i in range(4):
            wy = hy + 36 + i * 22
            draw.line([(20, wy), (S - 20, wy)], fill=(hi[0], hi[1], hi[2], 120 - i * 20), width=4)
    elif scene_id == 'star_bethlehem':
        for k in range(5):
            rx = int(S * (0.18 + k * 0.16))
            draw.polygon([(gx, gy), (rx - 20, S), (rx + 20, S)], fill=(accent[0], accent[1], accent[2], 28))
        draw_star(draw, gx, gy, 56, 15, 8, hi)
        for bx in [70, 150, 240, 330, 410]:
            bh = 55 + ((bx * digest[16]) % 45)
            draw.rectangle([bx, hy - bh + 40, bx + 54, S], fill=(sec[0], sec[1], sec[2], 220))
            draw.rectangle([bx + 18, hy - bh + 58, bx + 32, hy - bh + 74], fill=accent)
    elif scene_id == 'shepherd_pasture':
        draw.ellipse([gx - 34, gy - 34, gx + 34, gy + 34], fill=hi)
        # Rolling verdant hills + cypress trees
        hill2 = [(0, S)] + [(x, hy - 35 + int(math.sin(x / 85.0 + 1.2) * 22)) for x in range(0, S + 16, 16)] + [(S, S)]
        draw.polygon(hill2, fill=(sec[0], sec[1], sec[2], 170))
        draw.polygon(hill, fill=(fg[0], fg[1], fg[2], 240))
        for tx in [115, 148, 370, 402]:
            draw.ellipse([tx - 12, hy - 95, tx + 12, hy + 10], fill=fg)
        draw.line([(cx - 40, S), (cx + 12, hy + 8), (cx + 75, hy - 18)], fill=(accent[0], accent[1], accent[2], 160), width=14)
    elif scene_id == 'calvary_sunrise':
        draw.ellipse([cx - 86, cy - 42, cx + 86, cy + 130], fill=(accent[0], accent[1], accent[2], 115))
        draw.rounded_rectangle([cx - 11, cy - 88, cx + 11, cy + 128], radius=4, fill=hi)
        draw.rounded_rectangle([cx - 64, cy - 34, cx + 64, cy - 12], radius=4, fill=hi)
    elif scene_id == 'living_river':
        draw.ellipse([gx - 38, gy - 38, gx + 38, gy + 38], fill=hi)
        for i in range(7):
            wy = hy - 10 + i * 24
            pts = [(x, wy + int(math.sin(x / 42.0 + i * 0.8 + phase) * 10)) for x in range(0, S + 16, 16)]
            draw.line(pts, fill=(hi[0], hi[1], hi[2], 175 - i * 18), width=6)
    elif scene_id == 'ocean_waves':
        draw.ellipse([gx - 46, gy - 46, gx + 46, gy + 46], fill=accent)
        for w in range(5):
            wy = hy - 40 + w * 38
            poly = [(0, S)] + [(x, wy + int(math.sin(x / 38.0 + w * 1.3 + phase) * 16)) for x in range(0, S + 12, 12)] + [(S, S)]
            col = lerp(sec, fg, w / 4.0)
            draw.polygon(poly, fill=(col[0], col[1], col[2], 230))
    elif scene_id == 'mountain_peak':
        draw.polygon([(20, S), (cx - 55, 145), (cx + 115, S)], fill=fg)
        draw.polygon([(cx - 55, 145), (cx + 115, S), (cx + 18, S)], fill=(accent[0], accent[1], accent[2], 155))
        draw.polygon([(cx - 110, S), (cx + 92, 185), (S - 10, S)], fill=(sec[0], sec[1], sec[2], 205))
        draw.ellipse([gx - 28, gy - 28, gx + 28, gy + 28], fill=hi)
    elif scene_id == 'soaring_dove':
        draw.ellipse([cx - 92, cy - 92, cx + 92, cy + 92], outline=(accent[0], accent[1], accent[2], 110), width=5)
        draw.polygon([(cx, cy + 16), (cx - 116, cy - 56), (cx - 42, cy + 32)], fill=hi)
        draw.polygon([(cx, cy + 16), (cx + 114, cy - 66), (cx + 40, cy + 28)], fill=hi)
        draw.ellipse([cx - 20, cy - 2, cx + 20, cy + 34], fill=accent)
    elif scene_id == 'golden_diya':
        draw.chord([cx - 86, cy + 36, cx + 86, cy + 132], start=0, end=180, fill=sec)
        draw.polygon([(cx, cy - 88), (cx - 44, cy + 36), (cx, cy + 62), (cx + 44, cy + 36)], fill=accent)
        draw.polygon([(cx, cy - 48), (cx - 20, cy + 30), (cx, cy + 44), (cx + 20, cy + 30)], fill=hi)
    elif scene_id == 'bread_and_wheat':
        draw.ellipse([cx - 80, cy - 80, cx + 80, cy + 80], fill=(accent[0], accent[1], accent[2], 70))
        for ang in (-0.38, -0.14, 0.14, 0.38):
            x2 = cx + int(math.sin(ang) * 145)
            y2 = hy - int(math.cos(ang) * 185)
            draw.line([(cx, hy + 40), (x2, y2)], fill=hi, width=5)
            for k in range(4):
                px = int(cx + (x2 - cx) * (0.55 + k * 0.13))
                py = int(hy + 40 + (y2 - hy - 40) * (0.55 + k * 0.13))
                draw.ellipse([px - 10, py - 18, px + 10, py + 18], fill=accent)
    elif scene_id == 'lotus_pond':
        for ang in (-52, -26, 0, 26, 52):
            rad = math.radians(ang)
            px = cx + int(math.sin(rad) * 76)
            py = cy + 24 - int(math.cos(rad) * 86)
            draw.polygon([(cx, cy + 52), (px - 22, py + 18), (px, py - 24), (px + 22, py + 18)], fill=accent if ang != 0 else hi)
        for i in range(4):
            draw.ellipse([cx - 110 - i * 18, hy + 18 + i * 14, cx + 110 + i * 18, hy + 38 + i * 14], outline=(hi[0], hi[1], hi[2], 120 - i * 24), width=3)
    elif scene_id == 'cathedral_bell':
        draw.chord([cx - 108, cy - 112, cx + 108, cy + 108], start=180, end=360, outline=hi, width=6)
        draw.line([(cx - 108, cy), (cx - 108, S)], fill=hi, width=6)
        draw.line([(cx + 108, cy), (cx + 108, S)], fill=hi, width=6)
        draw.polygon([(cx - 48, cy + 44), (cx - 34, cy - 42), (cx + 34, cy - 42), (cx + 48, cy + 44)], fill=accent)
        draw.ellipse([cx - 14, cy + 36, cx + 14, cy + 64], fill=hi)
    elif scene_id == 'acoustic_ukulele':
        draw.ellipse([cx - 88, cy - 88, cx + 88, cy + 88], fill=(sec[0], sec[1], sec[2], 215), outline=hi, width=6)
        draw.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=fg, outline=accent, width=5)
        for s_i in (-24, -8, 8, 24):
            draw.line([(cx + s_i, 36), (cx + s_i, S - 36)], fill=(hi[0], hi[1], hi[2], 200), width=3)
    elif scene_id == 'open_psalter':
        draw.polygon([(cx - 138, cy + 64), (cx - 122, cy - 46), (cx, cy - 20), (cx, cy + 84)], fill=hi)
        draw.polygon([(cx + 138, cy + 64), (cx + 122, cy - 46), (cx, cy - 20), (cx, cy + 84)], fill=(hi[0], hi[1], hi[2], 225))
        draw.line([(cx, cy - 20), (cx, cy + 84)], fill=fg, width=5)
        for st in range(3):
            pts = [(x, cy - 75 - st * 14 + int(math.sin(x / 48.0 + phase) * 14)) for x in range(80, S - 80, 16)]
            draw.line(pts, fill=accent, width=3)
    elif scene_id == 'cedar_forest':
        draw.ellipse([gx - 42, gy - 42, gx + 42, gy + 42], fill=hi)
        for tx, th, tw_w in [(90, 200, 52), (175, 250, 62), (275, 225, 58), (370, 265, 66), (445, 190, 48)]:
            draw.polygon([(tx, S - th), (tx - tw_w, S), (tx + tw_w, S)], fill=fg)
            draw.polygon([(tx, S - th), (tx, S), (tx + tw_w // 2, S)], fill=(sec[0], sec[1], sec[2], 130))
    elif scene_id == 'compass_journey':
        draw.ellipse([cx - 52, hy - 52, cx + 52, hy + 52], fill=hi)
        draw.polygon([(cx - 14, hy), (cx + 14, hy), (cx + 130, S), (cx - 130, S)], fill=(accent[0], accent[1], accent[2], 195))
        draw_star(draw, cx, gy, 36, 11, 4, hi)
    elif scene_id == 'dawn_sunburst':
        for rr in (112, 82, 52):
            draw.ellipse([cx - rr, hy - rr + 16, cx + rr, hy + rr + 16], fill=(accent[0], accent[1], accent[2], 75))
        draw.ellipse([cx - 42, hy - 26, cx + 42, hy + 58], fill=hi)
        for deg in range(-165, -10, 18):
            rad = math.radians(deg)
            draw.line([(cx + math.cos(rad) * 58, hy + 16 + math.sin(rad) * 58),
                       (cx + math.cos(rad) * 165, hy + 16 + math.sin(rad) * 165)], fill=(hi[0], hi[1], hi[2], 145), width=5)
    elif scene_id == 'night_constellation':
        draw.ellipse([cx - 58, gy - 10, cx + 58, gy + 106], fill=hi)
        draw.ellipse([cx - 32, gy - 22, cx + 76, gy + 86], fill=sky_top)
        pts = [(95, 165), (175, 115), (275, 138), (355, 95), (425, 155)]
        draw.line(pts, fill=(accent[0], accent[1], accent[2], 150), width=3)
        for px, py in pts:
            draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=hi)
    elif scene_id == 'royal_diadem':
        draw.ellipse([cx - 102, cy - 102, cx + 102, cy + 102], outline=(accent[0], accent[1], accent[2], 100), width=4)
        pts = [(cx - 90, cy + 44), (cx - 104, cy - 34), (cx - 44, cy + 6), (cx, cy - 64), (cx + 44, cy + 6), (cx + 104, cy - 34), (cx + 90, cy + 44)]
        draw.polygon(pts, fill=accent, outline=hi)
        draw.rounded_rectangle([cx - 90, cy + 42, cx + 90, cy + 64], radius=7, fill=hi)
    elif scene_id == 'temple_courtyard':
        draw.chord([cx - 115, cy - 115, cx + 115, cy + 115], start=180, end=360, fill=(sec[0], sec[1], sec[2], 180))
        draw.rectangle([cx - 115, cy, cx + 115, S], fill=(fg[0], fg[1], fg[2], 225))
        draw.polygon([(cx, cy - 92), (cx - 66, cy - 16), (cx - 66, cy + 92), (cx + 66, cy + 92), (cx + 66, cy - 16)], fill=accent)
        draw.polygon([(cx, cy - 62), (cx - 38, cy - 12), (cx - 38, cy + 92), (cx + 38, cy + 92), (cx + 38, cy - 12)], fill=hi)
    elif scene_id == 'campfire_folk':
        draw.polygon([(cx, cy - 58), (cx - 56, hy + 20), (cx + 56, hy + 20)], fill=accent)
        draw.polygon([(cx, cy - 18), (cx - 30, hy + 20), (cx + 30, hy + 20)], fill=hi)
        draw.line([(cx - 68, hy + 30), (cx + 68, hy + 6)], fill=sec, width=14)
        draw.line([(cx - 68, hy + 6), (cx + 68, hy + 30)], fill=sec, width=14)
    elif scene_id == 'rain_rainbow':
        for i, col in enumerate([accent, hi, sec]):
            r = 150 - i * 24
            draw.arc([cx - r, hy - r, cx + r, hy + r], start=180, end=360, fill=col, width=12)
    elif scene_id == 'stone_bridge':
        draw.rectangle([40, hy - 34, S - 40, hy + 16], fill=sec)
        draw.chord([cx - 92, hy - 18, cx + 92, hy + 130], start=180, end=360, fill=sky_bot)
        draw.ellipse([gx - 34, gy - 34, gx + 34, gy + 34], fill=hi)
        for i in range(4):
            draw.line([(80, hy + 46 + i * 20), (S - 80, hy + 46 + i * 20)], fill=(hi[0], hi[1], hi[2], 125 - i * 22), width=3)
    else:  # drummer_rhythm
        for r in (135, 102, 70, 38):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=accent if r > 70 else hi, width=7)
        draw.ellipse([cx - 24, cy - 24, cx + 24, cy + 24], fill=hi)

    return img


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    songs_by_id = {}
    for fn in sorted(os.listdir(PACKS_DIR)):
        if not fn.endswith('.json') or fn.startswith('syllabus') or fn == 'manifest.json':
            continue
        pack = json.load(open(os.path.join(PACKS_DIR, fn), encoding='utf-8'))
        for s in pack.get('songs', pack if isinstance(pack, list) else []):
            if s['id'] not in songs_by_id:
                songs_by_id[s['id']] = s
    for es in EMBEDDED_STARTER_SONGS:
        if es['id'] not in songs_by_id:
            songs_by_id[es['id']] = es

    all_ids = sorted(songs_by_id.keys())
    manifest = {
        'schemaVersion': '2.1',
        'generatedAt': '2026-12-04',
        'totalSongs': len(all_ids),
        'categories': {
            'marathi': {'assetId': 'cat_marathi', 'webp': './assets/artwork/cat_marathi.webp', 'png': './assets/artwork/cat_marathi.png', 'alt': 'Marathi Sargam and devotional music illustration'},
            'hindi': {'assetId': 'cat_hindi', 'webp': './assets/artwork/cat_hindi.webp', 'png': './assets/artwork/cat_hindi.png', 'alt': 'Hindi devotional and acoustic music illustration'},
            'english': {'assetId': 'cat_english', 'webp': './assets/artwork/cat_english.webp', 'png': './assets/artwork/cat_english.png', 'alt': 'English acoustic songbook and staff notation illustration'},
            'others': {'assetId': 'cat_others', 'webp': './assets/artwork/cat_others.webp', 'png': './assets/artwork/cat_others.png', 'alt': 'Cross-cultural world music illustration'}
        },
        'songs': {},
        'fallbackPolicy': 'error_only_category_fallback'
    }

    seen_wp, seen_pn, seen_wh, seen_ph = set(), set(), set(), set()
    concepts = []
    contact_items = []
    scene_counts = {}

    for sid in all_ids:
        song = songs_by_id[sid]
        title = song.get('title', sid)
        if sid in PRESERVED_SONGS:
            entry = dict(PRESERVED_SONGS[sid])
            webp_disk = os.path.join(ROOT, entry['webp'].lstrip('./'))
            png_disk = os.path.join(ROOT, entry['png'].lstrip('./'))
            im_thumb = Image.open(png_disk).convert('RGB').resize((128, 128), Image.Resampling.LANCZOS)
            scene_id = entry['theme']
            art_concept = entry['artConcept']
            sacred = entry['isSacred']
        else:
            safe_slug = re.sub(r'[^a-z0-9_-]+', '_', sid.lower())
            asset_id = f'song_{safe_slug}'
            scene_id, art_concept, sacred = assign_scene_and_concept(song)
            img512 = render_scene_image(song, scene_id)
            webp_rel = f'./assets/artwork/{asset_id}.webp'
            png_rel = f'./assets/artwork/{asset_id}.png'
            webp_disk = os.path.join(ART_DIR, f'{asset_id}.webp')
            png_disk = os.path.join(ART_DIR, f'{asset_id}.png')
            img512.resize((256, 256), Image.Resampling.LANCZOS).save(webp_disk, 'WEBP', quality=80, method=5)
            im_thumb = img512.resize((128, 128), Image.Resampling.LANCZOS)
            im_thumb.save(png_disk, 'PNG', optimize=True)
            entry = {
                'assetId': asset_id,
                'webp': webp_rel,
                'png': png_rel,
                'alt': art_concept,
                'theme': scene_id,
                'artConcept': art_concept,
                'isSacred': sacred
            }

        wh, ph = sha256_file(webp_disk), sha256_file(png_disk)
        assert entry['webp'] not in seen_wp and entry['png'] not in seen_pn
        assert wh not in seen_wh and ph not in seen_ph
        seen_wp.add(entry['webp']); seen_pn.add(entry['png'])
        seen_wh.add(wh); seen_ph.add(ph)

        entry['title'] = title
        entry['webpSha256'] = wh
        entry['pngSha256'] = ph
        manifest['songs'][sid] = entry
        scene_counts[scene_id] = scene_counts.get(scene_id, 0) + 1
        concepts.append({
            'songId': sid,
            'title': title,
            'isSacred': sacred,
            'sceneId': scene_id,
            'visualConcept': art_concept,
            'webpPath': entry['webp'],
            'pngPath': entry['png']
        })
        contact_items.append((sid, title, im_thumb))

    with open(os.path.join(ART_DIR, 'artwork-manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
    with open(os.path.join(ART_DIR, 'art_concepts.json'), 'w', encoding='utf-8') as f:
        json.dump(concepts, f, indent=2)
    with open(os.path.join(ART_DIR, 'art_concepts.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['songId', 'title', 'isSacred', 'sceneId', 'visualConcept', 'webpPath', 'pngPath'])
        w.writeheader()
        w.writerows(concepts)

    # Generate 7 contact sheets (36 per page = 7 pages for 221 songs) in BOTH evidence dirs
    per_page, cols = 36, 6
    pages = (len(contact_items) + per_page - 1) // per_page
    for p_idx in range(pages):
        batch = contact_items[p_idx * per_page:(p_idx + 1) * per_page]
        rows = (len(batch) + cols - 1) // cols
        cw, ch = 152, 168
        sheet = Image.new('RGB', (24 + cols * cw, 56 + rows * ch), (24, 19, 16))
        d = ImageDraw.Draw(sheet)
        d.text((24, 16), f'QCoach Studio C04 R1 Semantic Artwork Contact Sheet - Page {p_idx + 1}/{pages} ({len(batch)} songs)', fill=(245, 239, 230))
        for i, (sid, title, im_t) in enumerate(batch):
            r, c = i // cols, i % cols
            x, y = 24 + c * cw, 52 + r * ch
            sheet.paste(im_t, (x, y))
            d.text((x, y + 132), sid[:20], fill=(245, 176, 49))
            d.text((x, y + 146), title[:20], fill=(215, 205, 192))
        for target_dir in (EV_DIR, LEGACY_C04_EV_DIR):
            sheet.save(os.path.join(target_dir, f'artwork_contact_sheet_page_{p_idx + 1}.png'), 'PNG', optimize=True)

    print(f'SUCCESS: {len(all_ids)}/221 songs across {len(scene_counts)} distinct semantic scenes, '
          f'{len(seen_wh)} unique WebP hashes, {len(seen_ph)} unique PNG hashes, {pages} contact sheets.')


def verify_existing_only():
    import sys
    manifest_path = os.path.join(ART_DIR, 'artwork-manifest.json')
    concepts_json = os.path.join(ART_DIR, 'art_concepts.json')
    concepts_csv = os.path.join(ART_DIR, 'art_concepts.csv')
    assert os.path.exists(manifest_path), 'Missing artwork-manifest.json'
    assert os.path.exists(concepts_json), 'Missing art_concepts.json'
    assert os.path.exists(concepts_csv), 'Missing art_concepts.csv'

    manifest = json.load(open(manifest_path, encoding='utf-8'))
    concepts = json.load(open(concepts_json, encoding='utf-8'))
    songs = manifest.get('songs', {})
    assert len(songs) == 221, f'Expected 221 songs in manifest, got {len(songs)}'
    assert len(concepts) == 221, f'Expected 221 entries in art_concepts.json, got {len(concepts)}'

    seen_wp, seen_pn, seen_wh, seen_ph = set(), set(), set(), set()
    for sid, entry in sorted(songs.items()):
        wp = os.path.join(ROOT, entry['webp'].lstrip('./'))
        pn = os.path.join(ROOT, entry['png'].lstrip('./'))
        assert os.path.exists(wp), f'Missing WebP: {entry["webp"]}'
        assert os.path.exists(pn), f'Missing PNG: {entry["png"]}'
        wh = sha256_file(wp)
        ph = sha256_file(pn)
        assert wh == entry['webpSha256'], f'WebP SHA-256 mismatch for {sid}'
        assert ph == entry['pngSha256'], f'PNG SHA-256 mismatch for {sid}'
        assert entry['webp'] not in seen_wp and entry['png'] not in seen_pn
        assert wh not in seen_wh and ph not in seen_ph
        seen_wp.add(entry['webp']); seen_pn.add(entry['png'])
        seen_wh.add(wh); seen_ph.add(ph)

    for page in range(1, 8):
        cs = os.path.join(EV_DIR, f'artwork_contact_sheet_page_{page}.png')
        assert os.path.exists(cs), f'Missing contact sheet page {page}'

    print(f'OK (read-only --check): 221/221 songs verified, 221 unique WebP hashes, 221 unique PNG hashes, 7 contact sheets present, 0 files modified.')


if __name__ == '__main__':
    import sys
    if '--check' in sys.argv:
        verify_existing_only()
    else:
        main()

