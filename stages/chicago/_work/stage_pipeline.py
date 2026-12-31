#!/usr/bin/env python3
"""
Chicago Street Fight (Night) — AAA Stage Layer, Lighting, FX & QC Pipeline.
"""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops

ROOT = "/workspace/street-fighter-game/game/stages/chicago"
RAW = os.path.join(ROOT, "_work", "raw")
LAYERS = os.path.join(ROOT, "layers")
FX_STEAM = os.path.join(ROOT, "fx", "steam")
FX_RAIN = os.path.join(ROOT, "fx", "rain")
QC = os.path.join(ROOT, "_qc")
CROPS = os.path.join(QC, "crops")
GIFS = os.path.join(QC, "gif")

W, H = 1920, 1080
GROUND_Y = 918  # game.js GROUND=612 at 1280x720 -> 612 * 1.5 = 918 at 1920x1080


def chroma_key_green(img_rgb: Image.Image, low_t=14.0, high_t=46.0, despill_strength=1.0) -> Image.Image:
    """Clean chroma-key green removal with aggressive edge/interior green despill."""
    arr = np.array(img_rgb.convert("RGB"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    max_rb = np.maximum(r, b)
    g_excess = g - max_rb

    alpha = np.clip((high_t - g_excess) / (high_t - low_t), 0.0, 1.0)

    # Dark green shadows / anti-aliased fringe
    is_dark_green = (g_excess > 9.0) & (g > 35.0) & (max_rb < 115.0)
    alpha = np.where(is_dark_green, np.minimum(alpha, np.clip((24.0 - g_excess) / 15.0, 0.0, 1.0)), alpha)

    # Spill suppression
    spill = (g > max_rb) & (alpha > 0.0)
    edge = alpha < 0.96
    avg_rb = 0.5 * (r + b)
    g_edge = np.minimum(g, 0.65 * max_rb + 0.35 * avg_rb)
    g_interior = np.minimum(g, max_rb + (1.0 - 0.8 * despill_strength))
    g_new = np.where(spill, np.where(edge, g_edge, g_interior), g)

    # Slight luminance darkening on semi-transparent green fringe so no bright halo appears
    fringe = (alpha > 0.0) & (alpha < 0.65) & (g_excess > 6.0)
    r = np.where(fringe, r * 0.82, r)
    g_new = np.where(fringe, g_new * 0.78, g_new)
    b = np.where(fringe, b * 0.85, b)

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    out[:, :, 0] = np.clip(r, 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip(g_new, 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip(b, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def build_L0():
    img = Image.open(os.path.join(RAW, "L0_raw.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
    # Subtle cool aerial perspective boost in lower sky
    arr = np.array(img, dtype=np.float32)
    y = np.linspace(0, 1, H)[:, None, None]
    haze = np.clip((y - 0.35) / 0.35, 0, 1) * np.clip((0.75 - y) / 0.15, 0, 1) * 0.10
    arr[:, :, 0] = arr[:, :, 0] * (1 - haze[:, :, 0]) + 28 * haze[:, :, 0]
    arr[:, :, 1] = arr[:, :, 1] * (1 - haze[:, :, 0]) + 42 * haze[:, :, 0]
    arr[:, :, 2] = arr[:, :, 2] * (1 - haze[:, :, 0]) + 72 * haze[:, :, 0]
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
    out.save(os.path.join(LAYERS, "L0_sky_skyline.png"), "PNG", optimize=True)
    return out


def build_L1():
    raw = Image.open(os.path.join(RAW, "L1_raw.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
    rgba = chroma_key_green(raw, low_t=12.0, high_t=42.0, despill_strength=1.0)
    arr = np.array(rgba, dtype=np.float32)
    # Subtle cool atmospheric depth on upper steel L-track (aerial perspective)
    y = np.linspace(0, 1, H)[:, None]
    top_cool = np.clip((0.35 - y) / 0.35, 0, 1) * 0.14
    arr[:, :, 0] = arr[:, :, 0] * (1 - top_cool) + 18 * top_cool
    arr[:, :, 1] = arr[:, :, 1] * (1 - top_cool) + 26 * top_cool
    arr[:, :, 2] = arr[:, :, 2] * (1 - top_cool) + 46 * top_cool
    # Fade out the bottom black street band below y=855 so L5 sits cleanly
    fade = np.clip((880 - np.arange(H)) / 35.0, 0.0, 1.0)[:, None]
    arr[:, :, 3] = arr[:, :, 3] * fade
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    out.save(os.path.join(LAYERS, "L1_buildings.png"), "PNG", optimize=True)
    return out


def build_L2():
    raw = Image.open(os.path.join(RAW, "L2_raw.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
    rgba = chroma_key_green(raw, low_t=12.0, high_t=42.0, despill_strength=1.0)
    # Scale cars slightly (~0.88) and place tires around y=825 so they sit right behind curb/crowd
    bbox = rgba.getbbox()
    crop = rgba.crop(bbox)
    sc = 0.88
    nw, nh = int(crop.width * sc), int(crop.height * sc)
    crop_s = crop.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = (W - nw) // 2
    py = 835 - nh  # bottom of tires at y=835 (behind L5 curb)
    canvas.paste(crop_s, (px, py), crop_s)

    # Slight night ambient darkening on car bodies (preserving bright headlights!)
    arr = np.array(canvas, dtype=np.float32)
    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    is_bright = np.clip((luma - 175.0) / 55.0, 0.0, 1.0)
    dark_factor = 0.72 + 0.28 * is_bright
    arr[:, :, 0] *= dark_factor * 0.96
    arr[:, :, 1] *= dark_factor * 0.97
    arr[:, :, 2] *= dark_factor * 1.04
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    base.save(os.path.join(LAYERS, "L2_cars.png"), "PNG", optimize=True)

    # Detect headlight centers (very bright pixels in car band y=580..770)
    bright_mask = (luma > 215) & (arr[:, :, 3] > 180)
    ys, xs = np.where(bright_mask)
    # Cluster into headlight blobs along x
    hl_centers = []
    if len(xs) > 0:
        order = np.argsort(xs)
        xs_s, ys_s = xs[order], ys[order]
        cur_x, cur_y = [xs_s[0]], [ys_s[0]]
        for xi, yi in zip(xs_s[1:], ys_s[1:]):
            if xi - cur_x[-1] < 45:
                cur_x.append(xi); cur_y.append(yi)
            else:
                if len(cur_x) > 35:
                    hl_centers.append((float(np.mean(cur_x)), float(np.mean(cur_y)), len(cur_x)))
                cur_x, cur_y = [xi], [yi]
        if len(cur_x) > 35:
            hl_centers.append((float(np.mean(cur_x)), float(np.mean(cur_y)), len(cur_x)))

    # Build 6-frame smooth headlight flicker loop (L2_cars_flicker_01..06.png)
    flicker_gains = [1.00, 1.08, 0.94, 1.12, 0.97, 1.04]
    flicker_frames = []
    yy, xx = np.mgrid[0:H, 0:W]
    for idx, gain in enumerate(flicker_gains, 1):
        f_arr = arr.copy()
        delta = (gain - 1.0)
        # Subtle glow modulation around detected headlights
        glow = np.zeros((H, W), dtype=np.float32)
        for j, (hx, hy, cnt) in enumerate(hl_centers):
            # Slight per-headlight phase offset so flicker feels organic
            local_d = delta * (0.7 + 0.5 * math.sin(idx * 1.1 + j * 1.7))
            d2 = ((xx - hx) ** 2 + (yy - hy) ** 2) / (48.0 ** 2)
            glow += local_d * np.exp(-d2 * 0.5)
        f_arr[:, :, 0] = np.clip(f_arr[:, :, 0] + glow * 95.0, 0, 255)
        f_arr[:, :, 1] = np.clip(f_arr[:, :, 1] + glow * 92.0, 0, 255)
        f_arr[:, :, 2] = np.clip(f_arr[:, :, 2] + glow * 80.0, 0, 255)
        # Also modulate alpha slightly for lens bloom outside car silhouette
        bloom_a = np.clip(np.maximum(glow, 0) * 140.0, 0, 120)
        f_arr[:, :, 3] = np.clip(np.maximum(f_arr[:, :, 3], bloom_a), 0, 255)
        im = Image.fromarray(f_arr.astype(np.uint8), "RGBA")
        im.save(os.path.join(LAYERS, f"L2_cars_flicker_{idx:02d}.png"), "PNG", optimize=True)
        flicker_frames.append(im)

    return base, hl_centers, flicker_frames


def build_L3():
    raw = Image.open(os.path.join(RAW, "L3_v2_raw.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
    rgba = chroma_key_green(raw, low_t=12.0, high_t=42.0, despill_strength=1.0)
    # Crop non-empty region and scale so heads sit around y=500..610 and legs go cleanly behind curb at y=830
    bbox = rgba.getbbox()
    crop = rgba.crop(bbox)
    # Fit full width W, target height ~420px
    target_h = 415
    sc = target_h / crop.height
    nw = min(W, int(crop.width * sc))
    # Keep full width by stretching slightly only if needed; actually crop.width == W so let's crop bottom slightly to keep aspect ratio!
    # Wait: if we scale by 0.68 uniformly, width is 1305. Better: scale by 0.78 -> width 1498, or tile/extend?
    # No! Let's check bbox of L3_v2_raw: people span full width 0..1920, height ~70% (756px).
    # If we keep width=1920, we just keep top 520px of the people (from heads down to thighs/knees) placed at y=440..860!
    # Wait: let's check their head size! At full 1920 width, heads are ~85px tall — compared to fighters (~400px tall, heads ~58px tall),
    # that's slightly larger than fighters if unscaled!
    # To make crowd back row slightly SMALLER than fighters (~330px tall, heads ~46px tall), scale 0.78 -> width 1498,
    # OR place them at scale 0.80 centered (x=192..1728) since L4 foreground crowd covers x=0..280 and x=1640..1920!
    # YES!! That's brilliant! L4 covers far-left 0..280 and far-right 1640..1920, so L3 at scale 0.84 (width 1612, x=154..1766)
    # has PERFECT perspective scale relative to the 400px fighters AND zero gap at the edges!
    sc = 0.84
    nw, nh = int(crop.width * sc), int(crop.height * sc)
    crop_s = crop.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = (W - nw) // 2
    py = 860 - nh  # bottom at y=860, clipped cleanly at curb y=810..835
    canvas.paste(crop_s, (px, py), crop_s)

    arr = np.array(canvas, dtype=np.float32)
    # Subtle night contrast darkening so brightly-lit fighters pop in front
    arr[:, :, 0] *= 0.82
    arr[:, :, 1] *= 0.83
    arr[:, :, 2] *= 0.88
    # Cleanly fade out below y=815 (behind curb)
    fade = np.clip((845 - np.arange(H)) / 30.0, 0.0, 1.0)[:, None]
    arr[:, :, 3] *= fade
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    out.save(os.path.join(LAYERS, "L3_crowd_back.png"), "PNG", optimize=True)
    return out


def build_L4():
    raw = Image.open(os.path.join(RAW, "L4_raw.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
    rgba = chroma_key_green(raw, low_t=12.0, high_t=42.0, despill_strength=1.0)
    arr = np.array(rgba, dtype=np.float32)
    # Guarantee center fight area (x=460..1460) is 100% transparent
    arr[:, 460:1460, 3] = 0
    # Slight deep-shadow moody foreground grade (keeping warm rim highlights)
    arr[:, :, 0] *= 0.86
    arr[:, :, 1] *= 0.84
    arr[:, :, 2] *= 0.86
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    out.save(os.path.join(LAYERS, "L4_crowd_front.png"), "PNG", optimize=True)
    return out


def build_L5():
    raw = Image.open(os.path.join(RAW, "L5_raw.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
    arr = np.array(raw, dtype=np.float32)
    # In L5_raw.jpg, the sidewalk starts around y=725, concrete curb top edge around y=785,
    # storm grates sit at y=795..845, and gleaming wet asphalt road runs y=840..1080!
    # Keep from y=760 down (sidewalk lip + concrete curb + storm grates + full wet asphalt road),
    # with a clean 18px soft alpha feather at y=755..773 so it blends seamlessly with L1/L2/L3 behind!
    alpha = np.clip((np.arange(H) - 755.0) / 18.0, 0.0, 1.0)[:, None] * 255.0
    out = np.zeros((H, W, 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(arr, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    img = Image.fromarray(out, "RGBA")
    img.save(os.path.join(LAYERS, "L5_street.png"), "PNG", optimize=True)
    return img


def build_lighting(hl_centers):
    """Build volumetric headlight cones (additive) + atmospheric aerial-perspective haze."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    # 1. Volumetric headlight beams (light_headlights.png, additive blend)
    beams = np.zeros((H, W, 3), dtype=np.float32)
    # Use detected headlights or fallback positions along L2 cars
    if len(hl_centers) < 2:
        sources = [(280, 690, 1.0), (540, 695, 0.9), (960, 685, 0.8), (1380, 695, 0.9), (1640, 690, 1.0)]
    else:
        sources = [(hx, hy, 1.0) for (hx, hy, _) in hl_centers]

    # Target the fight arena center (x=960, y=930)
    for idx, (sx, sy, strength) in enumerate(sources):
        # Direction vector from headlight toward fight zone
        tx = 960.0 + (sx - 960.0) * 0.25
        ty = 960.0
        dx, dy = tx - sx, ty - sy
        L = math.hypot(dx, dy) + 1e-6
        ux, uy = dx / L, dy / L
        # Perpendicular vector
        px, py = -uy, ux

        rx, ry = xx - sx, yy - sy
        along = rx * ux + ry * uy
        perp = np.abs(rx * px + ry * py)

        # Cone spreads linearly with distance along beam
        cone_w = 24.0 + np.maximum(along, 0) * 0.42
        in_front = np.clip(along / 35.0, 0.0, 1.0)
        dist_falloff = np.exp(-np.maximum(along, 0) / 480.0)
        radial = np.exp(-((perp / cone_w) ** 2) * 1.35)

        # Subtle volumetric dust rays inside cone
        angle = np.arctan2(perp, np.maximum(along, 1.0))
        rays = 0.85 + 0.15 * np.sin(angle * 28.0 + idx * 1.9)

        val = in_front * dist_falloff * radial * rays * strength * 0.34
        # Warm halogen/xenon tint
        if idx % 2 == 0:
            col = np.array([1.0, 0.94, 0.82], dtype=np.float32)
        else:
            col = np.array([0.88, 0.94, 1.0], dtype=np.float32)
        beams += val[:, :, None] * col[None, None, :]

        # Bright headlight lens flare starburst right at bulb
        d_bulb = np.hypot(rx, ry)
        flare = np.exp(-d_bulb / 32.0) * 0.42 + np.exp(-((ry / 7.0) ** 2 + (rx / 65.0) ** 2)) * 0.22
        beams += flare[:, :, None] * col[None, None, :]

    # Subtle ground bounce spotlight pool on wet asphalt fight arena (x=480..1440, y=820..1040)
    gx = (xx - 960.0) / 520.0
    gy = (yy - 925.0) / 110.0
    pool = np.exp(-(gx ** 2 + gy ** 2) * 1.1) * 0.22
    beams += pool[:, :, None] * np.array([1.0, 0.93, 0.80], dtype=np.float32)[None, None, :]

    beams_u8 = np.clip(beams * 255.0, 0, 255).astype(np.uint8)
    # Alpha = max channel so it also looks clean in standard viewers, while additive blend uses RGB
    alpha_b = np.max(beams_u8, axis=2, keepdims=True)
    hl_rgba = np.concatenate([beams_u8, alpha_b], axis=2)
    hl_img = Image.fromarray(hl_rgba, "RGBA")
    hl_img.save(os.path.join(LAYERS, "light_headlights.png"), "PNG", optimize=True)

    # 2. Atmospheric aerial-perspective haze (haze.png)
    haze = np.zeros((H, W, 4), dtype=np.float32)
    # Cool blue-slate mist in upper/mid background + subtle magenta/cyan neon mist near storefronts
    band = np.exp(-((yy - 560.0) / 260.0) ** 2)
    haze[:, :, 0] = 35.0 + 45.0 * np.exp(-((xx - 1220.0) / 420.0) ** 2) * band
    haze[:, :, 1] = 52.0 + 30.0 * np.exp(-((xx - 1550.0) / 360.0) ** 2) * band
    haze[:, :, 2] = 95.0 + 35.0 * band
    haze[:, :, 3] = np.clip(band * 52.0 + np.exp(-((yy - 780.0) / 140.0) ** 2) * 24.0, 0, 85)
    haze_img = Image.fromarray(np.clip(haze, 0, 255).astype(np.uint8), "RGBA")
    haze_img.save(os.path.join(LAYERS, "haze.png"), "PNG", optimize=True)
    return hl_img, haze_img


def _periodic_noise(h, w, freqs, seed=42):
    rng = np.random.RandomState(seed)
    yy = np.linspace(0, 2 * math.pi, h, endpoint=False)[:, None]
    xx = np.linspace(0, 2 * math.pi, w, endpoint=False)[None, :]
    out = np.zeros((h, w), dtype=np.float32)
    amp_sum = 0.0
    for fx, fy, amp in freqs:
        ph1, ph2 = rng.uniform(0, 2 * math.pi, 2)
        out += amp * np.sin(xx * fx + yy * fy + ph1) * np.cos(xx * (fx * 0.5) - yy * fy + ph2)
        amp_sum += amp
    return out / (amp_sum + 1e-6)


def build_steam_fx(n_frames=8):
    """8-frame seamless looping volumetric steam rising from street grates (256x384 RGBA)."""
    sw, sh = 256, 384
    yy, xx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    nx = (xx - sw * 0.5) / (sw * 0.42)  # -1..1
    ny = (sh - yy) / sh  # 0 at bottom (grate) -> 1 at top

    # Precompute periodic base fields for seamless vertical advection + curl
    base1 = _periodic_noise(sh, sw, [(1, 1, 1.0), (2, 2, 0.55), (3, 4, 0.30), (5, 6, 0.16)], seed=101)
    base2 = _periodic_noise(sh, sw, [(1, 2, 1.0), (2, 3, 0.50), (4, 5, 0.25), (6, 8, 0.14)], seed=202)

    frames = []
    for f in range(n_frames):
        phase = f / n_frames  # 0..1
        shift_y = int(round(phase * sh))
        shift_y2 = int(round((phase * 2.0 % 1.0) * sh))
        n1 = np.roll(base1, -shift_y, axis=0)
        n2 = np.roll(base2, -shift_y2, axis=0)

        # Horizontal gentle sway as steam rises
        sway = 0.16 * ny * np.sin(ny * 4.5 - phase * 2 * math.pi)
        spread = 0.34 + 0.62 * (ny ** 0.85)
        horiz_env = np.exp(-(((nx - sway) / spread) ** 2) * 1.6)
        vert_env = np.clip(ny / 0.12, 0.0, 1.0) * np.clip((1.0 - ny) / 0.42, 0.0, 1.0) ** 1.3

        wisp = np.clip(0.58 + 0.55 * n1 + 0.35 * n2, 0.0, 1.0)
        density = horiz_env * vert_env * (wisp ** 1.35)
        density = np.clip(density * 1.35, 0.0, 0.78)

        # Warm streetlight/headlight tint at bottom, cool night mist at top
        r = 215 * (1 - ny * 0.25) + 165 * (ny * 0.25)
        g = 222 * (1 - ny * 0.20) + 185 * (ny * 0.20)
        b = 235 * (1 - ny * 0.10) + 225 * (ny * 0.10)

        rgba = np.zeros((sh, sw, 4), dtype=np.uint8)
        rgba[:, :, 0] = np.clip(r, 0, 255).astype(np.uint8)
        rgba[:, :, 1] = np.clip(g, 0, 255).astype(np.uint8)
        rgba[:, :, 2] = np.clip(b, 0, 255).astype(np.uint8)
        rgba[:, :, 3] = np.clip(density * 255.0, 0, 255).astype(np.uint8)
        im = Image.fromarray(rgba, "RGBA").filter(ImageFilter.GaussianBlur(radius=1.6))
        im.save(os.path.join(FX_STEAM, f"{f+1:02d}.png"), "PNG", optimize=True)
        frames.append(im)
    return frames


def build_rain_fx(n_frames=8):
    """8-frame seamless looping light-rain toggle overlay (1920x1080 RGBA)."""
    rng = np.random.RandomState(777)
    # 3 depth layers of raindrops: (count, length, width, alpha, speed_y, slant_x)
    layers_cfg = [
        (180, 26, 1, 70,  H / n_frames, -3),   # far mist drops
        (140, 44, 1, 115, H / n_frames, -6),   # mid drops
        (65,  72, 2, 145, H / n_frames, -10),  # near foreground streaks
    ]
    drops = []
    for cnt, length, width, alp, sp, sl in layers_cfg:
        xs = rng.uniform(0, W, cnt)
        ys = rng.uniform(0, H, cnt)
        drops.append((xs, ys, length, width, alp, sp, sl))

    # Splash ticks on wet asphalt (y=830..1060)
    spl_x = rng.uniform(60, W - 60, 70)
    spl_y = rng.uniform(835, 1055, 70)
    spl_phase = rng.randint(0, n_frames, 70)

    frames = []
    for f in range(n_frames):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im, "RGBA")
        for xs, ys, length, width, alp, sp, sl in drops:
            dy_total = f * sp
            dx_total = f * (sl * (sp / length))
            for x0, y0 in zip(xs, ys):
                x = (x0 + dx_total) % W
                y = (y0 + dy_total) % H
                # Slightly brighter rain streaks inside headlight zone
                in_hl = 1.0 + 0.45 * math.exp(-((x - 960) / 500.0) ** 2 - ((y - 780) / 260.0) ** 2)
                a = int(min(220, alp * in_hl))
                draw.line([(x, y), (x + sl, y + length)], fill=(195, 215, 240, a), width=width)
                if y + length > H:
                    draw.line([(x, y - H), (x + sl, y + length - H)], fill=(195, 215, 240, a), width=width)

        # Tiny pavement splash rings
        for sx, sy, sp0 in zip(spl_x, spl_y, spl_phase):
            age = (f - sp0) % n_frames
            if age == 0:
                draw.ellipse([sx - 4, sy - 2, sx + 4, sy + 2], outline=(210, 225, 245, 120), width=1)
            elif age == 1:
                draw.ellipse([sx - 9, sy - 3, sx + 9, sy + 3], outline=(195, 215, 240, 65), width=1)

        im.save(os.path.join(FX_RAIN, f"{f+1:02d}.png"), "PNG", optimize=True)
        frames.append(im)
    return frames


def additive_blend(base_rgb: Image.Image, overlay_rgba: Image.Image, strength=1.0) -> Image.Image:
    b = np.array(base_rgb.convert("RGB"), dtype=np.float32)
    o = np.array(overlay_rgba.convert("RGBA"), dtype=np.float32)[:, :, :3]
    res = np.clip(b + o * strength, 0, 255).astype(np.uint8)
    return Image.fromarray(res, "RGB")


def build_composite_and_qc(L0, L1, L2, L3, L4, L5, hl, haze, steam_frames, rain_frames, flicker_frames):
    comp = L0.convert("RGBA")
    comp = Image.alpha_composite(comp, haze)
    comp = Image.alpha_composite(comp, L1)
    comp = Image.alpha_composite(comp, L2)
    comp = Image.alpha_composite(comp, L3)
    comp = Image.alpha_composite(comp, L5)

    # Place two looping steam plumes right over L5's left & right storm grates (approx x=440 and x=1490, bottom at y=840)
    st = steam_frames[2]
    comp.alpha_composite(st, (440 - st.width // 2, 845 - st.height))
    comp.alpha_composite(steam_frames[5], (1490 - st.width // 2, 845 - st.height))

    # Place two v3 fighters on GROUND_Y = 918 at exact game scale (game.js sc=0.92 at 720p -> 1.38 at 1080p)
    v3_root = "/workspace/street-fighter-game/game/sprites/v3"
    exec_im = Image.open(os.path.join(v3_root, "executive/block_high/01.png")).convert("RGBA")
    brui_im = Image.open(os.path.join(v3_root, "bruiser/block_high/01.png")).convert("RGBA").transpose(Image.FLIP_LEFT_RIGHT)

    sc = 0.92 * 1.5  # 1.38
    ew, eh = int(400 * sc), int(360 * sc)
    exec_s = exec_im.resize((ew, eh), Image.LANCZOS)
    brui_s = brui_im.resize((ew, eh), Image.LANCZOS)

    # Ground contact shadows
    sh_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh_layer, "RGBA")
    # p1 x=400*1.5=600, p2 x=880*1.5=1320
    p1x, p2x = 660, 1260
    sd.ellipse([p1x - 100, GROUND_Y - 10, p1x + 100, GROUND_Y + 22], fill=(0, 0, 0, 130))
    sd.ellipse([p2x - 135, GROUND_Y - 10, p2x + 135, GROUND_Y + 24], fill=(0, 0, 0, 135))
    sh_layer = sh_layer.filter(ImageFilter.GaussianBlur(radius=6))
    comp = Image.alpha_composite(comp, sh_layer)

    # Anchor (200, 340) * sc -> (276, 469)
    ax, ay = int(200 * sc), int(340 * sc)
    comp.alpha_composite(exec_s, (p1x - ax, GROUND_Y - ay))
    comp.alpha_composite(brui_s, (p2x - ax, GROUND_Y - ay))

    # Additive headlight volumetric beams over fighters & street!
    comp_rgb = additive_blend(comp.convert("RGB"), hl, strength=0.90)
    comp = comp_rgb.convert("RGBA")

    # Foreground crowd L4 on top
    comp = Image.alpha_composite(comp, L4)
    comp.convert("RGB").save(os.path.join(QC, "composite_preview.png"), "PNG", optimize=True)

    # Rain toggle preview
    comp_rain = Image.alpha_composite(comp, rain_frames[2])
    comp_rain.convert("RGB").save(os.path.join(QC, "composite_preview_rain.png"), "PNG", optimize=True)

    # 100% zoom (1:1 native pixel) QC crops (640x480 each)
    comp_rgb_final = comp.convert("RGB")
    crops_spec = {
        "crop_100_L1_storefront_neon.png": (L1, (380, 260, 1020, 740)),
        "crop_100_L1_Ltracks_right.png":   (L1, (1180, 40, 1820, 520)),
        "crop_100_L2_cars_headlights.png": (L2, (320, 460, 960, 880)),
        "crop_100_L3_crowd_faces.png":     (L3, (640, 420, 1280, 840)),
        "crop_100_composite_fighters_wet_asphalt.png": (comp_rgb_final, (420, 480, 1500, 1060)),
    }
    for fname, (src_img, box) in crops_spec.items():
        # Put transparent layers on dark checker or dark navy so alpha edges are clearly inspectable
        if src_img.mode == "RGBA":
            bg = Image.new("RGBA", src_img.size, (16, 20, 30, 255))
            vis = Image.alpha_composite(bg, src_img).convert("RGB")
        else:
            vis = src_img
        vis.crop(box).save(os.path.join(CROPS, fname), "PNG")

    # Save animated GIFs for FX loops
    # 1. Steam GIF on dark background
    st_gif = []
    for fr in steam_frames:
        bg = Image.new("RGBA", fr.size, (14, 18, 28, 255))
        st_gif.append(Image.alpha_composite(bg, fr).convert("RGB"))
    st_gif[0].save(os.path.join(GIFS, "fx_steam.gif"), save_all=True, append_images=st_gif[1:], duration=110, loop=0)

    # 2. Rain GIF (cropped center 640x360 on composite)
    rn_gif = []
    base_crop = comp.crop((640, 480, 1280, 840))
    for fr in rain_frames:
        r_crop = fr.crop((640, 480, 1280, 840))
        rn_gif.append(Image.alpha_composite(base_crop, r_crop).convert("RGB"))
    rn_gif[0].save(os.path.join(GIFS, "fx_rain.gif"), save_all=True, append_images=rn_gif[1:], duration=90, loop=0)

    # 3. L2 Flicker GIF (cropped cars band 960x360 on dark bg)
    fl_gif = []
    for fr in flicker_frames:
        bg = Image.new("RGBA", (W, H), (12, 16, 26, 255))
        vis = Image.alpha_composite(bg, fr).convert("RGB").crop((120, 480, 1800, 860)).resize((840, 190), Image.LANCZOS)
        fl_gif.append(vis)
    fl_gif[0].save(os.path.join(GIFS, "L2_flicker.gif"), save_all=True, append_images=fl_gif[1:], duration=120, loop=0)


def main():
    L0 = build_L0()
    L1 = build_L1()
    L2, hl_centers, flicker_frames = build_L2()
    L3 = build_L3()
    L4 = build_L4()
    L5 = build_L5()
    hl, haze = build_lighting(hl_centers)
    steam_frames = build_steam_fx(8)
    rain_frames = build_rain_fx(8)
    build_composite_and_qc(L0, L1, L2, L3, L4, L5, hl, haze, steam_frames, rain_frames, flicker_frames)
    print("Detected headlight centers:", hl_centers)
    print("Stage layers, lighting, steam (8f), rain (8f), flicker (6f), composite & 100% crops built OK.")

if __name__ == "__main__":
    main()
