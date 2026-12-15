"""
Converts between the web's #rrggbb colors and Hue's XY colors.

Hue lights take color as a point (x, y) on the CIE 1931 chromaticity
diagram: a map of every color the eye can see, independent of any screen.
Brightness is set separately, so only the color's "direction" matters here.

This is the conversion Philips documents for Hue:
  1. Undo the sRGB gamma curve so the channels are linear light.
  2. Mix linear R, G, B into CIE X, Y, Z with a fixed 3x3 matrix.
  3. Project to 2D: x = X / (X+Y+Z), y = Y / (X+Y+Z).
"""

# Where white sits on the diagram (D65, the sRGB white point). Used for black,
# which has no color direction.
WHITE_XY = (0.3127, 0.3290)


def _to_linear(c: float) -> float:
    """sRGB channel (0–1) -> linear light. Screens store values on a curve."""
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def _to_srgb(c: float) -> float:
    """Linear light -> sRGB channel (0–1). The reverse of _to_linear."""
    return 1.055 * c ** (1 / 2.4) - 0.055 if c > 0.0031308 else 12.92 * c


def hex_to_xy(hex_color: str) -> tuple[float, float]:
    """'#ff8800' -> (x, y)."""
    r, g, b = (_to_linear(int(hex_color[i : i + 2], 16) / 255) for i in (1, 3, 5))

    # Philips' RGB -> XYZ matrix (wide gamut, D65 white).
    X = r * 0.664511 + g * 0.154324 + b * 0.162028
    Y = r * 0.283881 + g * 0.668433 + b * 0.047685
    Z = r * 0.000088 + g * 0.072310 + b * 0.986039

    total = X + Y + Z
    if total == 0:
        return WHITE_XY
    return (X / total, Y / total)


def xy_to_hex(x: float, y: float) -> str:
    """(x, y) -> '#rrggbb' at full brightness. Approximate: the reverse trip loses a little."""
    if y <= 0:
        return "#ffffff"

    # Rebuild XYZ at full brightness (Y = 1), then undo the matrix above.
    X = x / y
    Z = (1 - x - y) / y
    rgb = [
        X * 1.656492 - 0.354851 - Z * 0.255038,
        -X * 0.707196 + 1.655397 + Z * 0.036152,
        X * 0.051713 - 0.121364 + Z * 1.011530,
    ]

    # Clip negatives (colors a screen can't show), then scale so the brightest
    # channel is 1, keeping the hue the same.
    rgb = [max(c, 0.0) for c in rgb]
    peak = max(rgb) or 1.0
    return "#" + "".join(f"{round(_to_srgb(c / peak) * 255):02x}" for c in rgb)
