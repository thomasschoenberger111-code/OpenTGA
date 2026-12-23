# OpenTGA 2.0: нативная портативная программа

Один `OpenTGA.exe` без установки, браузера и WebView2. Данные в `OpenTGA-Daten` рядом с exe.

- `src/main.cpp`: окно (GLFW), меню и панели (Dear ImGui), 2D (NanoVG), 3D (OpenGL 3.3), диалоги Windows, файлы.
- `src/host.js`, `src/route.js`: связь движка с окном; трассировка идёт во втором потоке.
- Расчёты, трассировка и логика редактора: `web/src/*.js`, выполняет встроенный интерпретатор QuickJS.
- Сборка: `pip install ziglang`, затем `python native/build.py windows` или `linux`.
- Проверка (Linux): `xvfb-run ./OpenTGA --js "<скрипт>" --shot bild.png`.

Нет пока: печати, обновления из программы, цифровой подписи. На Windows здесь не запускалось.
Папка `launcher/` (прежний вариант с Edge/WebView2) остаётся до подтверждения, что новая программа работает.
