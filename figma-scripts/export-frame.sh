#!/bin/bash
# Экспорт фрейма из Figma: JSON-дерево + все картинки
# Использование: ./export-frame.sh <node-id> <output-name> [file-key]

set -euo pipefail

# --- Конфиг ---
TOKEN="${FIGMA_TOKEN:-}"
DEFAULT_FILE_KEY="dmu6OHgoHTB4jyjo6efXgu"
SCALE=1
FORMAT="png"

# --- Аргументы ---
NODE_ID="${1:-}"
OUTPUT_NAME="${2:-}"
FILE_KEY="${3:-$DEFAULT_FILE_KEY}"

if [[ -z "$NODE_ID" || -z "$OUTPUT_NAME" ]]; then
  echo "Использование: ./export-frame.sh <node-id> <output-name> [file-key]"
  echo "Пример: ./export-frame.sh 51:1372 main-screen"
  echo ""
  echo "Переменные:"
  echo "  FIGMA_TOKEN  — Personal Access Token (обязательно)"
  echo "  file-key     — ключ файла Figma (по умолчанию: $DEFAULT_FILE_KEY)"
  exit 1
fi

if [[ -z "$TOKEN" ]]; then
  echo "Ошибка: задайте FIGMA_TOKEN"
  echo "  export FIGMA_TOKEN=figd_xxx"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
OUT_DIR="$PROJECT_DIR/figma-json/$OUTPUT_NAME"
ASSETS_DIR="$PROJECT_DIR/client/public/$OUTPUT_NAME"

mkdir -p "$OUT_DIR" "$ASSETS_DIR"

echo "=== 1/3 Загрузка JSON дерева ==="
RAW_JSON="$OUT_DIR/raw.json"
curl -sf -H "X-Figma-Token: $TOKEN" \
  "https://api.figma.com/v1/files/$FILE_KEY/nodes?ids=$NODE_ID" \
  > "$RAW_JSON"

echo "    Сохранено: $RAW_JSON"

echo "=== 2/3 Нормализация дерева ==="
TREE_JSON="$OUT_DIR/tree.json"
python3 "$SCRIPT_DIR/normalize-tree.py" "$RAW_JSON" "$NODE_ID" "$TREE_JSON"
echo "    Сохранено: $TREE_JSON"

echo "=== 3/3 Загрузка картинок ==="
# Собираем все node-id с imageRef
IMAGE_IDS=$(python3 -c "
import json, sys
with open('$TREE_JSON') as f:
    data = json.load(f)
def collect(node):
    ids = []
    if node.get('imageRef'):
        ids.append(node['id'])
    for c in node.get('children', []):
        ids.extend(collect(c))
    return ids
print(','.join(collect(data)))
")

if [[ -z "$IMAGE_IDS" ]]; then
  echo "    Картинок нет"
else
  IMAGE_COUNT=$(echo "$IMAGE_IDS" | tr ',' '\n' | wc -l | tr -d ' ')
  echo "    Найдено картинок: $IMAGE_COUNT"

  # Запрашиваем URL картинок
  IMAGES_RESPONSE=$(curl -sf -H "X-Figma-Token: $TOKEN" \
    "https://api.figma.com/v1/images/$FILE_KEY?ids=$IMAGE_IDS&format=$FORMAT&scale=$SCALE")

  # Скачиваем каждую картинку
  python3 -c "
import json, subprocess, sys, os

resp = json.loads('''$IMAGES_RESPONSE''')
images = resp.get('images', {})

with open('$TREE_JSON') as f:
    tree = json.load(f)

def collect_names(node):
    result = {}
    if node.get('imageRef'):
        result[node['id']] = node['name']
    for c in node.get('children', []):
        result.update(collect_names(c))
    return result

names = collect_names(tree)
downloaded = 0

for node_id, url in images.items():
    if not url:
        print(f'    ПРОПУСК {node_id}: нет URL')
        continue
    name = names.get(node_id, node_id.replace(':', '_'))
    # Безопасное имя файла
    safe_name = name.replace(' ', '_').replace('/', '_')
    path = os.path.join('$ASSETS_DIR', f'{safe_name}.{\"$FORMAT\"}')
    subprocess.run(['curl', '-sf', '-o', path, url], check=True)
    downloaded += 1
    print(f'    {safe_name}.${FORMAT}')

print(f'    Итого: {downloaded} файлов в $ASSETS_DIR')
"
fi

echo ""
echo "=== Готово ==="
echo "JSON дерево: $TREE_JSON"
echo "Картинки:    $ASSETS_DIR/"
echo ""
echo "Попроси Claude: «сделай экран по figma-json/$OUTPUT_NAME/tree.json»"
