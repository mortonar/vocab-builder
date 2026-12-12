# App icon sources

The app's icon images in `assets/images/` are rendered from these SVGs. Edit an
SVG, then regenerate the PNGs from the repository root (needs `rsvg-convert`,
from librsvg: `brew install librsvg` or `apt install librsvg2-bin`):

```bash
rsvg-convert -w 1024 -h 1024 assets/icon-source/icon.svg -o assets/images/icon.png
rsvg-convert -w 1024 -h 1024 assets/icon-source/android-foreground.svg -o assets/images/android-icon-foreground.png
rsvg-convert -w 1024 -h 1024 assets/icon-source/android-monochrome.svg -o assets/images/android-icon-monochrome.png
rsvg-convert -w 1024 -h 1024 assets/icon-source/splash.svg -o assets/images/splash-icon.png
rsvg-convert -w 48 -h 48 assets/icon-source/favicon.svg -o assets/images/favicon.png
```

| File | Used for |
|------|----------|
| `icon.svg` | App icon (iOS, and Android devices without adaptive icons). Square and opaque; the OS rounds the corners. |
| `android-foreground.svg` | Android adaptive icon foreground. Artwork stays inside the middle two-thirds, which every launcher shape shows. The indigo background is `android.adaptiveIcon.backgroundColor` in `app.json`. |
| `android-monochrome.svg` | Android 13+ themed icon. Android uses only its shape (alpha), so the page lines are cut out. |
| `splash.svg` | Splash screen image, on the indigo `expo-splash-screen` background colour. |
| `favicon.svg` | Web favicon, with rounded corners since browsers don't mask icons. |

Colours: indigo `#3B3FB6`, white pages with `#C9CBF2` lines, gold spark `#FFC94D`.
