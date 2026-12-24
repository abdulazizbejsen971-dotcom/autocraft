# Чужие части

Код AutoCraft распространяется по лицензии GNU GPL v3 или новее (файл LICENSE). Внутри есть две чужие части.

## Шрифт osifont, файл `src/font.js`
Контуры букв ISO 3098 / ГОСТ 2.304 взяты из шрифта osifont (наклонное начертание) и переведены в JavaScript. Буквы Э, ё и Ё дорисованы, в исходном файле их не было.
Источник: https://github.com/hikikomori82/osifont
Лицензия: GNU GPL v3 с исключением для шрифтов. Исключение значит, что документ со встроенным шрифтом (например, твой PDF) сам под GPL не попадает.

## Библиотека ezdxf, файл `src/dxfbase.js`
Служебные разделы пустого DXF (CLASSES и материалы) получены из библиотеки ezdxf.
Источник: https://github.com/mozman/ezdxf
Лицензия MIT, её текст:

```
MIT License

Copyright (c) 2020 Manfred Moitzi

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Торговые марки
AutoCAD это торговая марка Autodesk. AutoCraft с Autodesk не связан, код и файлы AutoCAD не использует.
