"""
Нормализация JSON-дерева Figma: абсолютные координаты → относительные,
извлечение всех визуальных свойств в плоскую структуру.
"""
import json
import sys


def rgb_to_hex(color: dict) -> str:
    r = int(color['r'] * 255)
    g = int(color['g'] * 255)
    b = int(color['b'] * 255)
    return f'#{r:02x}{g:02x}{b:02x}'


def parse_fill(fill: dict) -> dict:
    if not fill.get('visible', True):
        return None
    if fill['type'] == 'SOLID':
        return {'type': 'solid', 'color': rgb_to_hex(fill['color']), 'alpha': fill['color'].get('a', 1)}
    if fill['type'] == 'IMAGE':
        return {'type': 'image', 'imageRef': fill.get('imageRef', '')}
    return None


def parse_stroke(node: dict) -> dict:
    strokes = node.get('strokes', [])
    if not strokes:
        return None
    s = strokes[0]
    if s['type'] != 'SOLID':
        return None
    return {
        'color': rgb_to_hex(s['color']),
        'weight': node.get('strokeWeight', 1),
        'align': node.get('strokeAlign', 'INSIDE').lower(),
    }


def parse_effects(effects: list) -> list:
    result = []
    for e in effects:
        if not e.get('visible', True):
            continue
        if e['type'] == 'DROP_SHADOW':
            c = e['color']
            result.append({
                'type': 'dropShadow',
                'color': rgb_to_hex(c),
                'alpha': round(c.get('a', 1), 3),
                'offsetX': e['offset']['x'],
                'offsetY': e['offset']['y'],
                'blur': e.get('radius', 0),
            })
    return result


def parse_text_style(node: dict) -> dict:
    style = node.get('style')
    if not style:
        return None
    result = {
        'fontFamily': style.get('fontFamily', ''),
        'fontSize': round(style.get('fontSize', 0), 2),
        'fontWeight': style.get('fontWeight', 400),
        'letterSpacing': style.get('letterSpacing', 0),
        'lineHeightPx': round(style.get('lineHeightPx', 0), 2),
        'textAlign': style.get('textAlignHorizontal', 'LEFT').lower(),
    }
    if style.get('textCase'):
        result['textCase'] = style['textCase'].lower()
    return result


def normalize_node(node: dict, frame_x: float, frame_y: float) -> dict:
    bb = node.get('absoluteBoundingBox', {})
    x = round(bb.get('x', 0) - frame_x, 1)
    y = round(bb.get('y', 0) - frame_y, 1)
    w = round(bb.get('width', 0), 1)
    h = round(bb.get('height', 0), 1)

    result: dict = {
        'id': node['id'],
        'name': node.get('name', ''),
        'type': node.get('type', ''),
        'x': x,
        'y': y,
        'width': w,
        'height': h,
    }

    # opacity
    opacity = node.get('opacity')
    if opacity is not None and opacity != 1:
        result['opacity'] = round(opacity, 3)

    # cornerRadius
    cr = node.get('cornerRadius')
    if cr:
        result['cornerRadius'] = cr

    # fills
    fills = []
    image_ref = None
    for f in node.get('fills', []):
        parsed = parse_fill(f)
        if parsed:
            fills.append(parsed)
            if parsed['type'] == 'image':
                image_ref = parsed['imageRef']
    if fills:
        result['fills'] = fills
    if image_ref:
        result['imageRef'] = image_ref

    # stroke
    stroke = parse_stroke(node)
    if stroke:
        result['stroke'] = stroke

    # effects
    effects = parse_effects(node.get('effects', []))
    if effects:
        result['effects'] = effects

    # text
    if node.get('type') == 'TEXT':
        result['text'] = node.get('characters', '')
        ts = parse_text_style(node)
        if ts:
            result['textStyle'] = ts

    # visibility
    if node.get('visible') is False:
        result['visible'] = False

    # children
    children = []
    for child in node.get('children', []):
        children.append(normalize_node(child, frame_x, frame_y))
    if children:
        result['children'] = children

    return result


def main():
    if len(sys.argv) < 4:
        print('Использование: normalize-tree.py <raw.json> <node-id> <output.json>')
        sys.exit(1)

    raw_path = sys.argv[1]
    node_id = sys.argv[2]
    out_path = sys.argv[3]

    with open(raw_path) as f:
        data = json.load(f)

    doc = data['nodes'][node_id]['document']
    bb = doc.get('absoluteBoundingBox', {})
    frame_x = bb.get('x', 0)
    frame_y = bb.get('y', 0)

    tree = normalize_node(doc, frame_x, frame_y)

    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(tree, f, ensure_ascii=False, indent=2)


if __name__ == '__main__':
    main()
