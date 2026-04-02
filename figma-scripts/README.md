# Figma Export Scripts

Экспорт фреймов из Figma в JSON + PNG для сборки экранов в PixiJS.

## Настройка

```bash
export FIGMA_TOKEN=figd_ygG0h2KmJcTScE7v-_RQD8pDuM6nj-VMMM9kK6u4   # Personal Access Token из Figma 
chmod +x figma-scripts/export-frame.sh
```

## Использование

```bash
# Экспорт фрейма по node-id
./figma-scripts/export-frame.sh <node-id> <имя-экрана> [file-key]

# Пример
./figma-scripts/export-frame.sh 51:1372 main-screen
```

Node-id берётся из URL Figma: `?node-id=51-1372` → `51:1372`

## Что создаётся

```
figma-json/<имя>/
  raw.json       — сырой ответ Figma API
  tree.json      — нормализованное дерево (относительные координаты, hex-цвета)

client/public/<имя>/
  *.png           — все картинки фрейма
```

## Формат tree.json

Каждая нода содержит:

| Поле | Описание |
|------|----------|
| `x, y, width, height` | Координаты относительно фрейма |
| `fills` | `[{type: "solid", color: "#hex"}]` или `[{type: "image", imageRef: "..."}]` |
| `stroke` | `{color, weight, align}` |
| `effects` | `[{type: "dropShadow", color, alpha, offsetX, offsetY, blur}]` |
| `textStyle` | `{fontFamily, fontSize, fontWeight, letterSpacing, textAlign, textCase}` |
| `text` | Содержимое текстовой ноды |
| `opacity` | Если не 1 |
| `imageRef` | Ссылка на ассет (для скачивания) |
| `children` | Дочерние ноды |

## Сборка экрана

После экспорта:
```
Сделай экран по figma-json/<имя>/tree.json
```

File-key по умолчанию: `dmu6OHgoHTB4jyjo6efXgu` (Korotkih TEST). Для другого файла передай третьим аргументом.

<!-- export FIGMA_TOKEN="figd_ygG0h2KmJcTScE7v-_RQD8pDuM6nj-VMMM9kK6u4"
      && ./figma-scripts/export-frame.sh "74:7" "leaderbord"
      "CYLd6lQDgmuJePLLSs2cfa" -->